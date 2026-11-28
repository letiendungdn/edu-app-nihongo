import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
} from "@nestjs/common";
import { PaymentMethodService } from "../payment-method/payment-method.service";

@Controller("api/payment-methods")
export class InternalPaymentMethodsController {
  constructor(private readonly paymentMethods: PaymentMethodService) {}

  private userId(headers: Record<string, string | undefined>): number {
    const id = Number(headers["x-user-id"]);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException("Missing internal user context");
    }
    return id;
  }

  @Get()
  list(@Headers() headers: Record<string, string | undefined>) {
    return this.paymentMethods.listCards(this.userId(headers));
  }

  @Post("setup")
  setup(@Headers() headers: Record<string, string | undefined>) {
    return this.paymentMethods.createSetupIntent(this.userId(headers));
  }

  @Post(":id/default")
  setDefault(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id") id: string,
  ) {
    return this.paymentMethods.setDefaultCard(this.userId(headers), id);
  }

  @Delete(":id")
  async remove(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id") id: string,
  ) {
    await this.paymentMethods.detachCard(this.userId(headers), id);
    return { message: "Đã xóa thẻ" };
  }
}
