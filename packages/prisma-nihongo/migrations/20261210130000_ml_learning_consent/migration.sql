CREATE TABLE "MlConsent" (
    "userId" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "policyVersion" TEXT NOT NULL DEFAULT 'ml-v1',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MlConsent_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "MlStudyEvent" (
    "id" BIGSERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "vocabularyId" INTEGER NOT NULL,
    "quality" INTEGER NOT NULL,
    "intervalBefore" INTEGER NOT NULL,
    "repetitionsBefore" INTEGER NOT NULL,
    "easeFactorBefore" DOUBLE PRECISION NOT NULL,
    "correctCountBefore" INTEGER NOT NULL,
    "wrongCountBefore" INTEGER NOT NULL,
    "overdueDaysBefore" DOUBLE PRECISION NOT NULL,
    "daysSinceReviewBefore" DOUBLE PRECISION NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MlStudyEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MlStudyEvent_userId_occurredAt_idx" ON "MlStudyEvent"("userId", "occurredAt");
CREATE INDEX "MlStudyEvent_occurredAt_idx" ON "MlStudyEvent"("occurredAt");

ALTER TABLE "MlConsent"
ADD CONSTRAINT "MlConsent_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MlStudyEvent"
ADD CONSTRAINT "MlStudyEvent_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
