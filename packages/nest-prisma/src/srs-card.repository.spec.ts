import { SrsCardRepository } from "./srs-card.repository";
import { PrismaService } from "./prisma.service";

describe("SrsCardRepository.submitSrsReview", () => {
  const existingCard = {
    easeFactor: 2.5,
    interval: 6,
    repetitions: 2,
    lastReviewedAt: new Date("2026-01-01T00:00:00.000Z"),
    nextReviewAt: new Date("2026-01-07T00:00:00.000Z"),
    correctCount: 3,
    wrongCount: 1,
  };

  function createRepository(consented: boolean) {
    const tx = {
      srsCard: {
        findUnique: jest.fn().mockResolvedValue(existingCard),
        upsert: jest.fn().mockResolvedValue({}),
      },
      mlExperimentExposure: {
        findFirst: jest.fn().mockResolvedValue({
          id: "00000000-0000-4000-8000-000000000001",
          key: "srs-ranking-v2",
          variant: "ml-treatment",
        }),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ enabled: consented }]),
      mlStudyEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
        callback(tx)
      ),
    } as unknown as PrismaService;
    return { repository: new SrsCardRepository(prisma), tx, prisma };
  }

  it("writes review snapshots only after explicit consent, atomically with the review", async () => {
    const { repository, tx, prisma } = createRepository(true);

    await repository.submitSrsReview(
      7,
      42,
      4,
      "00000000-0000-4000-8000-000000000001"
    );

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.mlStudyEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 7,
          vocabularyId: 42,
          exposureId: "00000000-0000-4000-8000-000000000001",
          experimentKey: "srs-ranking-v2",
          experimentVariant: "ml-treatment",
          quality: 4,
          intervalBefore: existingCard.interval,
          repetitionsBefore: existingCard.repetitions,
        }),
      })
    );
    expect(tx.$queryRaw.mock.calls[0][0].join("")).toContain("FOR UPDATE");
  });

  it("does not collect review events without opt-in", async () => {
    const { repository, tx } = createRepository(false);

    await repository.submitSrsReview(7, 42, 2);

    expect(tx.mlStudyEvent.create).not.toHaveBeenCalled();
  });

  it("does not attribute a review to an exposure owned by another user or card", async () => {
    const { repository, tx } = createRepository(true);
    tx.mlExperimentExposure.findFirst.mockResolvedValue(null);

    await repository.submitSrsReview(
      7,
      42,
      4,
      "00000000-0000-4000-8000-000000000001"
    );

    expect(tx.mlExperimentExposure.findFirst).toHaveBeenCalledWith({
      where: {
        id: "00000000-0000-4000-8000-000000000001",
        userId: 7,
        cardIds: { has: 42 },
      },
      select: { id: true, key: true, variant: true },
    });
    expect(tx.mlStudyEvent.create).not.toHaveBeenCalled();
  });
});
