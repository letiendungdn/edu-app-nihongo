import {
  Controller,
  Get,
  Post,
  Patch,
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
import { Role } from "@prisma/client";
import { firstValueFrom } from "rxjs";
import {
  CONTENT_PATTERNS,
  CreateExerciseDto,
  UpdateExerciseDto,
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

@ApiTags("exercises")
@Controller("api/exercises")
export class ExercisesController {
  constructor(
    @Inject("CONTENT_SERVICE") private readonly contentClient: ClientProxy,
    private readonly contentAccess: ContentAccessService,
  ) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create exercise (admin)" })
  create(@Body() dto: CreateExerciseDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.CREATE_EXERCISE, dto),
    );
  }

  @Get()
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "List exercises, optionally by lesson" })
  async findAll(
    @Query("lessonNumber") lessonNumber?: string,
    @Query("jlptLevel") jlptLevel?: string,
    @Query("q") q?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Req() req?: { user?: AuthUserPayload | null },
  ) {
    if (lessonNumber) {
      await this.contentAccess.assertLessonAccess(
        +lessonNumber,
        "exercise",
        req?.user,
      );
    }
    const result = await firstValueFrom(
      this.contentClient.send<AccessCollection<AccessRecord>>(
        CONTENT_PATTERNS.GET_EXERCISES,
        {
          lessonNumber: lessonNumber ? +lessonNumber : undefined,
          jlptLevel: jlptLevel?.trim() || undefined,
          query: q?.trim() || undefined,
          page: page ? +page : undefined,
          limit: limit ? +limit : undefined,
        },
      ),
    );
    return this.contentAccess.filterRecords(
      "exercise",
      result,
      req?.user,
    );
  }

  @Get(":id")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Get exercise by id" })
  async findOne(
    @Param("id") id: string,
    @Req() req: { user?: AuthUserPayload | null },
  ) {
    const exercise = await firstValueFrom(
      this.contentClient.send<AccessRecord | null>(
        CONTENT_PATTERNS.GET_EXERCISE,
        { id: +id },
      ),
    );
    if (exercise) {
      await this.contentAccess.assertRecordAccess("exercise", +id, req.user);
    }
    return exercise;
  }

  @Patch(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update exercise (admin)" })
  update(@Param("id") id: string, @Body() dto: UpdateExerciseDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.UPDATE_EXERCISE, {
        id: +id,
        dto,
      }),
    );
  }

  @Delete(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete exercise (admin)" })
  remove(@Param("id") id: string) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.DELETE_EXERCISE, { id: +id }),
    );
  }
}
