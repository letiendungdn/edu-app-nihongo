import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser, type AuthUserPayload } from "@app/common";
import { PaymentClientService } from "../payment/payment-client.service";
import { RequestRefundDto } from "./dto/refund.dto";

@ApiTags("Payments")
@ApiBearerAuth()
@Controller("api/payments")
export class PaymentsController {
  constructor(private readonly payments: PaymentClientService) {}

  @Get("me")
  @ApiOperation({ summary: "Lịch sử thanh toán của user hiện tại" })
  listMyPayments(@CurrentUser() user: AuthUserPayload) {
    return this.payments.request("GET", "/api/payments/me", { user });
  }

  @Post(":id/refund")
  @ApiOperation({ summary: "Yêu cầu hoàn tiền giao dịch" })
  requestRefund(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: RequestRefundDto,
  ) {
    return this.payments.request("POST", `/api/payments/${id}/refund`, {
      user,
      body: dto,
    });
  }
}
