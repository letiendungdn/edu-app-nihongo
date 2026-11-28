import { Module } from "@nestjs/common";
import { PaymentClientService } from "../payment/payment-client.service";
import { RealtimeModule } from "../realtime/realtime.module";
import { EmailTemplateModule } from "../email-template/email-template.module";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";

@Module({
  imports: [RealtimeModule, EmailTemplateModule],
  controllers: [AdminController],
  providers: [AdminService, PaymentClientService],
})
export class AdminModule {}
