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

    await repository.submitSrsReview(7, 42, 4);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.mlStudyEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 7,
          vocabularyId: 42,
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
});
