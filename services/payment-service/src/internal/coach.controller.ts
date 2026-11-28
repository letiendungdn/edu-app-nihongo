import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
} from "@nestjs/common";
import { CoachService } from "../coach/coach.service";

@Controller("api/coach")
export class InternalCoachController {
  constructor(private readonly coach: CoachService) {}

  private userId(headers: Record<string, string | undefined>): number {
    const id = Number(headers["x-user-id"]);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException("Missing internal user context");
    }
    return id;
  }

  @Post("profile")
  upsertProfile(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: never,
  ) {
    return this.coach.upsertProfile(this.userId(headers), dto);
  }

  @Post("availability")
  availability(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: { slots: never[] },
  ) {
    return this.coach.setAvailability(this.userId(headers), dto.slots);
  }

  @Get("sessions")
  sessions(
    @Headers() headers: Record<string, string | undefined>,
    @Query("status") status: never,
  ) {
    return this.coach.getSessions(this.userId(headers), status);
  }

  @Get("earnings")
  earnings(
    @Headers() headers: Record<string, string | undefined>,
    @Query("startDate") startDate: string,
    @Query("endDate") endDate: string,
  ) {
    return this.coach.getEarnings(
      this.userId(headers),
      new Date(startDate),
      new Date(endDate),
    );
  }

  @Post("stripe/onboard")
  onboard(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: { refreshUrl: string; returnUrl: string },
  ) {
    return this.coach.startStripeOnboarding(
      this.userId(headers),
      dto.refreshUrl,
      dto.returnUrl,
    );
  }
}
