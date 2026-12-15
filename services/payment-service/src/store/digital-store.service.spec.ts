import { BadRequestException, ConflictException } from "@nestjs/common";
import {
  DigitalProductKind,
  PaymentStatus,
  StoreOrderStatus,
} from "@prisma/client";
import { PrismaService } from "@app/prisma";
import { StripeService } from "../stripe/stripe.service";
import { DigitalStoreService } from "./digital-store.service";

describe("DigitalStoreService", () => {
  let service: DigitalStoreService;
  let prisma: {
    digitalProduct: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    digitalProductEntitlement: {
      findMany: jest.Mock;
      upsert: jest.Mock;
      updateMany: jest.Mock;
    };
    user: { findUnique: jest.Mock };
    subscription: { findFirst: jest.Mock };
    storeOrder: {
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
    };
    payment: {
      create: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let stripe: {
    createCustomer: jest.Mock;
    createPaymentIntent: jest.Mock;
    retrievePaymentIntent: jest.Mock;
    assertTestMode: jest.Mock;
    cancelPaymentIntent: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      digitalProduct: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      digitalProductEntitlement: {
        findMany: jest.fn(),
        upsert: jest.fn(),
        updateMany: jest.fn(),
      },
      user: { findUnique: jest.fn() },
      subscription: { findFirst: jest.fn() },
      storeOrder: {
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      payment: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => unknown) => callback(prisma)
    );
    prisma.storeOrder.findMany.mockResolvedValue([]);
    prisma.digitalProduct.updateMany.mockResolvedValue({ count: 1 });
    prisma.digitalProduct.update.mockResolvedValue({});
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    stripe = {
      createCustomer: jest.fn(),
      createPaymentIntent: jest.fn(),
      retrievePaymentIntent: jest.fn(),
      assertTestMode: jest.fn(),
      cancelPaymentIntent: jest.fn(),
    };
    service = new DigitalStoreService(
      prisma as unknown as PrismaService,
      stripe as unknown as StripeService
    );
  });

  it("calculates checkout from active server-side prices", async () => {
    prisma.digitalProduct.findMany.mockResolvedValue([
      {
        id: 8,
        title: "JLPT N5",
        priceUsdCents: 2_500,
        accessUrl: "/mori",
      },
    ]);
    prisma.digitalProductEntitlement.findMany.mockResolvedValue([]);
    prisma.user.findUnique.mockResolvedValue({
      email: "learner@example.com",
      name: "Learner",
    });
    prisma.subscription.findFirst.mockResolvedValue(null);
    stripe.createCustomer.mockResolvedValue({ id: "cus_1" });
    prisma.storeOrder.create.mockResolvedValue({ id: 31, items: [] });
    stripe.createPaymentIntent.mockResolvedValue({
      id: "pi_31",
      client_secret: "pi_31_secret",
    });

    await expect(service.createCheckout(5, [8])).resolves.toEqual({
      orderId: 31,
      clientSecret: "pi_31_secret",
      alreadyPaid: false,
    });

    expect(stripe.createPaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        amountCents: 2_500,
        currency: "usd",
        metadata: { userId: "5", storeOrderId: "31" },
      })
    );
    expect(prisma.payment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        amountCents: 2_500,
        status: PaymentStatus.PENDING,
        storeOrderId: 31,
      }),
    });
  });

  it("reuses the pending Stripe intent for a retry of the same cart", async () => {
    prisma.digitalProduct.findMany.mockResolvedValue([
      { id: 8, priceUsdCents: 2_500 },
    ]);
    prisma.digitalProductEntitlement.findMany.mockResolvedValue([]);
    prisma.storeOrder.findMany.mockResolvedValue([
      {
        id: 31,
        items: [{ productId: 8, quantity: 1 }],
        payment: { stripePaymentIntentId: "pi_31" },
      },
    ]);
    stripe.retrievePaymentIntent.mockResolvedValue({
      id: "pi_31",
      status: "requires_payment_method",
      client_secret: "pi_31_secret",
    });

    await expect(service.createCheckout(5, [8])).resolves.toEqual({
      orderId: 31,
      clientSecret: "pi_31_secret",
      alreadyPaid: false,
    });
    expect(prisma.storeOrder.create).not.toHaveBeenCalled();
    expect(stripe.createPaymentIntent).not.toHaveBeenCalled();
  });

  it("rejects products already owned by the account", async () => {
    prisma.digitalProduct.findMany.mockResolvedValue([
      { id: 8, priceUsdCents: 2_500 },
    ]);
    prisma.digitalProductEntitlement.findMany.mockResolvedValue([
      { productId: 8 },
    ]);

    await expect(service.createCheckout(5, [8])).rejects.toThrow(
      ConflictException
    );
    expect(prisma.storeOrder.create).not.toHaveBeenCalled();
    expect(stripe.createPaymentIntent).not.toHaveBeenCalled();
  });

  it("grants entitlements idempotently when Stripe webhook and return confirmation race", async () => {
    prisma.payment.findUnique.mockResolvedValue({
      id: 13,
      userId: 5,
      status: PaymentStatus.PENDING,
      storeOrder: {
        id: 31,
        items: [{ id: 41, productId: 8 }],
      },
    });
    prisma.payment.update.mockResolvedValue({});
    prisma.storeOrder.updateMany.mockResolvedValue({ count: 1 });
    prisma.digitalProductEntitlement.upsert.mockResolvedValue({});

    await service.fulfillPaymentIntent("pi_31", "ch_31");
    await service.fulfillPaymentIntent("pi_31", "ch_31");

    expect(prisma.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 13, status: { not: PaymentStatus.REFUNDED } },
        data: expect.objectContaining({ status: PaymentStatus.SUCCEEDED }),
      })
    );
    expect(prisma.storeOrder.updateMany).toHaveBeenCalledWith({
      where: {
        id: 31,
        status: { in: [StoreOrderStatus.PENDING, StoreOrderStatus.PAID] },
      },
      data: { status: StoreOrderStatus.PAID },
    });
    expect(prisma.digitalProductEntitlement.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.digitalProductEntitlement.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_productId: { userId: 5, productId: 8 } },
        update: expect.objectContaining({ revokedAt: null }),
      })
    );
  });

  it("only exposes internal app paths as product access links", async () => {
    await expect(
      service.createProduct({
        slug: "outside-link",
        kind: DigitalProductKind.EBOOK,
        title: "Workbook",
        description: "Practice book",
        priceUsdCents: 500,
        accessUrl: "https://example.com/file.pdf",
      })
    ).rejects.toThrow(BadRequestException);
    expect(prisma.digitalProduct.create).not.toHaveBeenCalled();
  });

  it("calculates quantity from server prices and stores it on the order line", async () => {
    prisma.digitalProduct.findMany.mockResolvedValue([
      {
        id: 8,
        title: "JLPT N5",
        priceUsdCents: 299,
        accessUrl: "/mori",
      },
    ]);
    prisma.digitalProductEntitlement.findMany.mockResolvedValue([]);
    prisma.user.findUnique.mockResolvedValue({
      email: "learner@example.com",
      name: "Learner",
    });
    prisma.subscription.findFirst.mockResolvedValue(null);
    stripe.createCustomer.mockResolvedValue({ id: "cus_1" });
    prisma.storeOrder.create.mockResolvedValue({ id: 32, items: [] });
    stripe.createPaymentIntent.mockResolvedValue({
      id: "pi_32",
      client_secret: "pi_32_secret",
    });

    await service.createCheckout(5, {
      items: [{ productId: 8, quantity: 3 }],
    });

    expect(prisma.storeOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amountUsdCents: 897,
          items: {
            create: [
              expect.objectContaining({
                productId: 8,
                quantity: 3,
                priceUsdCents: 299,
              }),
            ],
          },
        }),
      })
    );
    expect(stripe.createPaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({ amountCents: 897 })
    );
  });

  it("allows only one concurrent checkout to reserve the final copy", async () => {
    let remainingStock = 1;
    let nextOrderId = 40;
    prisma.digitalProduct.findMany.mockResolvedValue([
      {
        id: 8,
        title: "JLPT N5",
        priceUsdCents: 299,
        accessUrl: "/mori",
      },
    ]);
    prisma.digitalProductEntitlement.findMany.mockResolvedValue([]);
    prisma.user.findUnique.mockResolvedValue({
      email: "learner@example.com",
      name: "Learner",
    });
    prisma.subscription.findFirst.mockResolvedValue(null);
    prisma.digitalProduct.updateMany.mockImplementation(
      async ({
        where,
        data,
      }: {
        where: { stockQuantity: { gte: number } };
        data: { stockQuantity: { decrement: number } };
      }) => {
        if (remainingStock < where.stockQuantity.gte) return { count: 0 };
        remainingStock -= data.stockQuantity.decrement;
        return { count: 1 };
      }
    );
    prisma.storeOrder.create.mockImplementation(async () => ({
      id: nextOrderId++,
      items: [],
    }));
    stripe.createCustomer.mockResolvedValue({ id: "cus_1" });
    stripe.createPaymentIntent.mockImplementation(
      async ({ idempotencyKey }: { idempotencyKey: string }) => ({
        id: `pi_${idempotencyKey}`,
        client_secret: `${idempotencyKey}_secret`,
      })
    );

    const results = await Promise.allSettled([
      service.createCheckout(5, { items: [{ productId: 8, quantity: 1 }] }),
      service.createCheckout(6, { items: [{ productId: 8, quantity: 1 }] }),
    ]);

    expect(
      results.filter((result) => result.status === "fulfilled")
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === "rejected")
    ).toHaveLength(1);
    expect(remainingStock).toBe(0);
    expect(prisma.storeOrder.create).toHaveBeenCalledTimes(1);
    expect(stripe.createPaymentIntent).toHaveBeenCalledTimes(1);
  });

  it("refuses checkout before contacting Stripe unless test keys are configured", async () => {
    stripe.assertTestMode.mockImplementation(() => {
      throw new Error("Stripe test mode required");
    });

    await expect(
      service.createCheckout(5, { items: [{ productId: 8, quantity: 1 }] })
    ).rejects.toThrow("Stripe test mode required");
    expect(prisma.digitalProduct.findMany).not.toHaveBeenCalled();
    expect(stripe.createPaymentIntent).not.toHaveBeenCalled();
  });

  it("returns reserved copies when Stripe cannot create a payment intent", async () => {
    prisma.digitalProduct.findMany.mockResolvedValue([
      {
        id: 8,
        title: "JLPT N5",
        priceUsdCents: 299,
        accessUrl: "/mori",
      },
    ]);
    prisma.digitalProductEntitlement.findMany.mockResolvedValue([]);
    prisma.user.findUnique.mockResolvedValue({
      email: "learner@example.com",
      name: "Learner",
    });
    prisma.subscription.findFirst.mockResolvedValue(null);
    prisma.storeOrder.create.mockResolvedValue({ id: 33, items: [] });
    prisma.storeOrder.findUnique.mockResolvedValue({
      status: StoreOrderStatus.PENDING,
      items: [{ productId: 8, quantity: 2 }],
    });
    prisma.storeOrder.updateMany.mockResolvedValue({ count: 1 });
    stripe.createCustomer.mockResolvedValue({ id: "cus_1" });
    stripe.createPaymentIntent.mockRejectedValue(
      new Error("Stripe unavailable")
    );

    await expect(
      service.createCheckout(5, { items: [{ productId: 8, quantity: 2 }] })
    ).rejects.toThrow("Stripe unavailable");

    expect(prisma.storeOrder.updateMany).toHaveBeenCalledWith({
      where: { id: 33, status: StoreOrderStatus.PENDING },
      data: { status: StoreOrderStatus.FAILED },
    });
    expect(prisma.digitalProduct.update).toHaveBeenCalledWith({
      where: { id: 8 },
      data: {
        stockQuantity: { increment: 2 },
        stockVersion: { increment: 1 },
      },
    });
  });

  it("releases a reservation exactly once when a pending payment is canceled", async () => {
    prisma.payment.findUnique.mockResolvedValue({
      id: 14,
      storeOrderId: 34,
      status: PaymentStatus.PENDING,
    });
    prisma.storeOrder.findUnique.mockResolvedValue({
      status: StoreOrderStatus.PENDING,
      items: [{ productId: 8, quantity: 2 }],
    });
    prisma.storeOrder.updateMany.mockResolvedValue({ count: 1 });

    await service.markPaymentFailed("pi_34", true);

    expect(prisma.digitalProduct.update).toHaveBeenCalledWith({
      where: { id: 8 },
      data: {
        stockQuantity: { increment: 2 },
        stockVersion: { increment: 1 },
      },
    });
    expect(prisma.storeOrder.updateMany).toHaveBeenCalledWith({
      where: { id: 34, status: StoreOrderStatus.PENDING },
      data: { status: StoreOrderStatus.FAILED },
    });
  });

  it("restores refunded stock only on the first full-refund event", async () => {
    prisma.payment.findFirst.mockResolvedValue({ id: 15, storeOrderId: 35 });
    prisma.storeOrder.findUnique.mockResolvedValue({
      status: StoreOrderStatus.PAID,
      items: [{ productId: 8, quantity: 2 }],
    });
    prisma.storeOrder.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    const refund = {
      chargeId: "ch_35",
      paymentIntentId: "pi_35",
      amountCents: 598,
      amountRefundedCents: 598,
    };
    await service.syncRefundedCharge(refund);
    await service.syncRefundedCharge(refund);

    expect(prisma.digitalProduct.update).toHaveBeenCalledTimes(1);
    expect(prisma.digitalProduct.update).toHaveBeenCalledWith({
      where: { id: 8 },
      data: {
        stockQuantity: { increment: 2 },
        stockVersion: { increment: 1 },
      },
    });
    expect(prisma.storeOrder.updateMany).toHaveBeenCalledWith({
      where: {
        id: 35,
        status: { in: [StoreOrderStatus.PENDING, StoreOrderStatus.PAID] },
      },
      data: { status: StoreOrderStatus.REFUNDED },
    });
  });
});
