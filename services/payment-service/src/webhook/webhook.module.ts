import { Module } from "@nestjs/common";
import { StripeModule } from "../stripe/stripe.module";
import { RefundModule } from "../refund/refund.module";
import { KafkaModule } from "../kafka/kafka.module";
import { RealtimeModule } from "../../../api-gateway/src/realtime/realtime.module";
import { WebhookController } from "./webhook.controller";
import { WebhookService } from "./webhook.service";
import { StoreModule } from "../store/store.module";

@Module({
  imports: [StripeModule, KafkaModule, RefundModule, RealtimeModule, StoreModule],
  controllers: [WebhookController],
  providers: [WebhookService],
  exports: [WebhookService],
})
export class WebhookModule {}
