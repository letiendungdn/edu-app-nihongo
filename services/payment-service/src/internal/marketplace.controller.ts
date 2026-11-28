import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { MarketplaceService } from "../marketplace/marketplace.service";
import { BookingService } from "../booking/booking.service";
import { SessionChatService } from "../booking/session-chat.service";
import { CallTokenService } from "../booking/call-token.service";

@Controller("api/marketplace")
export class InternalMarketplaceController {
  constructor(
    private readonly marketplace: MarketplaceService,
    private readonly booking: BookingService,
    private readonly chat: SessionChatService,
    private readonly callTokens: CallTokenService,
  ) {}

  private userId(headers: Record<string, string | undefined>): number {
    const id = Number(headers["x-user-id"]);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException("Missing internal user context");
    }
    return id;
  }

  @Get("coaches")
  searchCoaches(@Query() query: Record<string, string>) {
    return this.marketplace.searchCoaches({
      language: query.language,
      specialization: query.specialization,
      minRate: query.minRate ? Number(query.minRate) : undefined,
      maxRate: query.maxRate ? Number(query.maxRate) : undefined,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Get("coaches/:id")
  getCoach(@Param("id", ParseIntPipe) id: number) {
    return this.marketplace.getCoach(id);
  }

  @Get("coaches/:id/availability")
  getAvailability(
    @Param("id", ParseIntPipe) id: number,
    @Query("date") date: string,
  ) {
    return this.marketplace.getAvailability(id, date);
  }

  @Post("sessions")
  book(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: { coachId: number; scheduledAt: string; topic?: string },
  ) {
    return this.booking.bookSession({
      learnerId: this.userId(headers),
      coachId: dto.coachId,
      scheduledAt: new Date(dto.scheduledAt),
      topic: dto.topic,
    });
  }

  @Post("sessions/:id/call-token")
  callToken(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.callTokens.issue(id, this.userId(headers));
  }

  @Post("sessions/:id/cancel")
  cancel(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: { reason?: string },
  ) {
    return this.booking.cancelSession(id, this.userId(headers), dto.reason);
  }

  @Post("sessions/:id/review")
  review(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: { rating: number; comment?: string },
  ) {
    return this.marketplace.createReview(
      id,
      this.userId(headers),
      dto.rating,
      dto.comment,
    );
  }

  @Get("sessions/:id/messages")
  getMessages(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.chat.getMessages(id, this.userId(headers));
  }

  @Post("sessions/:id/messages")
  sendMessage(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: { content: string; fileUrl?: string; fileType?: string },
  ) {
    return this.chat.sendMessage(
      id,
      this.userId(headers),
      dto.content.trim(),
      dto.fileUrl,
      dto.fileType,
    );
  }

  @Patch("sessions/:id/messages/read")
  async markRead(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
  ) {
    await this.chat.markRead(id, this.userId(headers));
    return { ok: true };
  }
}
