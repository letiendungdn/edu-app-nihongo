import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser, Public, type AuthUserPayload } from "@app/common";
import { PaymentClientService } from "../payment/payment-client.service";

@ApiTags("Digital store")
@Controller("api/store")
export class StoreController {
  constructor(private readonly payments: PaymentClientService) {}

  @Public()
  @Get("products")
  @ApiOperation({ summary: "Danh mục khóa học và sách số đang bán" })
  listProducts() {
    return this.payments.request("GET", "/api/store/products");
  }

  @Get("me/library")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Thư viện sản phẩm số đã mua" })
  listLibrary(@CurrentUser() user: AuthUserPayload) {
    return this.payments.request("GET", "/api/store/me/library", { user });
  }

  @Get("me/orders")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Lịch sử đơn hàng cửa hàng số" })
  listOrders(@CurrentUser() user: AuthUserPayload) {
    return this.payments.request("GET", "/api/store/me/orders", { user });
  }

  @Post("checkout")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Tạo thanh toán một lần cho giỏ hàng" })
  createCheckout(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: { productIds: number[] }
  ) {
    return this.payments.request("POST", "/api/store/checkout", {
      user,
      body,
    });
  }

  @Post("orders/:id/confirm")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Xác nhận đơn hàng sau khi Stripe thanh toán" })
  confirmCheckout(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) orderId: number
  ) {
    return this.payments.request(
      "POST",
      `/api/store/orders/${orderId}/confirm`,
      { user }
    );
  }
}
