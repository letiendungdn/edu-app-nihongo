import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@prisma/client";
import {
  CurrentUser,
  Roles,
  RolesGuard,
  type AuthUserPayload,
} from "@app/common";
import { PaymentClientService } from "../payment/payment-client.service";
import {
  DateRangeDto,
  GetSessionsDto,
  SetAvailabilityDto,
  StripeOnboardDto,
  UpsertCoachProfileDto,
} from "./dto/coach.dto";

@ApiTags("Coach")
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.TEACHER, Role.ADMIN)
@Controller("api/coach")
export class CoachController {
  constructor(private readonly payments: PaymentClientService) {}

  @Post("profile")
  @ApiOperation({ summary: "Tạo hoặc cập nhật coach profile" })
  upsertProfile(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: UpsertCoachProfileDto,
  ) {
    return this.payments.request("POST", "/api/coach/profile", {
      user,
      body: dto,
    });
  }

  @Post("availability")
  @ApiOperation({ summary: "Cập nhật lịch available của coach" })
  setAvailability(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: SetAvailabilityDto,
  ) {
    return this.payments.request("POST", "/api/coach/availability", {
      user,
      body: dto,
    });
  }

  @Get("sessions")
  @ApiOperation({ summary: "Danh sách sessions của coach" })
  getSessions(
    @CurrentUser() user: AuthUserPayload,
    @Query() query: GetSessionsDto,
  ) {
    return this.payments.request("GET", "/api/coach/sessions", {
      user,
      query: { status: query.status },
    });
  }

  @Get("earnings")
  @ApiOperation({ summary: "Thu nhập coach theo khoảng thời gian" })
  getEarnings(
    @CurrentUser() user: AuthUserPayload,
    @Query() query: DateRangeDto,
  ) {
    return this.payments.request("GET", "/api/coach/earnings", {
      user,
      query: {
        startDate: query.startDate,
        endDate: query.endDate,
      },
    });
  }

  @Post("stripe/onboard")
  @ApiOperation({ summary: "Bắt đầu Stripe Connect onboarding để nhận payout" })
  startStripeOnboarding(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: StripeOnboardDto,
  ) {
    return this.payments.request("POST", "/api/coach/stripe/onboard", {
      user,
      body: dto,
    });
  }
}
