import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Body,
  Param,
  Delete,
  Query,
  Req,
  Inject,
  UseGuards,
} from "@nestjs/common";
import { ClientProxy } from "@nestjs/microservices";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Role } from "@prisma/client";
import { firstValueFrom } from "rxjs";
import {
  CONTENT_PATTERNS,
  CreateVocabularyDto,
  LessonPaginationDto,
  ReorderVocabularyDto,
  UpdateVocabularyDto,
} from "@app/contracts";
import {
  OptionalJwtAuthGuard,
  Public,
  Roles,
  RolesGuard,
  type AuthUserPayload,
} from "@app/common";
import { PrismaService } from "@app/prisma";
import { ContentAccessService } from "./content-access.service";

type AccessRecord = {
  id: number;
  kind?: string;
  [key: string]: unknown;
};
type AccessCollection<T> = T[] | { data: T[]; [key: string]: unknown };

const MAX_IRREGULAR_READING_PAIRS = 100;

/**
 * Query `pairs` dạng `漢字|かな,漢字|かな` do trang Từ đọc đặc biệt gửi lên.
 * Chỉ tra đúng cặp chữ Hán + cách đọc, không thay thế API danh sách từ vựng có phân quyền.
 */
export function parseIrregularReadingPairs(
  raw?: string
): Array<{ kanji: string; kana: string }> {
  if (!raw) return [];
  const pairs: Array<{ kanji: string; kana: string }> = [];
  const seen = new Set<string>();
  for (const item of raw.split(",")) {
    const sep = item.indexOf("|");
    if (sep <= 0) continue;
    const kanji = item.slice(0, sep).trim();
    const kana = item.slice(sep + 1).trim();
    if (!kanji || !kana) continue;
    const key = `${kanji}\u0000${kana}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push({ kanji, kana });
    if (pairs.length >= MAX_IRREGULAR_READING_PAIRS) break;
  }
  return pairs;
}

@ApiTags("vocabularies")
@Controller("api/vocabularies")
export class VocabulariesController {
  constructor(
    @Inject("CONTENT_SERVICE") private readonly contentClient: ClientProxy,
    private readonly prisma: PrismaService,
    private readonly contentAccess: ContentAccessService
  ) {}

  @Get("analysis-meta")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: "Metadata phân tích câu ví dụ từ từ điển và trợ từ",
  })
  async analysisMeta(@Req() req: { user?: AuthUserPayload | null }) {
    const [tokens, vocabularies] = await Promise.all([
      this.prisma.vocabAnalysisToken.findMany({
        orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { surface: "asc" }],
      }),
      this.prisma.vocabulary.findMany({
        select: {
          id: true,
          kanji: true,
          kana: true,
          romaji: true,
          meaning: true,
          partOfSpeech: true,
          sortOrder: true,
          lessonId: true,
        },
        orderBy: [{ lessonId: "asc" }, { sortOrder: "asc" }, { id: "asc" }],
      }),
    ]);

    const reservedSurfaces = new Set(
      tokens
        .filter((token) => token.kind !== "common")
        .map((token) => token.surface)
    );
    const vocabularyTokens = new Map<
      string,
      {
        id: number;
        surface: string;
        kind: "common";
        reading: string;
        romaji: string;
        gloss: string;
        pos: string;
        detail: string;
        sortOrder: number;
      }
    >();

    for (const vocabulary of vocabularies) {
      const surface = vocabulary.kanji?.trim() || vocabulary.kana.trim();
      const meaning = vocabulary.meaning.trim();
      if (
        !surface ||
        !meaning ||
        reservedSurfaces.has(surface) ||
        vocabularyTokens.has(surface)
      ) {
        continue;
      }
      const token = {
        id: vocabulary.id,
        surface,
        kind: "common",
        reading: vocabulary.kana,
        romaji: vocabulary.romaji,
        gloss: meaning,
        pos: vocabulary.partOfSpeech || "Từ vựng",
        detail: meaning,
        sortOrder: vocabulary.sortOrder,
      } as const;
      vocabularyTokens.set(surface, token);

      const kanaSurface = vocabulary.kana.trim();
      if (
        kanaSurface &&
        kanaSurface !== surface &&
        !reservedSurfaces.has(kanaSurface) &&
        !vocabularyTokens.has(kanaSurface)
      ) {
        vocabularyTokens.set(kanaSurface, {
          ...token,
          surface: kanaSurface,
        });
      }
    }

    const databaseSurfaces = new Set(vocabularyTokens.keys());
    const analysisTokens = [
      ...tokens.filter(
        (token) =>
          token.kind !== "common" || !databaseSurfaces.has(token.surface)
      ),
      ...vocabularyTokens.values(),
    ];
    const freeReferenceTokens = analysisTokens.filter(
      (token) => token.kind !== "common"
    );
    const courseVocabulary = analysisTokens.filter(
      (token) => token.kind === "common"
    );
    const accessibleVocabulary = await this.contentAccess.filterRecords(
      "vocabulary",
      courseVocabulary,
      req.user
    );
    return [
      ...freeReferenceTokens,
      ...(Array.isArray(accessibleVocabulary)
        ? accessibleVocabulary
        : accessibleVocabulary.data),
    ];
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create vocabulary entry (admin)" })
  create(@Body() dto: CreateVocabularyDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.CREATE_VOCABULARY, dto)
    );
  }

  @Get()
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  // SPA (mora / từ điển tranh / chia động từ…) đọc nhiều trang; ceiling toàn cục 120
  // dễ 429 khi tải dải bài. GET công khai này nới hơn — auth/AI vẫn giữ limit chặt.
  @Throttle({ default: { ttl: 60_000, limit: 300 } })
  @ApiOperation({ summary: "List vocabularies, optionally by lesson" })
  async findAll(
    @Query() query: LessonPaginationDto,
    @Req() req: { user?: AuthUserPayload | null }
  ) {
    if (query.lessonNumber) {
      await this.contentAccess.assertLessonAccess(
        query.lessonNumber,
        "vocabulary",
        req.user
      );
    }
    const result = await firstValueFrom(
      this.contentClient.send<AccessCollection<AccessRecord>>(
        CONTENT_PATTERNS.GET_VOCABULARIES,
        {
          lessonNumber: query.lessonNumber,
          page: query.page ?? 1,
          limit: query.limit ?? 50,
          jlptLevel: query.jlptLevel,
          query: query.q,
          script: query.script,
        }
      )
    );
    return this.contentAccess.filterRecords(
      "vocabulary",
      result,
      req.user
    );
  }

  @Put("reorder")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Reorder vocabularies in a lesson (admin)" })
  reorder(@Body() dto: ReorderVocabularyDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.REORDER_VOCABULARY, {
        lessonId: dto.lessonId,
        orderedIds: dto.orderedIds,
      })
    );
  }

  // Trang tra cứu cách đọc đặc biệt (熟字訓 / 当て字) là nội dung tham khảo công khai:
  // chỉ trả các dòng khớp đúng cặp kanji + kana của danh sách tuyển chọn, không mở toàn bộ kho từ.
  @Get("irregular-readings")
  @Public()
  @ApiOperation({
    summary: "Look up curated irregular-reading vocabulary rows by kanji+kana",
  })
  async irregularReadings(@Query("pairs") pairs?: string) {
    const exact = parseIrregularReadingPairs(pairs);
    if (!exact.length) return [];
    return this.prisma.vocabulary.findMany({
      where: {
        OR: exact.map(({ kanji, kana }) => ({ kanji, kana })),
      },
      select: {
        id: true,
        kanji: true,
        kana: true,
        romaji: true,
        meaning: true,
        jlptLevel: true,
        lessonId: true,
      },
    });
  }

  @Get(":id")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Get vocabulary by id" })
  async findOne(
    @Param("id") id: string,
    @Req() req: { user?: AuthUserPayload | null }
  ) {
    const vocabulary = await firstValueFrom(
      this.contentClient.send<AccessRecord | null>(
        CONTENT_PATTERNS.GET_VOCABULARY,
        { id: +id }
      )
    );
    if (vocabulary) {
      await this.contentAccess.assertRecordAccess("vocabulary", +id, req.user);
    }
    return vocabulary;
  }

  @Patch(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update vocabulary entry (admin)" })
  update(@Param("id") id: string, @Body() dto: UpdateVocabularyDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.UPDATE_VOCABULARY, {
        id: +id,
        dto,
      })
    );
  }

  @Delete(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete vocabulary (admin)" })
  remove(@Param("id") id: string, @Query("lessonId") lessonId?: string) {
    const parsedLessonId = lessonId ? Number(lessonId) : undefined;
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.DELETE_VOCABULARY, {
        id: +id,
        ...(Number.isSafeInteger(parsedLessonId) && parsedLessonId! > 0
          ? { lessonId: parsedLessonId }
          : {}),
      })
    );
  }
}
