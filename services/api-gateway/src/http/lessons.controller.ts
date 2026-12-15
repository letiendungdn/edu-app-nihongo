import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Delete,
  Inject,
  ParseIntPipe,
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
  CreateLessonDto,
  UpdateLessonDto,
} from "@app/contracts";
import {
  OptionalJwtAuthGuard,
  Public,
  Roles,
  RolesGuard,
  type AuthUserPayload,
} from "@app/common";
import { ContentAccessService } from "./content-access.service";

type LessonAccessRecord = {
  lessonNumber: number;
  jlptLevel: string | null;
  [key: string]: unknown;
};

@ApiTags("lessons")
@Controller("api/lessons")
export class LessonsController {
  constructor(
    @Inject("CONTENT_SERVICE") private readonly contentClient: ClientProxy,
    private readonly contentAccess: ContentAccessService,
  ) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create a lesson (admin)" })
  create(@Body() dto: CreateLessonDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.CREATE_LESSON, dto),
    );
  }

  @Get()
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "List all lessons" })
  async findAll(
    @Query("has") has?: "grammar" | "vocab",
    @Query("jlptLevel") jlptLevel?: string,
    @Query("q") q?: string,
    @Req() req?: { user?: AuthUserPayload | null },
  ) {
    const lessons = await firstValueFrom(
      this.contentClient.send<LessonAccessRecord[]>(
        CONTENT_PATTERNS.GET_LESSONS,
        {
          has,
          jlptLevel: jlptLevel?.trim() || undefined,
          query: q?.trim() || undefined,
        },
      ),
    );
    return this.contentAccess.filterLessons(lessons, req?.user);
  }

  @Get(":lessonNumber")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Get lesson by number" })
  async findOne(
    @Param("lessonNumber", ParseIntPipe) lessonNumber: number,
    @Req() req: { user?: AuthUserPayload | null },
  ) {
    await this.contentAccess.assertLessonAccess(lessonNumber, null, req.user);
    return firstValueFrom(
      this.contentClient.send<LessonAccessRecord>(
        CONTENT_PATTERNS.GET_LESSON,
        { lessonNumber },
      ),
    );
  }

  @Patch(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update a lesson (admin)" })
  update(@Param("id") id: string, @Body() dto: UpdateLessonDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.UPDATE_LESSON, { id: +id, dto }),
    );
  }

  @Delete(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete a lesson (admin)" })
  remove(@Param("id") id: string) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.DELETE_LESSON, { id: +id }),
    );
  }
}
