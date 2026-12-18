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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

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

interface CheckoutItem {
  productId: number;
  quantity: number;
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
        stockQuantity: true,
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

  async listUserEntitlementsForAdmin(userId: number) {
    await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const entitlements = await this.prisma.digitalProductEntitlement.findMany({
      where: { userId },
      include: {
        product: {
          select: { id: true, slug: true, kind: true, title: true, active: true },
        },
        orderItem: {
          select: { titleSnapshot: true, accessUrlSnapshot: true },
        },
      },
      orderBy: { grantedAt: "desc" },
    });
    return entitlements.map((entitlement) => ({
      id: entitlement.id,
      productId: entitlement.product.id,
      slug: entitlement.product.slug,
      kind: entitlement.product.kind,
      title: entitlement.product.title,
      active: entitlement.product.active,
      grantedAt: entitlement.grantedAt,
      revokedAt: entitlement.revokedAt,
    }));
  }

  async adminGrantProduct(userId: number, productId: number) {
    await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const product = await this.prisma.digitalProduct.findUnique({
      where: { id: productId },
    });
    if (!product) throw new NotFoundException("Không tìm thấy sản phẩm");

    const existing = await this.prisma.digitalProductEntitlement.findUnique({
      where: { userId_productId: { userId, productId } },
    });
    if (existing?.revokedAt === null) {
      throw new ConflictException("User đã sở hữu sản phẩm này");
    }

    if (existing) {
      await this.prisma.digitalProductEntitlement.update({
        where: { id: existing.id },
        data: { revokedAt: null, grantedAt: new Date() },
      });
      return {
        productId,
        title: product.title,
        granted: true,
      };
    }

    await this.prisma.$transaction(async (tx) => {
      const order = await tx.storeOrder.create({
        data: {
          userId,
          status: StoreOrderStatus.PAID,
          amountUsdCents: 0,
          currency: "usd",
        },
      });
      const item = await tx.storeOrderItem.create({
        data: {
          orderId: order.id,
          productId,
          titleSnapshot: product.title,
          priceUsdCents: 0,
          quantity: 1,
          accessUrlSnapshot: product.accessUrl,
        },
      });
      await tx.digitalProductEntitlement.create({
        data: {
          userId,
          productId,
          orderItemId: item.id,
          grantedAt: new Date(),
          revokedAt: null,
        },
      });
    });

    return {
      productId,
      title: product.title,
      granted: true,
    };
  }

