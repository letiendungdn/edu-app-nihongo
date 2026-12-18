import { Body, Controller, Delete, Get, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser, Public, type AuthUserPayload } from "@app/common";
import { PaymentClientService } from "../payment/payment-client.service";
import { CreateSubscriptionDto } from "./dto/subscription.dto";
import { RequestRefundDto } from "./dto/refund.dto";

@ApiTags("Subscription")
@ApiBearerAuth()
@Controller("api/subscriptions")
export class SubscriptionController {
  constructor(private readonly payments: PaymentClientService) {}

  @Post()
  @ApiOperation({ summary: "Tạo hoặc upgrade subscription" })
  subscribe(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateSubscriptionDto,
  ) {
    return this.payments.request("POST", "/api/subscriptions", {
      user,
      body: dto,
    });
  }

  @Delete()
  @ApiOperation({ summary: "Cancel subscription (hiệu lực cuối kỳ)" })
  async cancel(@CurrentUser() user: AuthUserPayload) {
    await this.payments.request("DELETE", "/api/subscriptions", { user });
    return { message: "Subscription sẽ hủy vào cuối kỳ" };
  }

  @Post("activate-trial")
  @ApiOperation({ summary: "Kết thúc dùng thử và bắt đầu thanh toán subscription" })
  activateTrial(@CurrentUser() user: AuthUserPayload) {
    return this.payments.request("POST", "/api/subscriptions/activate-trial", {
      user,
    });
  }

  @Post("refund")
  @ApiOperation({
    summary: "Hoàn tiền subscription (trong 7 ngày) và hủy gói ngay",
  })
  requestRefund(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: RequestRefundDto,
  ) {
    return this.payments.request("POST", "/api/subscriptions/refund", {
      user,
      body: dto,
    });
  }

  @Get("status")
  @ApiOperation({ summary: "Trạng thái subscription hiện tại" })
  getStatus(@CurrentUser() user: AuthUserPayload) {
    return this.payments.request("GET", "/api/subscriptions/status", { user });
  }

  @Get("history/me")
  @ApiOperation({ summary: "Lịch sử thay đổi gói của user hiện tại" })
  getUserHistory(@CurrentUser() user: AuthUserPayload) {
    return this.payments.request("GET", "/api/subscriptions/history/me", {
      user,
    });
  }

  @Public()
  @Get("wallet-config")
  @ApiOperation({
    summary:
      "Publishable key + quốc gia merchant cho Apple Pay / Google Pay trên app",
  })
  getWalletConfig() {
    return this.payments.request("GET", "/api/subscriptions/wallet-config");
  }

  @Public()
  @Get("plans")
  @ApiOperation({ summary: "Danh sách plans và giá" })
  getPlans() {
    return this.payments.request("GET", "/api/subscriptions/plans");
  }
}
