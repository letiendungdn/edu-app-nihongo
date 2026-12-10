import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Put,
  Query,
  ServiceUnavailableException,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { IsBoolean } from "class-validator";
import { CurrentUser, type AuthUserPayload } from "@app/common";
import { PrismaService } from "@app/prisma";

class MlConsentDto {
  @IsBoolean()
  enabled!: boolean;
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
      await tx.mlStudyEvent.deleteMany({ where: { userId: user.id } });
      await tx.mlConsent.upsert({
        where: { userId: user.id },
        create: { userId: user.id, enabled: false, policyVersion: "ml-v1" },
        update: { enabled: false, policyVersion: "ml-v1" },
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
    const requestedLimit = limit ? Number.parseInt(limit, 10) : 20;
    if (
      !Number.isInteger(requestedLimit) ||
      requestedLimit < 1 ||
      requestedLimit > 100
    ) {
      throw new BadRequestException("limit must be an integer from 1 to 100");
    }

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
      return { modelVersion: null, modelSource: null, recommendations: [] };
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
    return this.requestMl("/recommendations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cards }),
    });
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
