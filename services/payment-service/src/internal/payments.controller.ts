import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from "@nestjs/common";
import { PaymentStatus } from "@prisma/client";
import { RefundService } from "../refund/refund.service";

@Controller("api/payments")
export class InternalPaymentsController {
  constructor(private readonly refunds: RefundService) {}

  private context(headers: Record<string, string | undefined>) {
    const id = Number(headers["x-user-id"]);
    const role = headers["x-user-role"];
    if (!Number.isInteger(id) || id <= 0 || !role) {
      throw new BadRequestException("Missing internal user context");
    }
    return { id, role };
  }

  @Get("me")
  list(@Headers() headers: Record<string, string | undefined>) {
    return this.refunds.listUserPayments(this.context(headers).id);
  }

  @Post(":id/refund")
  refund(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: { reason?: string; amountCents?: number },
  ) {
    const context = this.context(headers);
    return this.refunds.refundPayment(id, {
      requestedByUserId: context.id,
      role: context.role as never,
      reason: dto.reason,
      amountCents: dto.amountCents,
    });
  }

  @Get("admin")
  listForAdmin(
    @Query("userId") userId?: string,
    @Query("status") status?: PaymentStatus,
    @Query("dateFrom") dateFrom?: string,
    @Query("dateTo") dateTo?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    return this.refunds.listPaymentsForAdmin({
      userId: userId ? Number(userId) : undefined,
      status,
      dateFrom,
      dateTo,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get("admin/users/:userId")
  listUserForAdmin(@Param("userId", ParseIntPipe) userId: number) {
    return this.refunds.listUserPayments(userId);
  }

  @Post("admin/:id/refund")
  refundForAdmin(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: { reason?: string; amountCents?: number },
  ) {
    const context = this.context(headers);
    return this.refunds.refundPayment(id, {
      requestedByUserId: context.id,
      role: "ADMIN" as never,
      reason: dto.reason,
      amountCents: dto.amountCents,
    });
  }
}
