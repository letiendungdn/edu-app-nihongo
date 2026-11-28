import {
  Body,
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  Post,
  Req,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "@app/common";
import { BrevoWebhookService } from "./brevo-webhook.service";
import type { BrevoWebhookEventDto } from "./dto/brevo-event.dto";
import type { RawBodyRequest } from "@nestjs/common";
import type { Request } from "express";
import { PaymentClientService } from "../payment/payment-client.service";

@ApiTags("webhooks")
@Controller("api/webhooks")
@Public()
export class WebhooksController {
  private readonly brevoSecret: string;

  constructor(
    config: ConfigService,
    private readonly brevoWebhook: BrevoWebhookService,
    private readonly payments: PaymentClientService,
  ) {
    this.brevoSecret = config.get<string>("BREVO_WEBHOOK_SECRET") ?? "";
  }

  @Post("brevo")
  @HttpCode(200)
  @ApiOperation({ summary: "Brevo transactional email event webhook" })
  async handleBrevoEvent(
    @Headers("x-brevo-signature") sig: string | undefined,
    @Body() event: BrevoWebhookEventDto,
  ) {
    if (this.brevoSecret && sig !== this.brevoSecret) {
      throw new ForbiddenException("Invalid webhook signature");
    }
    await this.brevoWebhook.handleEvent(event);
    return { ok: true };
  }

  @Post("stripe")
  @HttpCode(200)
  @ApiOperation({ summary: "Forward verified Stripe webhook to payment service" })
  async handleStripe(
    @Headers("stripe-signature") signature: string,
    @Headers() headers: Record<string, string | undefined>,
    @Req() req: RawBodyRequest<Request>,
  ) {
    if (!req.rawBody) {
      throw new ForbiddenException("Missing raw request body");
    }
    headers["stripe-signature"] = signature;
    return this.payments.webhook(
      "/api/webhooks/stripe",
      req.rawBody,
      headers,
    );
  }
}
