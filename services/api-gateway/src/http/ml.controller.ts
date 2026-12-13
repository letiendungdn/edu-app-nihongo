import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Param,
  Put,
  Query,
  ServiceUnavailableException,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  UnsupportedMediaTypeException,
  UseGuards,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { randomInt } from "node:crypto";
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  IsIn,
  Matches,
} from "class-validator";
import {
  CurrentUser,
  Roles,
  RolesGuard,
  type AuthUserPayload,
} from "@app/common";
import { PrismaService } from "@app/prisma";
import { Prisma, Role } from "@prisma/client";

class MlConsentDto {
  @IsBoolean()
  enabled!: boolean;
}

class MlRegisterModelDto {
  @IsString()
  @Matches(/^srs-ranker$/)
  modelType!: string;
  @IsString()
  @Matches(/^srs-logreg-v\d+-\d{8}T\d{6}Z$/)
  version!: string;
  @IsString()
  @IsIn(["synthetic", "consented-db"])
  source!: string;
  @IsString()
  artifactUri!: string;
  @IsObject()
  metricsJson!: Record<string, unknown>;
  @IsOptional()
  @IsString()
  gitCommit?: string;
  @IsOptional()
  @IsString()
  datasetHash?: string;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (typeof value === "object" && value !== null) {
    return `{${Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

interface UploadedAudio {
  buffer: Buffer;
  mimetype: string;
}

@ApiTags("machine-learning")
@ApiBearerAuth()
@Controller("api/ml")
export class MlController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("models")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  listModels(@Query("modelType") modelType?: string) {
    return this.prisma.mlModelRegistry.findMany({
      where: modelType ? { modelType } : undefined,
      select: {
        modelType: true,
        version: true,
        source: true,
        artifactUri: true,
        status: true,
        metricsJson: true,
        gitCommit: true,
        datasetHash: true,
        promotedAt: true,
        createdAt: true,
      },
      orderBy: [{ modelType: "asc" }, { createdAt: "desc" }],
    });
  }

  @Post("models")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  registerModel(@Body() dto: MlRegisterModelDto) {
    const expectedArtifact = `local://models/${dto.version}.joblib`;
    if (dto.artifactUri !== expectedArtifact) {
      throw new BadRequestException(`artifactUri must be ${expectedArtifact}`);
    }
    return this.prisma.mlModelRegistry.create({
      data: {
        modelType: dto.modelType,
        version: dto.version,
        source: dto.source,
        artifactUri: dto.artifactUri,
        metricsJson: dto.metricsJson as Prisma.InputJsonValue,
        gitCommit: dto.gitCommit ?? null,
        datasetHash: dto.datasetHash ?? null,
        status: "candidate",
      },
      select: {
        modelType: true,
        version: true,
        source: true,
        artifactUri: true,
        status: true,
        metricsJson: true,
        gitCommit: true,
        datasetHash: true,
        promotedAt: true,
        createdAt: true,
      },
    });
  }

