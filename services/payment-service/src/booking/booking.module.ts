import { Module } from "@nestjs/common";
import { StripeModule } from "../stripe/stripe.module";
import { RefundModule } from "../refund/refund.module";
import { BookingService } from "./booking.service";
import { CallTokenService } from "./call-token.service";
import { SessionChatService } from "./session-chat.service";
import { ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";

@Module({
  imports: [
    StripeModule,
    RefundModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret:
          config.get<string>("JWT_SECRET") ??
          process.env.JWT_SECRET ??
          "change-me",
      }),
    }),
  ],
  providers: [BookingService, SessionChatService, CallTokenService],
  exports: [BookingService, SessionChatService, CallTokenService],
})
export class BookingModule {}
