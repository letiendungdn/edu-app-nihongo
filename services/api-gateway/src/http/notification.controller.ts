import { Body, Controller, Get, Patch } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser, type AuthUserPayload } from "@app/common";
import { ChatClientService } from "../chat/chat-client.service";

class MarkNotificationsReadDto {
  ids!: number[];
}

@ApiTags("Notifications")
@ApiBearerAuth()
@Controller("api/notifications")
export class NotificationController {
  constructor(private readonly chat: ChatClientService) {}

  @Get()
  @ApiOperation({ summary: "Lấy notifications chưa đọc" })
  getUnread(@CurrentUser() user: AuthUserPayload) {
    return this.chat.request("GET", "/api/notifications", { user });
  }

  @Patch("read")
  @ApiOperation({ summary: "Đánh dấu đã đọc" })
  markRead(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: MarkNotificationsReadDto,
  ) {
    return this.chat.request("PATCH", "/api/notifications/read", {
      user,
      body: dto,
    });
  }
}
