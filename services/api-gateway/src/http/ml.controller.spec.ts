import { MlController } from "./ml.controller";
import { PrismaService } from "@app/prisma";
import { Role } from "@prisma/client";

describe("MlController consent", () => {
  it("deletes collected events when consent is revoked", async () => {
    const tx = {
      mlStudyEvent: { deleteMany: jest.fn().mockResolvedValue({ count: 3 }) },
      mlExperimentExposure: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      mlExperimentAssignment: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      mlConsent: { upsert: jest.fn().mockResolvedValue({ enabled: false }) },
    };
    const prisma = {
      $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
        callback(tx)
      ),
    } as unknown as PrismaService;
    const controller = new MlController(prisma);

    const result = await controller.revokeConsent({
      id: 8,
      email: "learner@example.test",
      role: Role.USER,
      name: null,
    });

    expect(tx.mlStudyEvent.deleteMany).toHaveBeenCalledWith({
      where: { userId: 8 },
    });
    expect(tx.mlExperimentExposure.deleteMany).toHaveBeenCalledWith({
      where: { userId: 8 },
    });
    expect(tx.mlConsent.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 8 },
        update: { enabled: false, policyVersion: "ml-v1" },
      })
    );
    expect(result).toEqual({ enabled: false, erasedEvents: true });
  });
});
