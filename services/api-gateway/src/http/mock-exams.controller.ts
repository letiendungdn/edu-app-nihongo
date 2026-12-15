import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
  Inject,
} from "@nestjs/common";
import { ClientProxy } from "@nestjs/microservices";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@prisma/client";
import { firstValueFrom } from "rxjs";
import {
  EXAM_PATTERNS,
  CreateMockExamTemplateDto,
  UpdateMockExamTemplateDto,
  CreateMockExamQuestionDto,
  UpdateMockExamQuestionDto,
  ReorderMockExamQuestionsDto,
} from "@app/contracts";
import {
  OptionalJwtAuthGuard,
  Public,
  Roles,
  RolesGuard,
  resolveMicroserviceError,
} from "@app/common";
import type { AuthUserPayload } from "@app/common";
import { SubmitMockExamDto } from "./dto/mock-exam.dto";
import { ContentAccessService } from "./content-access.service";

type MockExamAccessRecord = { id: number };

async function sendExam<T>(
  client: ClientProxy,
  pattern: string,
  data: unknown,
): Promise<T> {
  try {
    return await firstValueFrom(client.send<T>(pattern, data));
  } catch (err) {
    const rpc = resolveMicroserviceError(err);
    if (rpc) {
      throw new HttpException(rpc.message, rpc.status);
    }
    throw err;
  }
}

@ApiTags("mock-exams")
@Controller("api/mock-exams")
export class MockExamsController {
  constructor(
    @Inject("EXAM_SERVICE") private readonly examClient: ClientProxy,
    private readonly contentAccess: ContentAccessService,
  ) {}

  @Get()
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "List published mock exam templates" })
  async list(@Req() req: { user?: AuthUserPayload | null }) {
    const templates = await sendExam<MockExamAccessRecord[]>(
      this.examClient,
      EXAM_PATTERNS.LIST_TEMPLATES,
      {},
    );
    return this.contentAccess.filterRecords(
      "mockExam",
      templates,
      req.user,
    );
  }

  @Get("admin")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "List all mock exam templates (admin)" })
  listAdmin() {
    return sendExam(this.examClient, EXAM_PATTERNS.LIST_TEMPLATES_ADMIN, {});
  }

  @Get("admin/:id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get mock exam template detail (admin)" })
  getOne(@Param("id", ParseIntPipe) id: number) {
    return sendExam(this.examClient, EXAM_PATTERNS.GET_TEMPLATE, { id });
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create mock exam template (admin)" })
  create(@Body() dto: CreateMockExamTemplateDto) {
    return sendExam(this.examClient, EXAM_PATTERNS.CREATE_TEMPLATE, dto);
  }

  @Patch("admin/:id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update mock exam template (admin)" })
  update(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateMockExamTemplateDto,
  ) {
    return sendExam(this.examClient, EXAM_PATTERNS.UPDATE_TEMPLATE, {
      id,
      dto,
    });
  }

  @Delete("admin/:id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete mock exam template (admin)" })
  remove(@Param("id", ParseIntPipe) id: number) {
    return sendExam(this.examClient, EXAM_PATTERNS.DELETE_TEMPLATE, { id });
  }

  @Get("admin/:id/questions")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "List questions for a custom mock exam (admin)" })
  listQuestions(@Param("id", ParseIntPipe) id: number) {
    return sendExam(this.examClient, EXAM_PATTERNS.LIST_QUESTIONS, {
      templateId: id,
    });
  }

  @Post("admin/:id/questions")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Add question to mock exam (admin)" })
  createQuestion(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: CreateMockExamQuestionDto,
  ) {
    return sendExam(this.examClient, EXAM_PATTERNS.CREATE_QUESTION, {
      templateId: id,
      dto,
    });
  }

  @Patch("admin/:id/questions/:questionId")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update mock exam question (admin)" })
  updateQuestion(
    @Param("id", ParseIntPipe) id: number,
    @Param("questionId", ParseIntPipe) questionId: number,
    @Body() dto: UpdateMockExamQuestionDto,
  ) {
    return sendExam(this.examClient, EXAM_PATTERNS.UPDATE_QUESTION, {
      templateId: id,
      questionId,
      dto,
    });
  }

  @Delete("admin/:id/questions/:questionId")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete mock exam question (admin)" })
  removeQuestion(
    @Param("id", ParseIntPipe) id: number,
    @Param("questionId", ParseIntPipe) questionId: number,
  ) {
    return sendExam(this.examClient, EXAM_PATTERNS.DELETE_QUESTION, {
      templateId: id,
      questionId,
    });
  }

  @Put("admin/:id/questions/reorder")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Reorder mock exam questions (admin)" })
  reorderQuestions(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: ReorderMockExamQuestionsDto,
  ) {
    return sendExam(this.examClient, EXAM_PATTERNS.REORDER_QUESTIONS, {
      templateId: id,
      dto,
    });
  }

  @Get("history")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Last 20 exam results for current user" })
  history(@Req() req: { user: AuthUserPayload }) {
    return sendExam(this.examClient, EXAM_PATTERNS.GET_HISTORY, {
      userId: req.user.id,
    });
  }

  @Post(":key/start")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Start a mock exam by slug or id" })
  start(
    @Param("key") key: string,
    @Req() req: { user?: AuthUserPayload | null },
  ) {
    return this.contentAccess.assertMockExamAccess(key, req.user).then(() =>
      sendExam(this.examClient, EXAM_PATTERNS.START_EXAM, { key }),
    );
  }

  @Post(":examId/submit")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Submit mock exam answers" })
  submit(
    @Param("examId") examId: string,
    @Body() body: SubmitMockExamDto,
    @Req() req: { user?: AuthUserPayload | null },
  ) {
    return sendExam(this.examClient, EXAM_PATTERNS.SUBMIT_EXAM, {
      examId,
      answers: body.answers,
      userId: req.user?.id,
    });
  }
}
