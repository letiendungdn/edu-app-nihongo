import { Module } from "@nestjs/common";
import { PrismaModule } from "@app/prisma";
import { BrevoWebhookService } from "./brevo-webhook.service";
import { WebhooksController } from "./webhooks.controller";
import { PaymentClientService } from "../payment/payment-client.service";

@Module({
  imports: [PrismaModule],
  controllers: [WebhooksController],
  providers: [BrevoWebhookService, PaymentClientService],
})
export class WebhooksModule {}
