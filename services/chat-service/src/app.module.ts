import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { PrismaModule } from "@app/prisma";
import { RealtimeModule } from "../../api-gateway/src/realtime/realtime.module";
import { InternalSupportController } from "./internal/support.controller";
import { InternalCommunityController } from "./internal/community.controller";
import { InternalNotificationController } from "./internal/notification.controller";
import { HealthController } from "./health.controller";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RealtimeModule,
  ],
  controllers: [
    HealthController,
    InternalSupportController,
    InternalCommunityController,
    InternalNotificationController,
  ],
})
export class AppModule {}
