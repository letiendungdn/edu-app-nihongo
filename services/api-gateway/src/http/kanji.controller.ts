import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ClientProxy } from "@nestjs/microservices";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@prisma/client";
import { firstValueFrom } from "rxjs";
import {
  CONTENT_PATTERNS,
  CreateKanjiVocabDto,
  CreateKanjiEntryDto,
  CreateKanjiLessonDto,
  ReorderKanjiVocabDto,
  UpdateKanjiVocabDto,
  UpdateKanjiEntryDto,
  UpdateKanjiLessonDto,
} from "@app/contracts";
import {
  OptionalJwtAuthGuard,
  Public,
  Roles,
  RolesGuard,
  type AuthUserPayload,
} from "@app/common";
import { ContentAccessService } from "./content-access.service";

type AccessRecord = { id: number; [key: string]: unknown };
type AccessCollection<T> = T[] | { data: T[]; [key: string]: unknown };
type KanjiLessonAccessRecord = {
  lessonNumber: number;
  jlptLevel: string | null;
  [key: string]: unknown;
};

@ApiTags("kanji")
@Controller("api")
export class KanjiController {
  constructor(
    @Inject("CONTENT_SERVICE") private readonly contentClient: ClientProxy,
    private readonly contentAccess: ContentAccessService,
  ) {}

  @Get("kanji-lessons")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "List kanji lessons" })
  async findAllLessons(@Req() req: { user?: AuthUserPayload | null }) {
    const lessons = await firstValueFrom(
      this.contentClient.send<KanjiLessonAccessRecord[]>(
        CONTENT_PATTERNS.GET_KANJI_LESSONS,
        {},
      ),
    );
    return this.contentAccess.filterDescriptors(
      "kanji",
      lessons,
      (lesson) => ({
        jlptLevel: lesson.jlptLevel,
        lessonNumber: lesson.lessonNumber,
      }),
      req.user,
    );
  }

  @Post("kanji-lessons")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create kanji lesson (admin)" })
  createLesson(@Body() dto: CreateKanjiLessonDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.CREATE_KANJI_LESSON, dto),
    );
  }

  @Patch("kanji-lessons/:id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update kanji lesson (admin)" })
  updateLesson(@Param("id") id: string, @Body() dto: UpdateKanjiLessonDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.UPDATE_KANJI_LESSON, {
        id: +id,
        dto,
      }),
    );
  }

  @Delete("kanji-lessons/:id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete kanji lesson (admin)" })
  removeLesson(@Param("id") id: string) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.DELETE_KANJI_LESSON, {
        id: +id,
      }),
    );
  }

  @Get("kanji-components")
  @Public()
  @ApiOperation({
    summary: "List kanji components / radicals (structure panel)",
  })
  findComponents() {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.GET_KANJI_COMPONENTS, {}),
    );
  }

  @Get("kanji")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "List kanji entries" })
  async findEntries(
    @Query("lessonNumber") lessonNumber?: string,
    @Query("q") q?: string,
    @Query("jlptLevel") jlptLevel?: string,
    @Req() req?: { user?: AuthUserPayload | null },
  ) {
    if (lessonNumber) {
      await this.contentAccess.assertLessonAccess(
        +lessonNumber,
        "kanji",
        req?.user,
      );
    }
    const entries = await firstValueFrom(
      this.contentClient.send<AccessCollection<AccessRecord>>(
        CONTENT_PATTERNS.GET_KANJI_ENTRIES,
        {
          lessonNumber: lessonNumber ? +lessonNumber : undefined,
          query: q?.trim() || undefined,
          jlptLevel: jlptLevel?.trim() || undefined,
        },
      ),
    );
    return this.contentAccess.filterRecords(
      "kanji",
      entries,
      req?.user,
    );
  }

  @Get("kanji/:id")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Get kanji entry by id" })
  async findOne(
    @Param("id") id: string,
    @Req() req: { user?: AuthUserPayload | null },
  ) {
    const entry = await firstValueFrom(
      this.contentClient.send<AccessRecord | null>(
        CONTENT_PATTERNS.GET_KANJI_ENTRY,
        { id: +id },
      ),
    );
    if (entry) {
      await this.contentAccess.assertRecordAccess("kanji", +id, req.user);
    }
    return entry;
  }

  @Post("kanji")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create kanji entry (admin)" })
  createEntry(@Body() dto: CreateKanjiEntryDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.CREATE_KANJI_ENTRY, dto),
    );
  }

  @Patch("kanji/:id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update kanji entry (admin)" })
  updateEntry(@Param("id") id: string, @Body() dto: UpdateKanjiEntryDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.UPDATE_KANJI_ENTRY, {
        id: +id,
        dto,
      }),
    );
  }

  @Delete("kanji/:id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete kanji entry (admin)" })
  removeEntry(@Param("id") id: string) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.DELETE_KANJI_ENTRY, { id: +id }),
    );
  }

  @Post("kanji/:entryId/vocabularies")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Add related vocabulary to a kanji entry (admin)" })
  createVocab(
    @Param("entryId") entryId: string,
    @Body() dto: CreateKanjiVocabDto,
  ) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.CREATE_KANJI_VOCAB, {
        kanjiEntryId: +entryId,
        dto,
      }),
    );
  }

  @Put("kanji/:entryId/vocabularies/reorder")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Reorder related vocabularies (admin)" })
  reorderVocab(
    @Param("entryId") entryId: string,
    @Body() dto: ReorderKanjiVocabDto,
  ) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.REORDER_KANJI_VOCAB, {
        kanjiEntryId: +entryId,
        orderedIds: dto.orderedIds,
      }),
    );
  }

  @Patch("kanji-vocab/:id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update related vocabulary (admin)" })
  updateVocab(@Param("id") id: string, @Body() dto: UpdateKanjiVocabDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.UPDATE_KANJI_VOCAB, {
        id: +id,
        dto,
      }),
    );
  }

  @Delete("kanji-vocab/:id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete related vocabulary (admin)" })
  removeVocab(@Param("id") id: string) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.DELETE_KANJI_VOCAB, { id: +id }),
    );
  }
}
