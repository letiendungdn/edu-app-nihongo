import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  DigitalProductKind,
  PaymentStatus,
  Prisma,
  StoreOrderStatus,
} from "@prisma/client";
import { PrismaService } from "@app/prisma";
import { StripeService } from "../stripe/stripe.service";

const MAX_STRIPE_AMOUNT_CENTS = 99_999_999;
const MIN_STRIPE_AMOUNT_CENTS = 50;

export interface DigitalProductInput {
  slug: string;
  kind: DigitalProductKind;
  title: string;
  description: string;
  priceUsdCents: number;
  accessUrl: string;
  imageUrl?: string | null;
  active?: boolean;
}

@Injectable()
export class DigitalStoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService
  ) {}

  listProducts() {
    return this.prisma.digitalProduct.findMany({
      where: { active: true },
      select: {
        id: true,
        slug: true,
        kind: true,
        title: true,
        description: true,
        priceUsdCents: true,
        imageUrl: true,
      },
      orderBy: [{ kind: "asc" }, { title: "asc" }],
    });
  }

  listAdminProducts() {
    return this.prisma.digitalProduct.findMany({
      orderBy: [{ active: "desc" }, { createdAt: "desc" }],
    });
  }

  async listLibrary(userId: number) {
    const entitlements = await this.prisma.digitalProductEntitlement.findMany({
      where: { userId, revokedAt: null },
      include: {
        product: { select: { id: true, slug: true, kind: true } },
        orderItem: {
          select: {
            titleSnapshot: true,
            accessUrlSnapshot: true,
            priceUsdCents: true,
          },
        },
      },
      orderBy: { grantedAt: "desc" },
    });

    return entitlements.map((entitlement) => ({
      id: entitlement.id,
      grantedAt: entitlement.grantedAt,
      productId: entitlement.product.id,
      slug: entitlement.product.slug,
      kind: entitlement.product.kind,
      title: entitlement.orderItem.titleSnapshot,
      accessUrl: entitlement.orderItem.accessUrlSnapshot,
      priceUsdCents: entitlement.orderItem.priceUsdCents,
    }));
  }

  listOrders(userId: number) {
    return this.prisma.storeOrder.findMany({
      where: { userId },
      include: {
        items: {
          select: {
            id: true,
            titleSnapshot: true,
            priceUsdCents: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async createCheckout(userId: number, productIds: unknown) {
    if (!Array.isArray(productIds)) {
      throw new BadRequestException("Danh sách sản phẩm không hợp lệ");
    }
    const ids = productIds.filter(
      (id: unknown): id is number => Number.isSafeInteger(id) && Number(id) > 0
    );
    if (
      ids.length < 1 ||
      ids.length > 20 ||
      ids.length !== productIds.length ||
      new Set(ids).size !== ids.length
    ) {
      throw new BadRequestException("Danh sách sản phẩm không hợp lệ");
    }

    const products = await this.prisma.digitalProduct.findMany({
      where: { id: { in: ids }, active: true },
    });
    if (products.length !== ids.length) {
      throw new NotFoundException("Một hoặc nhiều sản phẩm không còn bán");
    }

    const alreadyOwned = await this.prisma.digitalProductEntitlement.findMany({
      where: {
        userId,
        revokedAt: null,
        productId: { in: ids },
      },
      select: { productId: true },
    });
    if (alreadyOwned.length > 0) {
      throw new ConflictException("Bạn đã sở hữu một hoặc nhiều sản phẩm này");
    }

    const pendingOrders = await this.prisma.storeOrder.findMany({
      where: {
        userId,
        status: StoreOrderStatus.PENDING,
        items: { some: { productId: { in: ids } } },
      },
      include: {
        items: { select: { productId: true } },
        payment: { select: { stripePaymentIntentId: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const requestedIds = [...ids].sort((a, b) => a - b).join(",");
    let reusableCheckout: { orderId: number; clientSecret: string } | undefined;
    for (const pendingOrder of pendingOrders) {
      const pendingIds = pendingOrder.items
        .map((item) => item.productId)
        .sort((a, b) => a - b)
        .join(",");
      if (pendingIds !== requestedIds) {
        throw new ConflictException(
          "Hoàn tất hoặc thử lại đơn hàng đang chờ trước khi thay đổi giỏ hàng"
        );
      }

      const paymentIntentId = pendingOrder.payment?.stripePaymentIntentId;
      if (!paymentIntentId) {
        throw new ConflictException(
          "Đơn hàng đang được khởi tạo, vui lòng thử lại"
        );
      }
      const intent = await this.stripe.retrievePaymentIntent(paymentIntentId);
      if (intent.status === "succeeded") {
        const chargeId =
          typeof intent.latest_charge === "string"
            ? intent.latest_charge
            : intent.latest_charge?.id ?? null;
        await this.fulfillPaymentIntent(intent.id, chargeId);
        return {
          orderId: pendingOrder.id,
          clientSecret: null,
          alreadyPaid: true,
        };
      }
      if (intent.status === "canceled") {
        await this.markPaymentFailed(intent.id, true);
        continue;
      }
      if (!intent.client_secret) {
        throw new ConflictException("Thanh toán đang được xử lý");
      }
      reusableCheckout ??= {
        orderId: pendingOrder.id,
        clientSecret: intent.client_secret,
      };
    }
    if (reusableCheckout) {
      return { ...reusableCheckout, alreadyPaid: false };
    }

    const amountUsdCents = products.reduce(
      (total, product) => total + product.priceUsdCents,
      0
    );
    if (
      !Number.isSafeInteger(amountUsdCents) ||
      amountUsdCents < MIN_STRIPE_AMOUNT_CENTS ||
      amountUsdCents > MAX_STRIPE_AMOUNT_CENTS
    ) {
      throw new BadRequestException("Tổng tiền giỏ hàng không hợp lệ");
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true },
    });
    if (!user) throw new NotFoundException("Không tìm thấy tài khoản");

    const subscription = await this.prisma.subscription.findFirst({
      where: { userId, stripeCustomerId: { not: null } },
      select: { stripeCustomerId: true },
      orderBy: { createdAt: "desc" },
    });
    const customerId =
      subscription?.stripeCustomerId ??
      (
        await this.stripe.createCustomer(
          user.email,
          user.name ?? undefined,
          `digital-store-customer-${userId}`
        )
      ).id;

    const order = await this.prisma.storeOrder.create({
      data: {
        userId,
        amountUsdCents,
        currency: "usd",
        items: {
          create: products.map((product) => ({
            productId: product.id,
            titleSnapshot: product.title,
            priceUsdCents: product.priceUsdCents,
            accessUrlSnapshot: product.accessUrl,
          })),
        },
      },
      include: { items: true },
    });

    try {
      const intent = await this.stripe.createPaymentIntent({
        amountCents: amountUsdCents,
        currency: "usd",
        customerId,
        metadata: { userId: String(userId), storeOrderId: String(order.id) },
        idempotencyKey: `digital-store-order-${order.id}`,
      });
      if (!intent.client_secret) {
        throw new Error("Stripe did not return a payment client secret");
      }

      await this.prisma.payment.create({
        data: {
          userId,
          amountCents: amountUsdCents,
          currency: "USD",
          status: PaymentStatus.PENDING,
          stripePaymentIntentId: intent.id,
          storeOrderId: order.id,
        },
      });
      return {
        orderId: order.id,
        clientSecret: intent.client_secret,
        alreadyPaid: false,
      };
    } catch (error) {
      await this.prisma.storeOrder.update({
        where: { id: order.id },
        data: { status: StoreOrderStatus.FAILED },
      });
      throw error;
    }
  }

  async confirmCheckout(userId: number, orderId: number) {
    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      throw new BadRequestException("Mã đơn hàng không hợp lệ");
    }

    const payment = await this.prisma.payment.findFirst({
      where: { storeOrderId: orderId, userId },
      select: {
        stripePaymentIntentId: true,
        status: true,
        storeOrder: { select: { status: true } },
      },
    });
    if (!payment?.stripePaymentIntentId) {
      throw new NotFoundException("Không tìm thấy đơn hàng");
    }
    if (
      payment.status === PaymentStatus.REFUNDED ||
      payment.storeOrder?.status === StoreOrderStatus.REFUNDED
    ) {
      throw new ConflictException("Đơn hàng đã được hoàn tiền");
    }

    const intent = await this.stripe.retrievePaymentIntent(
      payment.stripePaymentIntentId
    );
    if (intent.status !== "succeeded") {
      throw new ConflictException("Thanh toán chưa hoàn tất");
    }

    const chargeId =
      typeof intent.latest_charge === "string"
        ? intent.latest_charge
        : intent.latest_charge?.id ?? null;
    await this.fulfillPaymentIntent(intent.id, chargeId);
    return { orderId, status: StoreOrderStatus.PAID };
  }

  async fulfillPaymentIntent(
    paymentIntentId: string,
    chargeId: string | null
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { stripePaymentIntentId: paymentIntentId },
        include: { storeOrder: { include: { items: true } } },
      });
      if (!payment?.storeOrder) return;
      if (payment.status === PaymentStatus.REFUNDED) return;

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status:
            payment.status === PaymentStatus.PARTIALLY_REFUNDED
              ? PaymentStatus.PARTIALLY_REFUNDED
              : PaymentStatus.SUCCEEDED,
          stripeChargeId: chargeId,
        },
      });
      await tx.storeOrder.update({
        where: { id: payment.storeOrder.id },
        data: { status: StoreOrderStatus.PAID },
      });
      for (const item of payment.storeOrder.items) {
        await tx.digitalProductEntitlement.upsert({
          where: {
            userId_productId: {
              userId: payment.userId,
              productId: item.productId,
            },
          },
          create: {
            userId: payment.userId,
            productId: item.productId,
            orderItemId: item.id,
          },
          update: {
            orderItemId: item.id,
            grantedAt: new Date(),
            revokedAt: null,
          },
        });
      }
    });
  }

  async markPaymentFailed(
    paymentIntentId: string,
    canceled = false
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { stripePaymentIntentId: paymentIntentId },
        select: { id: true, storeOrderId: true, status: true },
      });
      if (
        !payment ||
        payment.status === PaymentStatus.SUCCEEDED ||
        payment.status === PaymentStatus.REFUNDED ||
        payment.status === PaymentStatus.PARTIALLY_REFUNDED
      ) {
        return;
      }

      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.FAILED },
      });
      if (canceled && payment.storeOrderId) {
        await tx.storeOrder.updateMany({
          where: {
            id: payment.storeOrderId,
            status: StoreOrderStatus.PENDING,
          },
          data: { status: StoreOrderStatus.FAILED },
        });
      }
    });
  }

  async syncRefundedCharge(params: {
    chargeId: string;
    paymentIntentId: string | null;
    amountCents: number;
    amountRefundedCents: number;
  }): Promise<void> {
    if (!params.paymentIntentId || params.amountRefundedCents <= 0) return;
    const refunded = params.amountRefundedCents >= params.amountCents;
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({
        where: {
          stripePaymentIntentId: params.paymentIntentId,
          storeOrderId: { not: null },
        },
        select: { id: true, storeOrderId: true },
      });
      if (!payment?.storeOrderId) return;

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          stripeChargeId: params.chargeId,
          status: refunded
            ? PaymentStatus.REFUNDED
            : PaymentStatus.PARTIALLY_REFUNDED,
          refundedAt: new Date(),
          refundAmountCents: params.amountRefundedCents,
          refundReason: "stripe_webhook",
        },
      });
      if (!refunded) return;

      await tx.storeOrder.updateMany({
        where: { id: payment.storeOrderId },
        data: { status: StoreOrderStatus.REFUNDED },
      });
      await tx.digitalProductEntitlement.updateMany({
        where: {
          orderItem: { orderId: payment.storeOrderId },
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
    });
  }

  async createProduct(input: Partial<DigitalProductInput>) {
    const product = this.validateProductInput(input);
    if (
      typeof product.slug !== "string" ||
      !product.kind ||
      typeof product.title !== "string" ||
      typeof product.description !== "string" ||
      typeof product.priceUsdCents !== "number" ||
      typeof product.accessUrl !== "string"
    ) {
      throw new BadRequestException("Thông tin sản phẩm chưa đầy đủ");
    }
    try {
      return await this.prisma.digitalProduct.create({
        data: {
          slug: product.slug,
          kind: product.kind,
          title: product.title,
          description: product.description,
          priceUsdCents: product.priceUsdCents,
          accessUrl: product.accessUrl,
          ...(product.imageUrl !== undefined
            ? { imageUrl: product.imageUrl }
            : {}),
          ...(product.active !== undefined ? { active: product.active } : {}),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("Slug này đã được sử dụng");
      }
      throw error;
    }
  }

  async updateProduct(id: number, input: Partial<DigitalProductInput>) {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new BadRequestException("Mã sản phẩm không hợp lệ");
    }
    const data = this.validateProductInput(input, true);
    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        "Cần ít nhất một trường để cập nhật sản phẩm"
      );
    }
    try {
      return await this.prisma.digitalProduct.update({ where: { id }, data });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025"
      ) {
        throw new NotFoundException("Không tìm thấy sản phẩm");
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("Slug này đã được sử dụng");
      }
      throw error;
    }
  }

  private validateProductInput(
    input: Partial<DigitalProductInput>,
    partial = false
  ): Partial<DigitalProductInput> {
    const data: Partial<DigitalProductInput> = {};

    if (input.slug !== undefined) {
      if (
        typeof input.slug !== "string" ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug.trim())
      ) {
        throw new BadRequestException(
          "Slug chỉ được gồm chữ thường, số và dấu gạch ngang"
        );
      }
      data.slug = input.slug.trim();
    } else if (!partial) {
      throw new BadRequestException("Slug sản phẩm không được để trống");
    }
    if (input.kind !== undefined) {
      if (!Object.values(DigitalProductKind).includes(input.kind)) {
        throw new BadRequestException("Loại sản phẩm không hợp lệ");
      }
      data.kind = input.kind;
    } else if (!partial) {
      throw new BadRequestException("Loại sản phẩm không được để trống");
    }
    if (input.title !== undefined) {
      if (typeof input.title !== "string" || !input.title.trim()) {
        throw new BadRequestException("Tên sản phẩm không được để trống");
      }
      data.title = input.title.trim();
    } else if (!partial) {
      throw new BadRequestException("Tên sản phẩm không được để trống");
    }
    if (input.description !== undefined) {
      if (typeof input.description !== "string" || !input.description.trim()) {
        throw new BadRequestException("Mô tả sản phẩm không được để trống");
      }
      data.description = input.description.trim();
    } else if (!partial) {
      throw new BadRequestException("Mô tả sản phẩm không được để trống");
    }
    if (input.priceUsdCents !== undefined) {
      if (
        !Number.isSafeInteger(input.priceUsdCents) ||
        input.priceUsdCents < MIN_STRIPE_AMOUNT_CENTS ||
        input.priceUsdCents > MAX_STRIPE_AMOUNT_CENTS
      ) {
        throw new BadRequestException("Giá phải là số cent USD hợp lệ");
      }
      data.priceUsdCents = input.priceUsdCents;
    } else if (!partial) {
      throw new BadRequestException("Giá sản phẩm không được để trống");
    }
    if (input.accessUrl !== undefined) {
      if (
        typeof input.accessUrl !== "string" ||
        !input.accessUrl.startsWith("/") ||
        input.accessUrl.startsWith("//") ||
        input.accessUrl.includes("\\") ||
        [...input.accessUrl].some((char) => {
          const code = char.charCodeAt(0);
          return code < 0x20 || code === 0x7f;
        })
      ) {
        throw new BadRequestException(
          "Liên kết nội dung phải là đường dẫn nội bộ hợp lệ"
        );
      }
      data.accessUrl = input.accessUrl.trim();
    } else if (!partial) {
      throw new BadRequestException("Đường dẫn nội dung không được để trống");
    }
    if (input.imageUrl !== undefined) {
      if (input.imageUrl === null || input.imageUrl === "") {
        data.imageUrl = null;
      } else if (typeof input.imageUrl !== "string") {
        throw new BadRequestException("URL ảnh không hợp lệ");
      } else {
        let url: URL;
        try {
          url = new URL(input.imageUrl);
        } catch {
          throw new BadRequestException("URL ảnh không hợp lệ");
        }
        if (url.protocol !== "https:" && url.protocol !== "http:") {
          throw new BadRequestException("URL ảnh phải dùng HTTP hoặc HTTPS");
        }
        data.imageUrl = url.toString();
      }
    }
    if (input.active !== undefined) {
      if (typeof input.active !== "boolean") {
        throw new BadRequestException("Trạng thái sản phẩm không hợp lệ");
      }
      data.active = input.active;
    }
    return data;
  }
}