  @Post("models/:version/promote")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async promoteModel(
    @Param("version") version: string,
    @Query("modelType") modelType: string
  ) {
    if (!modelType || !version) {
      throw new BadRequestException("modelType and version are required");
    }
    const candidate = await this.prisma.mlModelRegistry.findUnique({
      where: { modelType_version: { modelType, version } },
    });
    if (!candidate)
      throw new BadRequestException("Model version is not registered");
    const validation = (await this.requestMl(
      `/models/${encodeURIComponent(version)}/validate`,
      { method: "POST" }
    )) as {
      valid: boolean;
      version: string;
      source: string;
      datasetHash: string;
      metrics: Record<string, unknown>;
    };
    if (
      !validation.valid ||
      validation.version !== version ||
      validation.source !== candidate.source ||
      validation.datasetHash !== candidate.datasetHash ||
      canonicalJson(validation.metrics) !== canonicalJson(candidate.metricsJson)
    ) {
      throw new BadRequestException("Model artifact validation failed");
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.mlModelRegistry.updateMany({
        where: { modelType, status: "active" },
        data: { status: "archived" },
      });
      return tx.mlModelRegistry.update({
        where: { modelType_version: { modelType, version } },
        data: { status: "active", promotedAt: new Date() },
        select: {
          modelType: true,
          version: true,
          source: true,
          status: true,
          promotedAt: true,
        },
      });
    });
  }

  @Post("models/:version/rollback")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async rollbackModel(
    @Param("version") version: string,
    @Query("modelType") modelType: string
  ) {
    if (!modelType || !version) {
      throw new BadRequestException("modelType and version are required");
    }
    const candidate = await this.prisma.mlModelRegistry.findUnique({
      where: { modelType_version: { modelType, version } },
    });
    if (!candidate)
      throw new BadRequestException("Model version is not registered");
    const validation = (await this.requestMl(
      `/models/${encodeURIComponent(version)}/validate`,
      { method: "POST" }
    )) as {
      valid: boolean;
      version: string;
      source: string;
      datasetHash: string;
      metrics: Record<string, unknown>;
    };
    if (
      !validation.valid ||
      validation.version !== version ||
      validation.source !== candidate.source ||
      validation.datasetHash !== candidate.datasetHash ||
      canonicalJson(validation.metrics) !== canonicalJson(candidate.metricsJson)
    ) {
      throw new BadRequestException("Rollback artifact validation failed");
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.mlModelRegistry.updateMany({
        where: { modelType, status: "active" },
        data: { status: "archived" },
      });
      return tx.mlModelRegistry.update({
        where: { modelType_version: { modelType, version } },
        data: { status: "active", promotedAt: new Date() },
        select: {
          modelType: true,
          version: true,
          source: true,
          status: true,
          promotedAt: true,
        },
      });
    });
  }

  private async srsExperiment(userId: number) {
    const key = "srs-ranking-v2";
    return this.prisma.$transaction(async (tx) => {
      const consent = await tx.$queryRaw<Array<{ enabled: boolean }>>`
        SELECT "enabled" FROM "MlConsent" WHERE "userId" = ${userId} FOR UPDATE
      `;
      if (!consent[0]?.enabled) {
        return { key, variant: "sm2-control" as const, track: false };
      }
      const existing = await tx.mlExperimentAssignment.findUnique({
        where: { userId_key: { userId, key } },
        select: { variant: true },
      });
      if (existing) {
        return {
          key,
          variant: existing.variant as "sm2-control" | "ml-treatment",
          track: true,
        };
      }
      const variant = randomInt(2) === 0 ? "sm2-control" : "ml-treatment";
      await tx.mlExperimentAssignment.upsert({
        where: { userId_key: { userId, key } },
        create: { userId, key, variant },
        update: {},
      });
      const assignment = await tx.mlExperimentAssignment.findUniqueOrThrow({
        where: { userId_key: { userId, key } },
        select: { variant: true },
      });
      return {
        key,
        variant: assignment.variant as "sm2-control" | "ml-treatment",
        track: true,
      };
    });
  }

  private async createSrsExposure(
    userId: number,
    experiment: {
      key: string;
      variant: "sm2-control" | "ml-treatment";
      track: boolean;
    },
    cardIds: number[],
    modelVersion: string | null,
    modelSource: string
  ): Promise<string | null> {
    if (!experiment.track || cardIds.length === 0) return null;
    return this.prisma.$transaction(async (tx) => {
      const consent = await tx.$queryRaw<Array<{ enabled: boolean }>>`
        SELECT "enabled" FROM "MlConsent" WHERE "userId" = ${userId} FOR UPDATE
      `;
      if (!consent[0]?.enabled) return null;
      const exposure = await tx.mlExperimentExposure.create({
        data: {
          userId,
          key: experiment.key,
          variant: experiment.variant,
          modelVersion,
          modelSource,
          cardIds,
        },
        select: { id: true },
      });
      return exposure.id;
    });
  }

  @Get("consent")
  @ApiOperation({
    summary: "Get opt-in status for anonymous ML learning events",
  })
  async getConsent(@CurrentUser() user: AuthUserPayload) {
    const consent = await this.prisma.mlConsent.findUnique({
      where: { userId: user.id },
      select: { enabled: true, policyVersion: true, updatedAt: true },
    });
    return {
      enabled: consent?.enabled ?? false,
      policyVersion: consent?.policyVersion ?? "ml-v1",
      updatedAt: consent?.updatedAt ?? null,
    };
  }

  @Get("experiment/srs-ranking")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: "Aggregate SRS ranking A/B experiment results" })
  async getSrsExperimentResults() {
    const groups = await this.prisma.$queryRaw<
      Array<{
        variant: string;
        exposures: bigint;
        exposedLearners: bigint;
        reviewEvents: bigint;
        learnersWithReviews: bigint;
        learnerAveragePassRate: number | null;
        learnerPassRateStddev: number | null;
      }>
    >`
      WITH exposure_stats AS (
        SELECT "variant", COUNT(*) AS exposures,
               COUNT(DISTINCT "userId") AS "exposedLearners"
        FROM "MlExperimentExposure"
        WHERE "key" = 'srs-ranking-v2'
        GROUP BY "variant"
      ),
      learner_rates AS (
        SELECT "experimentVariant" AS variant, "userId",
               COUNT(*) AS reviews,
               AVG(CASE WHEN "quality" >= 3 THEN 1.0 ELSE 0.0 END) AS pass_rate
        FROM "MlStudyEvent"
        WHERE "experimentKey" = 'srs-ranking-v2'
        GROUP BY "experimentVariant", "userId"
      ),
      learner_stats AS (
        SELECT variant, SUM(reviews) AS "reviewEvents",
               COUNT(*) AS "learnersWithReviews",
               AVG(pass_rate) AS "learnerAveragePassRate",
               STDDEV_SAMP(pass_rate) AS "learnerPassRateStddev"
        FROM learner_rates
        GROUP BY variant
      ),
      variants AS (
        SELECT unnest(ARRAY['sm2-control', 'ml-treatment']) AS variant
      )
      SELECT v.variant,
             COALESCE(e.exposures, 0) AS exposures,
             COALESCE(e."exposedLearners", 0) AS "exposedLearners",
             COALESCE(s."reviewEvents", 0) AS "reviewEvents",
             COALESCE(s."learnersWithReviews", 0) AS "learnersWithReviews",
             s."learnerAveragePassRate",
             s."learnerPassRateStddev"
      FROM variants v
      LEFT JOIN exposure_stats e USING (variant)
      LEFT JOIN learner_stats s USING (variant)
      ORDER BY v.variant
    `;
    return {
      key: "srs-ranking-v2",
      analysis:
        "Opt-in population; pass rate is conditional on reviewing; learner-level unweighted mean; descriptive, not causal.",
      groups: groups.map((group) => {
        const learners = Number(group.learnersWithReviews);
        const mean = group.learnerAveragePassRate ?? 0;
        const standardError =
          learners > 1 && group.learnerPassRateStddev !== null
            ? group.learnerPassRateStddev / Math.sqrt(learners)
            : null;
        return {
          variant: group.variant,
          exposures: Number(group.exposures),
          exposedLearners: Number(group.exposedLearners),
          reviewEvents: Number(group.reviewEvents),
          learnersWithReviews: learners,
          reviewedLearnerRate:
            Number(group.exposedLearners) > 0
              ? Number((learners / Number(group.exposedLearners)).toFixed(4))
              : null,
          learnerAveragePassRate: group.learnerAveragePassRate,
          approximate95PctCI:
            standardError === null
              ? null
              : [
                  Math.max(0, Number((mean - 1.96 * standardError).toFixed(4))),
                  Math.min(1, Number((mean + 1.96 * standardError).toFixed(4))),
                ],
        };
      }),
    };
  }

  @Put("consent")
  @ApiOperation({ summary: "Opt in or revoke ML training-data collection" })
  async setConsent(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: MlConsentDto
  ) {
    return this.prisma.$transaction(async (tx) => {
      const consent = await tx.mlConsent.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          enabled: dto.enabled,
          policyVersion: "ml-v1",
        },
        update: { enabled: dto.enabled, policyVersion: "ml-v1" },
        select: { enabled: true, policyVersion: true, updatedAt: true },
      });
      if (!dto.enabled) {
        await tx.mlStudyEvent.deleteMany({ where: { userId: user.id } });
        await tx.mlExperimentExposure.deleteMany({
          where: { userId: user.id },
        });
        await tx.mlExperimentAssignment.deleteMany({
          where: { userId: user.id, key: "srs-ranking-v2" },
        });
      }
      return consent;
    });
  }

  @Delete("consent")
  @ApiOperation({
    summary: "Revoke consent and erase previously collected events",
  })
  async revokeConsent(@CurrentUser() user: AuthUserPayload) {
    await this.prisma.$transaction(async (tx) => {
      await tx.mlConsent.upsert({
        where: { userId: user.id },
        create: { userId: user.id, enabled: false, policyVersion: "ml-v1" },
        update: { enabled: false, policyVersion: "ml-v1" },
      });
      await tx.mlStudyEvent.deleteMany({ where: { userId: user.id } });
      await tx.mlExperimentExposure.deleteMany({ where: { userId: user.id } });
      await tx.mlExperimentAssignment.deleteMany({
        where: { userId: user.id, key: "srs-ranking-v2" },
      });
    });
    return { enabled: false, erasedEvents: true };
  }

  @Get("recommendations")
  @ApiOperation({ summary: "Get ML-ranked SRS due cards" })
  async recommendations(
    @CurrentUser() user: AuthUserPayload,
    @Query("limit") limit?: string
  ) {
    const experiment = await this.srsExperiment(user.id);
    const requestedLimit = limit ? Number.parseInt(limit, 10) : 20;
    if (
      !Number.isInteger(requestedLimit) ||
      requestedLimit < 1 ||
      requestedLimit > 100
    ) {
      throw new BadRequestException("limit must be an integer from 1 to 100");
    }

    const activeModel =
      experiment.variant === "ml-treatment"
        ? await this.prisma.mlModelRegistry.findFirst({
            where: { modelType: "srs-ranker", status: "active" },
            select: { version: true },
            orderBy: { promotedAt: "desc" },
          })
        : null;
    const dueCards = await this.prisma.srsCard.findMany({
      where: {
        userId: user.id,
        contentType: "VOCABULARY",
        mastered: false,
        OR: [{ nextReviewAt: null }, { nextReviewAt: { lte: new Date() } }],
      },
      orderBy: [{ nextReviewAt: "asc" }],
      take: requestedLimit,
    });
    if (!dueCards.length) {
      return {
        modelVersion: null,
        modelSource: null,
        experiment,
        recommendations: [],
      };
    }

    const vocabularies = await this.prisma.vocabulary.findMany({
      where: { id: { in: dueCards.map((card) => card.contentId) } },
      include: { lesson: { select: { lessonNumber: true } } },
    });
    const vocabById = new Map(
      vocabularies.map((vocabulary) => [vocabulary.id, vocabulary])
    );
    const cards = dueCards.flatMap((card) => {
      const vocabulary = vocabById.get(card.contentId);
      if (!vocabulary) return [];
      return [
        {
          vocabId: vocabulary.id,
          kana: vocabulary.kana,
          kanji: vocabulary.kanji,
          meaning: vocabulary.meaning,
          lessonNumber: vocabulary.lesson.lessonNumber,
          easeFactor: card.easeFactor,
          interval: card.interval,
          repetitions: card.repetitions,
          nextReviewAt: card.nextReviewAt?.toISOString() ?? null,
          lastReviewedAt: card.lastReviewedAt?.toISOString() ?? null,
          correctCount: card.correctCount,
          wrongCount: card.wrongCount,
        },
      ];
    });
    if (experiment.variant === "sm2-control") {
      const exposureId = await this.createSrsExposure(
        user.id,
        experiment,
        cards.map((card) => card.vocabId),
        null,
        "sm2-control"
      );
      return {
        modelVersion: null,
        modelSource: "sm2-control",
        experiment,
        exposureId,
        recommendations: cards,
      };
    }

    if (!activeModel) {
      const exposureId = await this.createSrsExposure(
        user.id,
        experiment,
        cards.map((card) => card.vocabId),
        null,
        "sm2-no-active-model"
      );
      return {
        modelVersion: null,
        modelSource: "sm2-no-active-model",
        fallback: true,
        experiment,
        exposureId,
        recommendations: cards,
      };
    }

    let result: {
      modelVersion: string | null;
      modelSource: string | null;
      recommendations: unknown[];
    };
    try {
      result = (await this.requestMl("/recommendations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cards, modelVersion: activeModel.version }),
      })) as typeof result;
    } catch (error) {
      if (!(error instanceof ServiceUnavailableException)) throw error;
      const exposureId = await this.createSrsExposure(
        user.id,
        experiment,
        cards.map((card) => card.vocabId),
        null,
        "sm2-fallback"
      );
      return {
        modelVersion: null,
        modelSource: "sm2-fallback",
        fallback: true,
        experiment,
        exposureId,
        recommendations: cards,
      };
    }
    const exposureId = await this.createSrsExposure(
      user.id,
      experiment,
      cards.map((card) => card.vocabId),
      result.modelVersion,
      result.modelSource ?? "ml"
    );
    return { ...result, experiment, exposureId };
  }

  @Post("pronunciation/assess")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(
    FileInterceptor("audio", { limits: { fileSize: 5 * 1024 * 1024 } })
  )
  @ApiOperation({
    summary: "Assess spoken Japanese with the local Whisper model",
  })
  async assessPronunciation(
    @Body("target") target: string,
    @UploadedFile() file?: UploadedAudio
  ) {
    if (!target?.trim() || target.length > 100) {
      throw new BadRequestException("target must contain 1-100 characters");
    }
    if (!file) throw new BadRequestException("audio file is required");
    const contentType = file.mimetype.split(";", 1)[0].trim().toLowerCase();
    const allowedAudioTypes = new Set([
      "audio/webm",
      "audio/mp4",
      "audio/ogg",
      "audio/wav",
      "audio/x-wav",
      "audio/mpeg",
    ]);
    if (!allowedAudioTypes.has(contentType)) {
      throw new UnsupportedMediaTypeException("Unsupported audio format");
    }

    const form = new FormData();
    form.set("target", target);
    const audioBytes = new ArrayBuffer(file.buffer.byteLength);
    new Uint8Array(audioBytes).set(file.buffer);
    form.set(
      "audio",
      new Blob([audioBytes], { type: contentType }),
      "recording"
    );
    return this.requestMl("/pronunciation/assess", {
      method: "POST",
      body: form,
    });
  }

  private async requestMl(path: string, init: RequestInit): Promise<unknown> {
    const baseUrl = process.env.ML_SERVICE_URL;
    const token = process.env.ML_SERVICE_TOKEN;
    if (!baseUrl || !token) {
      throw new ServiceUnavailableException(
        "Local ML service is not configured"
      );
    }
    try {
      const response = await fetch(`${baseUrl.replace(/\/+$/, "")}${path}`, {
        ...init,
        headers: {
          ...init.headers,
          "X-ML-Service-Token": token,
        },
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok) {
        throw new ServiceUnavailableException(
          `Local ML service returned HTTP ${response.status}`
        );
      }
      return await response.json();
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException("Local ML service is unavailable");
    }
  }
}
