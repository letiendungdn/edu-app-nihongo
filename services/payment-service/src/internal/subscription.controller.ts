import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Post,
} from "@nestjs/common";
import { SubscriptionService } from "../subscription/subscription.service";

@Controller("api/subscriptions")
export class InternalSubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  private userId(headers: Record<string, string | undefined>): number {
    const value = Number(headers["x-user-id"]);
    if (!Number.isInteger(value) || value <= 0) {
      throw new BadRequestException("Missing internal user context");
    }
    return value;
  }

  @Post()
  subscribe(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: { plan: never; paymentMethodId?: string },
  ) {
    return this.subscriptionService.createOrUpgrade(
      this.userId(headers),
      dto.plan,
      dto.paymentMethodId,
    );
  }

  @Delete()
  cancel(@Headers() headers: Record<string, string | undefined>) {
    return this.subscriptionService.cancel(this.userId(headers));
  }

  @Post("refund")
  refund(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: { reason?: string },
  ) {
    return this.subscriptionService.requestRefund(
      this.userId(headers),
      dto.reason,
    );
  }

  @Get("status")
  status(@Headers() headers: Record<string, string | undefined>) {
    return this.subscriptionService.getStatus(this.userId(headers));
  }

  @Get("wallet-config")
  walletConfig() {
    return this.subscriptionService.walletConfig();
  }

  @Get("plans")
  plans() {
    return this.subscriptionService.getPlans();
  }
}
