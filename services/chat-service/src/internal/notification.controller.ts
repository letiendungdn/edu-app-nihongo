import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Patch,
} from "@nestjs/common";
import { NotificationService } from "../../../api-gateway/src/realtime/notification.service";

@Controller("api/notifications")
export class InternalNotificationController {
  constructor(private readonly notifications: NotificationService) {}

  private userId(headers: Record<string, string | undefined>): number {
    const id = Number(headers["x-user-id"]);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException("Missing internal user context");
    }
    return id;
  }

  @Get()
  getUnread(@Headers() headers: Record<string, string | undefined>) {
    return this.notifications.getUnread(this.userId(headers));
  }

  @Patch("read")
  markRead(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: { ids: number[] },
  ) {
    return this.notifications.markRead(this.userId(headers), dto.ids);
  }
}
