import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { PrismaModule } from "@app/prisma";
import { PaymentModule } from "./payment.module";
import { HealthController } from "./health.controller";
import { InternalSubscriptionController } from "./internal/subscription.controller";
import { InternalPaymentMethodsController } from "./internal/payment-methods.controller";
import { InternalPaymentsController } from "./internal/payments.controller";
import { InternalMarketplaceController } from "./internal/marketplace.controller";
import { InternalCoachController } from "./internal/coach.controller";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    PrismaModule,
    PaymentModule,
  ],
  controllers: [
    HealthController,
    InternalSubscriptionController,
    InternalPaymentMethodsController,
    InternalPaymentsController,
    InternalMarketplaceController,
    InternalCoachController,
  ],
})
export class AppModule {}
