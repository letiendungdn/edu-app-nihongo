import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "@app/prisma";
import {
  OptionalJwtAuthGuard,
  Public,
  type AuthUserPayload,
} from "@app/common";
import { ContentAccessService } from "./content-access.service";

@ApiTags("dictation")
@Controller("api/dictation")
export class DictationController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contentAccess: ContentAccessService,
  ) {}

  @Get("vocab")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Get vocabulary list for dictation practice" })
  async getVocab(
    @Query("lessonNumber") lessonNumber?: string,
    @Query("limit") limit?: string,
    @Req() req?: { user?: AuthUserPayload | null },
  ) {
    if (lessonNumber) {
      await this.contentAccess.assertLessonAccess(
        +lessonNumber,
        "vocabulary",
        req?.user,
      );
    }
    const lessonId = lessonNumber
      ? (
          await this.prisma.lesson.findUnique({
            where: { lessonNumber: +lessonNumber },
            select: { id: true },
          })
        )?.id
      : undefined;

    const take = limit ? +limit : 30;
    const vocabularies = lessonId
      ? (
          await this.prisma.vocabularyPlacement.findMany({
            where: { lessonId },
            select: {
              lessonId: true,
              vocabulary: {
                select: {
                  id: true,
                  kanji: true,
                  kana: true,
                  romaji: true,
                  meaning: true,
                },
              },
            },
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
            take,
          })
        ).map((placement) => ({
          ...placement.vocabulary,
          lessonId: placement.lessonId,
        }))
      : await this.prisma.vocabulary.findMany({
          select: {
            id: true,
            kanji: true,
            kana: true,
            romaji: true,
            meaning: true,
            lessonId: true,
          },
          orderBy: { id: "asc" },
          take,
        });
    return this.contentAccess.filterRecords(
      "vocabulary",
      vocabularies,
      req?.user,
    );
  }

  @Post("attempt")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Record a dictation attempt" })
  recordAttempt(
    @Body() body: { vocabId: number; userInput: string; correct: boolean },
    @Req() req: { user?: AuthUserPayload | null },
  ) {
    return this.contentAccess
      .assertRecordAccess("vocabulary", body.vocabId, req.user)
      .then(() =>
        this.prisma.dictationAttempt.create({
          data: {
            vocabId: body.vocabId,
            userInput: body.userInput,
            correct: body.correct,
            userId: req.user?.id ?? null,
          },
        }),
      );
  }

  @Get("stats")
  @ApiOperation({ summary: "Get dictation stats for current user" })
  async getStats(@Req() req: { user: AuthUserPayload }) {
    const userId = req.user.id;
    const [total, correct] = await Promise.all([
      this.prisma.dictationAttempt.count({ where: { userId } }),
      this.prisma.dictationAttempt.count({ where: { userId, correct: true } }),
    ]);
    return {
      total,
      correct,
      accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
    };
  }
}
