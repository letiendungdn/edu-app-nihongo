import {
  Body,
  Controller,
  Get,
  Headers,
  Patch,
  Post,
  Res,
  Sse,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { Observable } from "rxjs";
import { CurrentUser, type AuthUserPayload } from "@app/common";
import { ChatClientService } from "../chat/chat-client.service";
import { ChatEventsService } from "../realtime/chat-events.service";

class SendMessageDto {
  content!: string;
  fileUrl?: string;
  fileType?: string;
}

@ApiTags("Support")
@ApiBearerAuth()
@Controller("api/support")
export class SupportController {
  constructor(
    private readonly chat: ChatClientService,
    private readonly chatEvents: ChatEventsService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Hội thoại hỗ trợ của user hiện tại" })
  getMyThread(@CurrentUser() user: AuthUserPayload) {
    return this.chat.request("GET", "/api/support", { user });
  }

  @Post("messages")
  @ApiOperation({ summary: "Gửi tin nhắn hỗ trợ" })
  async sendMessage(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: SendMessageDto,
  ) {
    return this.chat.request("POST", "/api/support/messages", {
      user,
      body,
    });
  }

  @Patch("read")
  @ApiOperation({ summary: "Đánh dấu đã đọc hội thoại hỗ trợ" })
  async markRead(@CurrentUser() user: AuthUserPayload) {
    return this.chat.request("PATCH", "/api/support/read", { user });
  }

  @Sse("stream")
  @ApiOperation({ summary: "SSE stream — tin nhắn mới trong hội thoại hỗ trợ" })
  async stream(
    @CurrentUser() user: AuthUserPayload,
    @Res() res: Response,
  ): Promise<Observable<MessageEvent>> {
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("X-Accel-Buffering", "no");
    const result = await this.chat.request("GET", "/api/support", { user });
    const threadId =
      typeof result === "object" &&
      result !== null &&
      "thread" in result &&
      typeof result.thread === "object" &&
      result.thread !== null &&
      "id" in result.thread
        ? Number(result.thread.id)
        : 0;
    if (!threadId) throw new Error("Cannot resolve support thread");
    return this.chatEvents.observe("support", threadId);
  }
}
