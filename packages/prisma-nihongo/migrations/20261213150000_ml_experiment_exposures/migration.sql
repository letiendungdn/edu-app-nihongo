UPDATE "MlStudyEvent"
SET "experimentKey" = 'legacy-unattributed',
    "experimentVariant" = 'legacy-unattributed';

ALTER TABLE "MlStudyEvent"
ADD COLUMN "exposureId" TEXT;

ALTER TABLE "MlStudyEvent"
ALTER COLUMN "experimentKey" DROP DEFAULT,
ALTER COLUMN "experimentVariant" DROP DEFAULT;

CREATE TABLE "MlExperimentExposure" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "variant" TEXT NOT NULL,
    "modelVersion" TEXT,
    "modelSource" TEXT NOT NULL,
    "cardIds" INTEGER[] NOT NULL,
    "exposedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MlExperimentExposure_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MlExperimentExposure_key_variant_exposedAt_idx"
ON "MlExperimentExposure"("key", "variant", "exposedAt");
CREATE INDEX "MlExperimentExposure_userId_exposedAt_idx"
ON "MlExperimentExposure"("userId", "exposedAt");

ALTER TABLE "MlExperimentExposure"
ADD CONSTRAINT "MlExperimentExposure_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MlExperimentExposure"
ADD CONSTRAINT "MlExperimentExposure_variant_check"
CHECK ("variant" IN ('sm2-control', 'ml-treatment'));

ALTER TABLE "MlExperimentAssignment"
ADD CONSTRAINT "MlExperimentAssignment_variant_check"
CHECK ("variant" IN ('sm2-control', 'ml-treatment'));

ALTER TABLE "MlStudyEvent"
ADD CONSTRAINT "MlStudyEvent_exposureId_fkey"
FOREIGN KEY ("exposureId") REFERENCES "MlExperimentExposure"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "MlStudyEvent_exposureId_idx" ON "MlStudyEvent"("exposureId");
CREATE INDEX "MlStudyEvent_experimentKey_experimentVariant_idx"
ON "MlStudyEvent"("experimentKey", "experimentVariant");