  async adminRevokeProduct(userId: number, productId: number) {
    const entitlement =
      await this.prisma.digitalProductEntitlement.findUnique({
        where: { userId_productId: { userId, productId } },
      });
    if (!entitlement) {
      throw new NotFoundException("User không sở hữu sản phẩm này");
    }
    if (entitlement.revokedAt) {
      throw new ConflictException("Quyền truy cập đã bị thu hồi");
    }
    await this.prisma.digitalProductEntitlement.update({
      where: { id: entitlement.id },
      data: { revokedAt: new Date() },
    });
    return { productId, revoked: true };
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
            quantity: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async createCheckout(userId: number, request: unknown) {
    const items = this.parseCheckoutItems(request);
    this.stripe.assertTestMode();
    const ids = items.map((item) => item.productId);

    const products = await this.prisma.digitalProduct.findMany({
      where: { id: { in: ids }, active: true },
    });
    if (products.length !== ids.length) {
      throw new NotFoundException("Một hoặc nhiều sản phẩm không còn bán");
    }
    const productsById = new Map(
      products.map((product) => [product.id, product])
    );
    const amountUsdCents = items.reduce((total, item) => {
      const product = productsById.get(item.productId);
      if (!product) return total;
      return total + product.priceUsdCents * item.quantity;
    }, 0);
    if (
      !Number.isSafeInteger(amountUsdCents) ||
      amountUsdCents < MIN_STRIPE_AMOUNT_CENTS ||
      amountUsdCents > MAX_STRIPE_AMOUNT_CENTS
    ) {
      throw new BadRequestException("Tổng tiền giỏ hàng không hợp lệ");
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
        items: { select: { productId: true, quantity: true } },
        payment: { select: { stripePaymentIntentId: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const requestedItems = [...items]
      .sort((a, b) => a.productId - b.productId)
      .map((item) => `${item.productId}:${item.quantity}`)
      .join(",");
    let reusableCheckout: { orderId: number; clientSecret: string } | undefined;
    for (const pendingOrder of pendingOrders) {
      const pendingIds = pendingOrder.items
        .map((item) => `${item.productId}:${item.quantity}`)
        .sort((a, b) => Number(a.split(":")[0]) - Number(b.split(":")[0]))
        .join(",");
      if (pendingIds !== requestedItems) {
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

    const order = await this.prisma.$transaction(async (tx) => {
      for (const item of items) {
        const reserved = await tx.digitalProduct.updateMany({
          where: {
            id: item.productId,
            active: true,
            stockQuantity: { gte: item.quantity },
          },
          data: {
            stockQuantity: { decrement: item.quantity },
            stockVersion: { increment: 1 },
          },
        });
        if (reserved.count !== 1) {
          throw new ConflictException(
            "Số lượng tồn kho vừa thay đổi. Tải lại cửa hàng rồi thử lại."
          );
        }
      }

      return tx.storeOrder.create({
        data: {
          userId,
          amountUsdCents,
          currency: "usd",
          items: {
            create: items.map((item) => {
              const product = productsById.get(item.productId);
              if (!product) {
                throw new NotFoundException("Không tìm thấy sản phẩm");
              }
              return {
                productId: product.id,
                titleSnapshot: product.title,
                priceUsdCents: product.priceUsdCents,
                quantity: item.quantity,
                accessUrlSnapshot: product.accessUrl,
              };
            }),
          },
        },
        include: { items: true },
      });
    });

    let paymentIntentId: string | null = null;
    try {
      const intent = await this.stripe.createPaymentIntent({
        amountCents: amountUsdCents,
        currency: "usd",
        customerId,
        metadata: { userId: String(userId), storeOrderId: String(order.id) },
        idempotencyKey: `digital-store-order-${order.id}`,
      });
      paymentIntentId = intent.id;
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
      if (paymentIntentId) {
        await this.stripe.cancelPaymentIntent(paymentIntentId);
      }
      await this.releasePendingOrderInventory(order.id);
      throw error;
    }
  }

  async adjustInventory(id: number, delta: number) {
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !Number.isSafeInteger(delta) ||
      Math.abs(delta) !== 1
    ) {
      throw new BadRequestException("Thay đổi tồn kho không hợp lệ");
    }

    const result = await this.prisma.digitalProduct.updateMany({
      where: {
        id,
        stockQuantity: delta < 0 ? { gte: 1 } : { lt: 2_147_483_647 },
      },
      data: {
        stockQuantity: delta > 0 ? { increment: 1 } : { decrement: 1 },
        stockVersion: { increment: 1 },
      },
    });
    if (result.count !== 1) {
      const product = await this.prisma.digitalProduct.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!product) throw new NotFoundException("Không tìm thấy sản phẩm");
      throw new ConflictException("Tồn kho không thể giảm xuống dưới 0");
    }

    return this.prisma.digitalProduct.findUniqueOrThrow({ where: { id } });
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

      const orderUpdated = await tx.storeOrder.updateMany({
        where: {
          id: payment.storeOrder.id,
          status: { in: [StoreOrderStatus.PENDING, StoreOrderStatus.PAID] },
        },
        data: { status: StoreOrderStatus.PAID },
      });
      if (orderUpdated.count !== 1) return;

      const paymentUpdated = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: { not: PaymentStatus.REFUNDED },
        },
        data: {
          status:
            payment.status === PaymentStatus.PARTIALLY_REFUNDED
              ? PaymentStatus.PARTIALLY_REFUNDED
              : PaymentStatus.SUCCEEDED,
          stripeChargeId: chargeId,
        },
      });
      if (paymentUpdated.count !== 1) return;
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

      if (canceled && payment.storeOrderId) {
        await this.releasePendingOrderInventory(payment.storeOrderId, tx);
      }
      await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: {
            notIn: [
              PaymentStatus.SUCCEEDED,
              PaymentStatus.REFUNDED,
              PaymentStatus.PARTIALLY_REFUNDED,
            ],
          },
        },
        data: { status: PaymentStatus.FAILED },
      });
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

      if (refunded) {
        const order = await tx.storeOrder.findUnique({
          where: { id: payment.storeOrderId },
          include: { items: { select: { productId: true, quantity: true } } },
        });
        if (!order) return;
        const updatedOrder = await tx.storeOrder.updateMany({
          where: {
            id: payment.storeOrderId,
            status: {
              in: [StoreOrderStatus.PENDING, StoreOrderStatus.PAID],
            },
          },
          data: { status: StoreOrderStatus.REFUNDED },
        });
        if (updatedOrder.count === 1) {
          for (const item of order.items) {
            await tx.digitalProduct.update({
              where: { id: item.productId },
              data: {
                stockQuantity: { increment: item.quantity },
                stockVersion: { increment: 1 },
              },
            });
          }
        }
        await tx.digitalProductEntitlement.updateMany({
          where: {
            orderItem: { orderId: payment.storeOrderId },
            revokedAt: null,
          },
          data: { revokedAt: new Date() },
        });
      }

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

  private parseCheckoutItems(request: unknown): CheckoutItem[] {
    const payload = isRecord(request) ? request : null;
    const rawItems: unknown[] | null = isUnknownArray(request)
      ? request.map((productId) => ({ productId, quantity: 1 }))
      : isUnknownArray(payload?.items)
      ? payload.items
      : isUnknownArray(payload?.productIds)
      ? payload.productIds.map((productId) => ({
          productId,
          quantity: 1,
        }))
      : null;
    if (!rawItems || rawItems.length < 1 || rawItems.length > 20) {
      throw new BadRequestException("Danh sách sản phẩm không hợp lệ");
    }

    const items: CheckoutItem[] = [];
    for (const rawItem of rawItems) {
      if (!isRecord(rawItem)) {
        throw new BadRequestException("Danh sách sản phẩm không hợp lệ");
      }
      if (
        !Number.isSafeInteger(rawItem.productId) ||
        Number(rawItem.productId) <= 0 ||
        !Number.isSafeInteger(rawItem.quantity) ||
        Number(rawItem.quantity) < 1 ||
        Number(rawItem.quantity) > 20
      ) {
        throw new BadRequestException("Số lượng sản phẩm không hợp lệ");
      }
      items.push({
        productId: Number(rawItem.productId),
        quantity: Number(rawItem.quantity),
      });
    }
    if (new Set(items.map((item) => item.productId)).size !== items.length) {
      throw new BadRequestException("Danh sách sản phẩm không hợp lệ");
    }
    return items;
  }

  private async releasePendingOrderInventory(
    orderId: number,
    tx?: Prisma.TransactionClient
  ): Promise<void> {
    if (!tx) {
      await this.prisma.$transaction((transaction) =>
        this.releasePendingOrderInventory(orderId, transaction)
      );
      return;
    }

    const order = await tx.storeOrder.findUnique({
      where: { id: orderId },
      include: { items: { select: { productId: true, quantity: true } } },
    });
    if (!order || order.status !== StoreOrderStatus.PENDING) return;

    const updated = await tx.storeOrder.updateMany({
      where: { id: orderId, status: StoreOrderStatus.PENDING },
      data: { status: StoreOrderStatus.FAILED },
    });
    if (updated.count !== 1) return;

    for (const item of order.items) {
      await tx.digitalProduct.update({
        where: { id: item.productId },
        data: {
          stockQuantity: { increment: item.quantity },
          stockVersion: { increment: 1 },
        },
      });
    }
  }
}
