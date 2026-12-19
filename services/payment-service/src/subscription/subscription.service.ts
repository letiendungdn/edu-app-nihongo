import {
  BadRequestException,
  ConflictException,
  Injectable,
} from "@nestjs/common";
import type Stripe from "stripe";
import {
  PaymentStatus,
  Role,
  SubscriptionPlan,
  SubscriptionHistoryEventType,
  SubscriptionStatus,
} from "@prisma/client";
import { PrismaService } from "@app/prisma";
import {
  clientSecretIntentType,
  ExpandedStripeInvoice,
  getSubscriptionClientSecret,
  getSubscriptionPeriod,
  mapStripeSubscriptionStatus,
  resolveSubscriptionPlan,
  subscriptionPeriodPrismaData,
} from "../stripe/stripe.helpers";
import { StripeService } from "../stripe/stripe.service";
import { RefundService } from "../refund/refund.service";
import { PaymentMethodService } from "../payment-method/payment-method.service";

@Injectable()
export class SubscriptionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly refundService: RefundService,
    private readonly paymentMethodService: PaymentMethodService
  ) {}

  /**
   * Bắt đầu thanh toán hoặc đổi gói. Bản cũ LUÔN tạo subscription Stripe mới:
   * - web gọi 2 lần mỗi lần vào trang thanh toán → các subscription "incomplete" rác;
   * - nâng gói tạo subscription THỨ HAI, DB ghi đè id cũ, gói cũ vẫn tiếp tục trừ tiền.
   * Giờ: chưa thanh toán xong cùng giá → dùng lại; đang có hiệu lực cùng giá → báo trùng;
   * đang có hiệu lực giá khác → đổi giá trên CHÍNH subscription đó (Stripe tự tính chênh lệch).
   */
  async createOrUpgrade(
    userId: number,
    plan: SubscriptionPlan,
    paymentMethodId?: string
  ): Promise<{
    clientSecret: string | null;
    /** null khi không cần thanh toán thêm (đổi gói trên subscription đang chạy) */
    intentType: "payment" | "setup" | null;
    subscriptionId: string;
    changedPlan?: boolean;
  }> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    const planConfig = await this.prisma.subscriptionPlanConfig.findUnique({
      where: { plan },
    });
    if (!planConfig?.stripePriceId)
      throw new BadRequestException("Plan not available");
    const priceId = planConfig.stripePriceId;

    const sub = await this.prisma.subscription.findUnique({
      where: { userId },
    });

    if (paymentMethodId) {
      await this.paymentMethodService.assertUserOwnsCard(
        userId,
        paymentMethodId
      );
    }

    if (sub?.stripeSubscriptionId) {
      const existing = await this.stripe.retrieveSubscription(
        sub.stripeSubscriptionId
      );
      const samePrice = existing.items.data[0]?.price?.id === priceId;

      if (existing.status === "incomplete") {
        if (samePrice) {
          return withIntentType(
            getSubscriptionClientSecret(existing),
            existing.id
          );
        }
        // Đổi ý sang gói khác khi chưa trả tiền: bỏ cái đang dở rồi tạo mới bên dưới
        await this.stripe.cancelSubscription(existing.id, false);
      } else if (["active", "trialing", "past_due"].includes(existing.status)) {
        if (samePrice) {
          throw new ConflictException("Bạn đang dùng gói này rồi");
        }
        if (subscriptionPlanRank(plan) < subscriptionPlanRank(sub.plan)) {
          throw new BadRequestException(
            "Không được hạ gói. Chỉ hỗ trợ nâng cấp gói."
          );
        }
        const updated = await this.stripe.updateSubscription(
          existing.id,
          priceId
        );
        const customerId =
          typeof updated.customer === "string"
            ? updated.customer
            : updated.customer.id;
        const savedSubscription = await this.persist(
          userId,
          sub,
          plan,
          updated,
          customerId,
          priceId
        );
        await this.persistUpgradePayment(
          userId,
          savedSubscription.id,
          updated.latest_invoice
        );
        try {
          return {
            ...withIntentType(getSubscriptionClientSecret(updated), updated.id),
            changedPlan: true,
          };
        } catch {
          return {
            clientSecret: null,
            intentType: null,
            subscriptionId: updated.id,
            changedPlan: true,
          };
        }
      }
      // canceled / incomplete_expired / unpaid / paused: tạo subscription mới
    }

    let stripeCustomerId = sub?.stripeCustomerId;
    if (!stripeCustomerId) {
      const customer = await this.stripe.createCustomer(
        user.email,
        user.name ?? undefined,
        `customer:user-${userId}`
      );
      stripeCustomerId = customer.id;
    }

    const stripeSub = await this.stripe.createSubscription({
      customerId: stripeCustomerId,
      priceId,
      trialDays: planConfig.trialDays || undefined,
      metadata: { userId: userId.toString(), plan },
      defaultPaymentMethodId: paymentMethodId,
      // Hai request trùng nhau (bấm 2 lần, mạng gửi lại) trong cùng 10 phút → cùng một subscription
      idempotencyKey: `subscription:user-${userId}:${priceId}:${
        paymentMethodId ?? "new-card"
      }:${Math.floor(Date.now() / 600_000)}`,
    });

    await this.persist(userId, sub, plan, stripeSub, stripeCustomerId, priceId);

    return withIntentType(getSubscriptionClientSecret(stripeSub), stripeSub.id);
  }

  walletConfig() {
    return this.stripe.walletConfig();
  }

  private async persist(
    userId: number,
    sub: {
      plan: SubscriptionPlan;
      status?: SubscriptionStatus;
      cancelAtPeriodEnd?: boolean;
    } | null,
    plan: SubscriptionPlan,
    stripeSub: Stripe.Subscription,
    stripeCustomerId: string,
    priceId: string
  ) {
    const period = getSubscriptionPeriod(stripeSub);
    const planToPersist = resolveSubscriptionPlan({
      stripeStatus: stripeSub.status,
      targetPlan: plan,
      currentPlan: sub?.plan,
    });

    const status = mapStripeSubscriptionStatus(stripeSub.status);
    const savedSubscription = await this.prisma.subscription.upsert({
      where: { userId },
      create: {
        userId,
        plan: planToPersist,
        status,
        stripeCustomerId,
        stripeSubscriptionId: stripeSub.id,
        stripePriceId: priceId,
        ...subscriptionPeriodPrismaData(period),
      },
      update: {
        plan: planToPersist,
        status,
        stripeSubscriptionId: stripeSub.id,
        stripePriceId: priceId,
        ...subscriptionPeriodPrismaData(period),
      },
    });

    const eventType = !sub
      ? SubscriptionHistoryEventType.STARTED
      : sub.plan !== planToPersist
      ? SubscriptionHistoryEventType.PLAN_CHANGED
      : sub.status && sub.status !== status
      ? SubscriptionHistoryEventType.STATUS_CHANGED
      : null;
    if (
      eventType &&
      (eventType === SubscriptionHistoryEventType.STATUS_CHANGED ||
        status === SubscriptionStatus.ACTIVE ||
        status === SubscriptionStatus.TRIALING)
    ) {
      await this.prisma.subscriptionHistoryEvent.create({
        data: {
          userId,
          subscriptionId: savedSubscription.id,
          eventType,
          fromPlan: sub?.plan ?? null,
          toPlan: planToPersist,
          fromStatus: sub?.status ?? null,
          toStatus: status,
          cancelAtPeriodEnd: stripeSub.cancel_at_period_end,
        },
      });
    }
    return savedSubscription;
  }

  private async persistUpgradePayment(
    userId: number,
    subscriptionId: number,
    invoice: Stripe.Invoice | string | null
  ): Promise<void> {
    if (!invoice || typeof invoice === "string") return;

    const expanded = invoice as ExpandedStripeInvoice;
    if (expanded.amount_paid <= 0) return;

    const paymentIntent = expanded.payment_intent;
    const paymentIntentId =
      typeof paymentIntent === "object" && paymentIntent
        ? paymentIntent.id
        : typeof paymentIntent === "string"
        ? paymentIntent
        : null;
    if (!paymentIntentId) return;

    const latestCharge =
      typeof paymentIntent === "object" && paymentIntent
        ? paymentIntent.latest_charge
        : null;
    const chargeId =
      typeof latestCharge === "string"
        ? latestCharge
        : latestCharge?.id ?? null;

    await this.prisma.payment.upsert({
      where: { stripePaymentIntentId: paymentIntentId },
      create: {
        userId,
        amountCents: expanded.amount_paid,
        currency: (expanded.currency ?? "usd").toUpperCase(),
        status: PaymentStatus.SUCCEEDED,
        stripePaymentIntentId: paymentIntentId,
        stripeChargeId: chargeId,
        subscriptionId,
        stripeReceiptUrl: expanded.hosted_invoice_url ?? null,
      },
      update: {
        status: PaymentStatus.SUCCEEDED,
        amountCents: expanded.amount_paid,
        stripeChargeId: chargeId,
        subscriptionId,
        stripeReceiptUrl: expanded.hosted_invoice_url ?? null,
      },
    });
  }

  async cancel(userId: number): Promise<void> {
    const sub = await this.prisma.subscription.findUniqueOrThrow({
      where: { userId },
    });
    if (!sub.stripeSubscriptionId)
      throw new BadRequestException("No active subscription");
    await this.stripe.cancelSubscription(sub.stripeSubscriptionId, true);
    await this.prisma.subscription.update({
      where: { userId },
      data: { cancelAtPeriodEnd: true },
    });
    if (!sub.cancelAtPeriodEnd) {
      await this.prisma.subscriptionHistoryEvent.create({
        data: {
          userId,
          subscriptionId: sub.id,
          eventType: SubscriptionHistoryEventType.CANCEL_SCHEDULED,
          fromPlan: sub.plan,
          toPlan: sub.plan,
          fromStatus: sub.status,
          toStatus: sub.status,
          cancelAtPeriodEnd: true,
        },
      });
    }
  }

  async adminGrantPlan(
    userId: number,
    plan: SubscriptionPlan
  ): Promise<{ plan: SubscriptionPlan; status: SubscriptionStatus }> {
    if (plan === SubscriptionPlan.FREE) {
      throw new BadRequestException("Dùng chức năng hủy gói để chuyển về Free");
    }

    await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const existing = await this.prisma.subscription.findUnique({
      where: { userId },
    });

    if (existing?.stripeSubscriptionId) {
      try {
        await this.stripe.cancelSubscription(
          existing.stripeSubscriptionId,
          false
        );
      } catch {
        // Subscription Stripe có thể đã hủy; DB vẫn cần đồng bộ.
      }
    }

    const saved = await this.prisma.subscription.upsert({
      where: { userId },
      create: {
        userId,
        plan,
        status: SubscriptionStatus.ACTIVE,
        cancelAtPeriodEnd: false,
        canceledAt: null,
      },
      update: {
        plan,
        status: SubscriptionStatus.ACTIVE,
        stripeSubscriptionId: null,
        stripePriceId: null,
        currentPeriodStart: null,
        currentPeriodEnd: null,
        trialEnd: null,
        canceledAt: null,
        cancelAtPeriodEnd: false,
      },
    });

    await this.prisma.subscriptionHistoryEvent.create({
      data: {
        userId,
        subscriptionId: saved.id,
        eventType: existing
          ? SubscriptionHistoryEventType.PLAN_CHANGED
          : SubscriptionHistoryEventType.STARTED,
        fromPlan: existing?.plan ?? null,
        toPlan: plan,
        fromStatus: existing?.status ?? null,
        toStatus: SubscriptionStatus.ACTIVE,
        cancelAtPeriodEnd: false,
      },
    });

    return { plan, status: SubscriptionStatus.ACTIVE };
  }

  async adminCancelPlan(
    userId: number
  ): Promise<{ plan: SubscriptionPlan; status: SubscriptionStatus }> {
    const existing = await this.prisma.subscription.findUnique({
      where: { userId },
    });
    if (!existing) {
      throw new BadRequestException("User chưa có subscription");
    }

    if (existing.stripeSubscriptionId) {
      try {
        await this.stripe.cancelSubscription(
          existing.stripeSubscriptionId,
          false
        );
      } catch {
        // Stripe có thể đã hủy; tiếp tục đồng bộ DB.
      }
    }

    const saved = await this.prisma.subscription.update({
      where: { userId },
      data: {
        plan: SubscriptionPlan.FREE,
        status: SubscriptionStatus.CANCELED,
        stripeSubscriptionId: null,
        stripePriceId: null,
        currentPeriodStart: null,
        currentPeriodEnd: null,
        trialEnd: null,
        canceledAt: new Date(),
        cancelAtPeriodEnd: false,
      },
    });

    await this.prisma.subscriptionHistoryEvent.create({
      data: {
        userId,
        subscriptionId: saved.id,
        eventType: SubscriptionHistoryEventType.CANCELED,
        fromPlan: existing.plan,
        toPlan: SubscriptionPlan.FREE,
        fromStatus: existing.status,
        toStatus: SubscriptionStatus.CANCELED,
        cancelAtPeriodEnd: false,
      },
    });

    return { plan: SubscriptionPlan.FREE, status: SubscriptionStatus.CANCELED };
  }

  async getStatus(userId: number) {
    const sub = await this.prisma.subscription.findUnique({
      where: { userId },
      include: { payments: { orderBy: { createdAt: "desc" }, take: 5 } },
    });
    if (!sub) return sub;

    const fullyRefunded = sub.payments.some(
      (payment) =>
        payment.status === PaymentStatus.REFUNDED &&
        payment.subscriptionId === sub.id
    );
    if (
      fullyRefunded &&
      sub.stripeSubscriptionId &&
      sub.status !== SubscriptionStatus.CANCELED
    ) {
      try {
        await this.stripe.cancelSubscription(sub.stripeSubscriptionId, false);
      } catch {
        // Stripe có thể đã hủy trước đó; DB vẫn phải được đồng bộ.
      }
      await this.prisma.subscription.update({
        where: { id: sub.id },
        data: {
          status: SubscriptionStatus.CANCELED,
          cancelAtPeriodEnd: false,
          canceledAt: new Date(),
        },
      });
      await this.prisma.subscriptionHistoryEvent.create({
        data: {
          userId,
          subscriptionId: sub.id,
          eventType: SubscriptionHistoryEventType.CANCELED,
          fromPlan: sub.plan,
          toPlan: sub.plan,
          fromStatus: sub.status,
          toStatus: SubscriptionStatus.CANCELED,
          cancelAtPeriodEnd: false,
        },
      });
      return {
        ...sub,
        status: SubscriptionStatus.CANCELED,
        cancelAtPeriodEnd: false,
        canceledAt: new Date(),
      };
    }

    return sub;
  }

  getUserHistory(userId: number) {
    return this.prisma.subscriptionHistoryEvent.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async getAdminHistory(userId?: number, page = 1, limit = 30) {
    if (userId !== undefined && (!Number.isInteger(userId) || userId <= 0)) {
      throw new BadRequestException("Invalid user ID");
    }
    const safePage = Number.isInteger(page) && page > 0 ? page : 1;
    const safeLimit = Number.isInteger(limit)
      ? Math.min(Math.max(limit, 1), 100)
      : 30;
    const where = userId ? { userId } : {};
    const [items, total] = await Promise.all([
      this.prisma.subscriptionHistoryEvent.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
      }),
      this.prisma.subscriptionHistoryEvent.count({ where }),
    ]);
    return { items, total, page: safePage, limit: safeLimit };
  }

  async activateTrialNow(userId: number) {
    const sub = await this.prisma.subscription.findUnique({
      where: { userId },
    });
    if (!sub?.stripeSubscriptionId) {
      throw new BadRequestException("Không có subscription để thanh toán");
    }

    const existing = await this.stripe.retrieveSubscription(
      sub.stripeSubscriptionId
    );
    if (existing.status !== "trialing") {
      throw new BadRequestException("Subscription không còn đang dùng thử");
    }

    const existingRecord = existing as unknown as {
      default_payment_method?: string | { id: string };
      pending_setup_intent?:
        | string
        | {
            client_secret?: string;
            payment_method?: string | { id: string };
            status?: string;
          };
    };
    const customerId =
      typeof existing.customer === "string"
        ? existing.customer
        : existing.customer.id;
    const setupIntent =
      existingRecord.pending_setup_intent &&
      typeof existingRecord.pending_setup_intent !== "string"
        ? existingRecord.pending_setup_intent
        : null;
    const setupPaymentMethod =
      setupIntent?.payment_method &&
      typeof setupIntent.payment_method !== "string"
        ? setupIntent.payment_method.id
        : typeof setupIntent?.payment_method === "string"
        ? setupIntent.payment_method
        : null;
    const subscriptionPaymentMethod =
      existingRecord.default_payment_method &&
      typeof existingRecord.default_payment_method !== "string"
        ? existingRecord.default_payment_method.id
        : typeof existingRecord.default_payment_method === "string"
        ? existingRecord.default_payment_method
        : null;
    const customerPaymentMethod =
      await this.stripe.getCustomerDefaultPaymentMethodId(customerId);
    const knownPaymentMethod =
      setupPaymentMethod ?? subscriptionPaymentMethod ?? customerPaymentMethod;
    const savedCards = knownPaymentMethod
      ? []
      : await this.paymentMethodService.listCards(userId);
    const savedCardPaymentMethod =
      savedCards.length > 0 ? savedCards[0].id : null;
    const paymentMethodId =
      setupPaymentMethod ??
      subscriptionPaymentMethod ??
      customerPaymentMethod ??
      savedCardPaymentMethod;

    if (!paymentMethodId) {
      if (
        setupIntent?.status === "requires_payment_method" &&
        setupIntent.client_secret
      ) {
        return withIntentType(setupIntent.client_secret, existing.id);
      }
      const freshSetup = await this.paymentMethodService.createSetupIntent(
        userId
      );
      return withIntentType(freshSetup.clientSecret, existing.id);
    }

    await this.stripe.setDefaultPaymentMethod(
      customerId,
      paymentMethodId,
      existing.id
    );

    const updated = await this.stripe.activateTrialSubscription(existing.id);
    const priceId = updated.items.data[0]?.price?.id;
    if (priceId) {
      await this.persist(userId, sub, sub.plan, updated, customerId, priceId);
    }

    const invoice =
      updated.latest_invoice && typeof updated.latest_invoice !== "string"
        ? updated.latest_invoice
        : null;
    const invoiceRecord = invoice as unknown as {
      payment_intent?: string | { client_secret?: string };
      confirmation_secret?: { client_secret?: string };
    } | null;
    const paymentIntent =
      invoiceRecord?.payment_intent &&
      typeof invoiceRecord.payment_intent !== "string"
        ? invoiceRecord.payment_intent
        : null;
    const paymentSecret =
      paymentIntent?.client_secret ??
      invoiceRecord?.confirmation_secret?.client_secret ??
      null;
    if (paymentSecret) {
      return withIntentType(paymentSecret, updated.id);
    } else {
      return {
        clientSecret: null,
        intentType: null,
        subscriptionId: updated.id,
      };
    }
  }

  async requestRefund(userId: number, reason?: string) {
    const payment = await this.prisma.payment.findFirst({
      where: {
        userId,
        subscriptionId: { not: null },
        status: PaymentStatus.SUCCEEDED,
      },
      orderBy: { createdAt: "desc" },
    });
    if (!payment) {
      throw new BadRequestException(
        "Không có giao dịch subscription để hoàn tiền"
      );
    }

    const result = await this.refundService.refundPayment(payment.id, {
      requestedByUserId: userId,
      role: Role.USER,
      reason: reason ?? "Yêu cầu hoàn tiền subscription",
    });

    const sub = await this.prisma.subscription.findUnique({
      where: { userId },
    });
    if (sub?.stripeSubscriptionId) {
      await this.stripe.cancelSubscription(sub.stripeSubscriptionId, false);
      await this.prisma.subscription.update({
        where: { userId },
        data: {
          status: SubscriptionStatus.CANCELED,
          cancelAtPeriodEnd: false,
          canceledAt: new Date(),
        },
      });
      await this.prisma.subscriptionHistoryEvent.create({
        data: {
          userId,
          subscriptionId: sub.id,
          eventType: SubscriptionHistoryEventType.CANCELED,
          fromPlan: sub.plan,
          toPlan: sub.plan,
          fromStatus: sub.status,
          toStatus: SubscriptionStatus.CANCELED,
          cancelAtPeriodEnd: false,
        },
      });
    }

    return result;
  }

  async getPlans() {
    return this.prisma.subscriptionPlanConfig.findMany({
      where: { active: true },
      orderBy: { priceUsdCents: "asc" },
    });
  }
}

function subscriptionPlanRank(plan: SubscriptionPlan): number {
  switch (plan) {
    case SubscriptionPlan.BASIC:
      return 10;
    case SubscriptionPlan.PRO:
      return 20;
    case SubscriptionPlan.PRO_ANNUAL:
      return 100;
    default:
      return 0;
  }
}

function withIntentType(clientSecret: string, subscriptionId: string) {
  return {
    clientSecret,
    intentType: clientSecretIntentType(clientSecret),
    subscriptionId,
  };
}
