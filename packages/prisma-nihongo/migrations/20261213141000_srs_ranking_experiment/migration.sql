ALTER TABLE "MlStudyEvent"
ADD COLUMN "experimentKey" TEXT NOT NULL DEFAULT 'srs-ranking-v1',
ADD COLUMN "experimentVariant" TEXT NOT NULL DEFAULT 'sm2-control';
