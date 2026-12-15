import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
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
  CreateReadingPassageDto,
  UpdateReadingPassageDto,
} from "@app/contracts";
import {
  OptionalJwtAuthGuard,
  Public,
  Roles,
  RolesGuard,
  type AuthUserPayload,
} from "@app/common";
import { ContentAccessService } from "./content-access.service";

type ReadingAccessRecord = { id: number; [key: string]: unknown };
type SubmitReadingResponse = {
  correct: number;
  total: number;
  percent: number;
  results: Array<{
    questionId: number;
    correct: boolean;
    correctAnswer: string;
    explanation: string | null;
  }>;
};

@ApiTags("reading")
@Controller("api/reading")
export class ReadingController {
  constructor(
    @Inject("CONTENT_SERVICE") private readonly contentClient: ClientProxy,
    private readonly contentAccess: ContentAccessService,
  ) {}

  @Get()
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "List reading passages" })
  async findAll(
    @Query("jlptLevel") jlptLevel?: string,
    @Req() req?: { user?: AuthUserPayload | null },
  ) {
    const passages = await firstValueFrom(
      this.contentClient.send<ReadingAccessRecord[]>(
        CONTENT_PATTERNS.GET_READING_PASSAGES,
        { jlptLevel },
      ),
    );
    return this.contentAccess.filterRecords(
      "reading",
      passages,
      req?.user,
    );
  }

  @Get(":id")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Get reading passage with questions" })
  async findOne(
    @Param("id") id: string,
    @Req() req: { user?: AuthUserPayload | null },
  ) {
    const passage = await firstValueFrom(
      this.contentClient.send<ReadingAccessRecord | null>(
        CONTENT_PATTERNS.GET_READING_PASSAGE,
        { id: +id },
      ),
    );
    if (passage) {
      await this.contentAccess.assertRecordAccess("reading", +id, req.user);
    }
    return passage;
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create reading passage (admin)" })
  create(@Body() dto: CreateReadingPassageDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.CREATE_READING_PASSAGE, dto),
    );
  }

  @Patch(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update reading passage (admin)" })
  update(@Param("id") id: string, @Body() dto: UpdateReadingPassageDto) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.UPDATE_READING_PASSAGE, {
        id: +id,
        dto,
      }),
    );
  }

  @Delete(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete reading passage (admin)" })
  remove(@Param("id") id: string) {
    return firstValueFrom(
      this.contentClient.send(CONTENT_PATTERNS.DELETE_READING_PASSAGE, {
        id: +id,
      }),
    );
  }

  @Post(":id/submit")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Submit reading answers" })
  async submit(
    @Param("id") id: string,
    @Body() body: { answers: Record<string, string> },
    @Req() req: { user?: AuthUserPayload | null },
  ) {
    await this.contentAccess.assertRecordAccess(
      "reading",
      +id,
      req.user,
    );
    return firstValueFrom(
      this.contentClient.send<SubmitReadingResponse>(
        CONTENT_PATTERNS.SUBMIT_READING,
        {
          passageId: +id,
          answers: body.answers,
          userId: req.user?.id ?? null,
        },
      ),
    );
  }
}
