CREATE TABLE "MlExperimentAssignment" (
    "id" BIGSERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "variant" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MlExperimentAssignment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MlExperimentAssignment_userId_key_key"
ON "MlExperimentAssignment"("userId", "key");
CREATE INDEX "MlExperimentAssignment_key_variant_idx"
ON "MlExperimentAssignment"("key", "variant");

ALTER TABLE "MlExperimentAssignment"
ADD CONSTRAINT "MlExperimentAssignment_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MlModelRegistry" (
    "id" BIGSERIAL NOT NULL,
    "modelType" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "artifactUri" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'candidate',
    "metricsJson" JSONB NOT NULL,
    "gitCommit" TEXT,
    "datasetHash" TEXT,
    "promotedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MlModelRegistry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MlModelRegistry_modelType_version_key"
ON "MlModelRegistry"("modelType", "version");
CREATE INDEX "MlModelRegistry_modelType_status_createdAt_idx"
ON "MlModelRegistry"("modelType", "status", "createdAt");

CREATE UNIQUE INDEX "MlModelRegistry_one_active_per_type_idx"
ON "MlModelRegistry"("modelType")
WHERE "status" = 'active';
