import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Patch,
  Post,
} from "@nestjs/common";
import { Role } from "@prisma/client";
import { SupportChatService } from "../../../api-gateway/src/realtime/support-chat.service";

@Controller("api/support")
export class InternalSupportController {
  constructor(private readonly support: SupportChatService) {}

  private context(headers: Record<string, string | undefined>) {
    const id = Number(headers["x-user-id"]);
    const role = headers["x-user-role"];
    if (!Number.isInteger(id) || id <= 0 || !role) {
      throw new BadRequestException("Missing internal user context");
    }
    return { id, role: role as Role };
  }

  @Get()
  getThread(@Headers() headers: Record<string, string | undefined>) {
    return this.support.getUserThread(this.context(headers).id);
  }

  @Post("messages")
  async send(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: { content: string; fileUrl?: string; fileType?: string },
  ) {
    const user = this.context(headers);
    const thread = await this.support.getOrCreateThread(user.id);
    const { message } = await this.support.saveMessage(
      thread.id,
      user.id,
      dto.content.trim(),
      dto.fileUrl,
      dto.fileType,
    );
    return { threadId: thread.id, message };
  }

  @Patch("read")
  async read(@Headers() headers: Record<string, string | undefined>) {
    const user = this.context(headers);
    const thread = await this.support.getOrCreateThread(user.id);
    await this.support.markRead(thread.id, user.id, user.role);
    return { ok: true };
  }
}
