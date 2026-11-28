import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser, Public, type AuthUserPayload } from "@app/common";
import { PaymentClientService } from "../payment/payment-client.service";
import {
  BookSessionDto,
  CancelSessionDto,
  CreateReviewDto,
  SearchCoachesDto,
} from "./dto/marketplace.dto";

@ApiTags("Marketplace")
@Controller("api/marketplace")
export class MarketplaceController {
  constructor(private readonly payments: PaymentClientService) {}

  @Public()
  @Get("coaches")
  @ApiOperation({ summary: "Tìm kiếm coaches" })
  searchCoaches(@Query() query: SearchCoachesDto) {
    return this.payments.request("GET", "/api/marketplace/coaches", {
      query: {
        language: query.language,
        specialization: query.specialization,
        minRate: query.minRate,
        maxRate: query.maxRate,
        page: query.page,
        limit: query.limit,
      },
    });
  }

  @Public()
  @Get("coaches/:id")
  @ApiOperation({ summary: "Chi tiết coach" })
  getCoach(@Param("id", ParseIntPipe) id: number) {
    return this.payments.request("GET", `/api/marketplace/coaches/${id}`);
  }

  @Public()
  @Get("coaches/:id/availability")
  @ApiOperation({ summary: "Available slots của coach theo ngày (YYYY-MM-DD)" })
  getAvailability(
    @Param("id", ParseIntPipe) id: number,
    @Query("date") date: string,
  ) {
    return this.payments.request(
      "GET",
      `/api/marketplace/coaches/${id}/availability`,
      {
        query: { date },
      },
    );
  }

  @Post("sessions")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Đặt lịch coaching session" })
  bookSession(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: BookSessionDto,
  ) {
    return this.payments.request("POST", "/api/marketplace/sessions", {
      user,
      body: dto,
    });
  }

  @Post("sessions/:id/call-token")
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Vé vào phòng video call (chỉ học viên/coach của buổi, đúng khung giờ)",
  })
  callToken(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.payments.request(
      "POST",
      `/api/marketplace/sessions/${id}/call-token`,
      {
        user,
      },
    );
  }

  @Post("sessions/:id/cancel")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Hủy coaching session" })
  async cancelSession(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: CancelSessionDto,
  ) {
    return this.payments.request(
      "POST",
      `/api/marketplace/sessions/${id}/cancel`,
      {
        user,
        body: dto,
      },
    );
  }

  @Post("sessions/:id/review")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Đánh giá coaching session" })
  reviewSession(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: CreateReviewDto,
  ) {
    return this.payments.request(
      "POST",
      `/api/marketplace/sessions/${id}/review`,
      {
        user,
        body: dto,
      },
    );
  }

  @Get("sessions/:id/messages")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Lịch sử chat coaching session" })
  getSessionMessages(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.payments.request(
      "GET",
      `/api/marketplace/sessions/${id}/messages`,
      {
        user,
      },
    );
  }

  @Post("sessions/:id/messages")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Gửi tin nhắn trong coaching session" })
  sendSessionMessage(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
    @Body() body: { content: string; fileUrl?: string; fileType?: string },
  ) {
    return this.payments.request(
      "POST",
      `/api/marketplace/sessions/${id}/messages`,
      {
        user,
        body,
      },
    );
  }

  @Patch("sessions/:id/messages/read")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Đánh dấu đã đọc chat session" })
  async markSessionRead(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
  ) {
    await this.payments.request(
      "PATCH",
      `/api/marketplace/sessions/${id}/messages/read`,
      { user },
    );
    return { ok: true };
  }
}
