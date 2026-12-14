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
    digitalProduct: { findMany: jest.Mock; create: jest.Mock };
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
    };
    payment: {
      create: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let stripe: {
    createCustomer: jest.Mock;
    createPaymentIntent: jest.Mock;
    retrievePaymentIntent: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      digitalProduct: {
        findMany: jest.fn(),
        create: jest.fn(),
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
      },
      payment: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => unknown) => callback(prisma)
    );
    prisma.storeOrder.findMany.mockResolvedValue([]);
    stripe = {
      createCustomer: jest.fn(),
      createPaymentIntent: jest.fn(),
      retrievePaymentIntent: jest.fn(),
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
        items: [{ productId: 8 }],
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
    prisma.storeOrder.update.mockResolvedValue({});
    prisma.digitalProductEntitlement.upsert.mockResolvedValue({});

    await service.fulfillPaymentIntent("pi_31", "ch_31");
    await service.fulfillPaymentIntent("pi_31", "ch_31");

    expect(prisma.payment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: PaymentStatus.SUCCEEDED }),
      })
    );
    expect(prisma.storeOrder.update).toHaveBeenCalledWith({
      where: { id: 31 },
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
});
