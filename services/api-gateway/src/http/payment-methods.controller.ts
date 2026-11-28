import { Controller, Delete, Get, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser, type AuthUserPayload } from "@app/common";
import { PaymentClientService } from "../payment/payment-client.service";

@ApiTags("Payment methods")
@ApiBearerAuth()
@Controller("api/payment-methods")
export class PaymentMethodsController {
  constructor(private readonly payments: PaymentClientService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách thẻ đã lưu" })
  listCards(@CurrentUser() user: AuthUserPayload) {
    return this.payments.request("GET", "/api/payment-methods", { user });
  }

  @Post("setup")
  @ApiOperation({ summary: "Tạo SetupIntent để thêm thẻ mới" })
  createSetup(@CurrentUser() user: AuthUserPayload) {
    return this.payments.request("POST", "/api/payment-methods/setup", { user });
  }

  @Post(":id/default")
  @ApiOperation({ summary: "Đặt thẻ làm mặc định" })
  setDefault(
    @CurrentUser() user: AuthUserPayload,
    @Param("id") paymentMethodId: string,
  ) {
    return this.payments.request(
      "POST",
      `/api/payment-methods/${paymentMethodId}/default`,
      { user },
    );
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xóa thẻ đã lưu" })
  async removeCard(
    @CurrentUser() user: AuthUserPayload,
    @Param("id") paymentMethodId: string,
  ) {
    await this.payments.request("DELETE", `/api/payment-methods/${paymentMethodId}`, {
      user,
    });
    return { message: "Đã xóa thẻ" };
  }
}
