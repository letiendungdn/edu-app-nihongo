import { Module } from "@nestjs/common";
import { PrismaModule } from "@app/prisma";
import { StripeModule } from "../stripe/stripe.module";
import { InternalStoreController } from "../internal/store.controller";
import { DigitalStoreService } from "./digital-store.service";

@Module({
  imports: [PrismaModule, StripeModule],
  controllers: [InternalStoreController],
  providers: [DigitalStoreService],
  exports: [DigitalStoreService],
})
export class StoreModule {}
