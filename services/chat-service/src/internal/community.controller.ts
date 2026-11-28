import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { GroupChatService } from "../../../api-gateway/src/realtime/group-chat.service";
import { VideoPresenceService } from "../../../api-gateway/src/realtime/video-presence.service";

@Controller("api/community")
export class InternalCommunityController {
  constructor(
    private readonly groups: GroupChatService,
    private readonly presence: VideoPresenceService,
  ) {}

  private userId(headers: Record<string, string | undefined>): number {
    const id = Number(headers["x-user-id"]);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException("Missing internal user context");
    }
    return id;
  }

  @Get("rooms")
  rooms(@Headers() headers: Record<string, string | undefined>) {
    return this.groups.listRoomsForUser(this.userId(headers));
  }

  @Get("rooms/:id")
  room(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.groups.getRoomDetail(id, this.userId(headers));
  }

  @Post("rooms/group")
  async createGroup(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: { name: string; memberIds?: number[] },
  ) {
    const userId = this.userId(headers);
    const room = await this.groups.createGroup(
      userId,
      dto.name,
      dto.memberIds ?? [],
    );
    return this.groups.getRoomDetail(room.id, userId);
  }

  @Post("rooms/direct")
  async direct(
    @Headers() headers: Record<string, string | undefined>,
    @Body() dto: { userId: number },
  ) {
    const userId = this.userId(headers);
    const room = await this.groups.findOrCreateDirect(userId, dto.userId);
    return this.groups.getRoomDetail(room.id, userId);
  }

  @Post("rooms/:id/members")
  addMembers(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: { memberIds: number[] },
  ) {
    return this.groups.addMembers(id, this.userId(headers), dto.memberIds);
  }

  @Get("users")
  searchUsers(
    @Headers() headers: Record<string, string | undefined>,
    @Query("q") q = "",
  ) {
    return this.groups.searchUsers(q, this.userId(headers));
  }

  @Get("online")
  async online(@Headers() headers: Record<string, string | undefined>) {
    const onlineIds = await this.presence.listOnlineUserIds();
    return this.groups.getOnlineUsers(this.userId(headers), onlineIds);
  }

  @Post("rooms/:id/messages")
  async sendMessage(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: { content: string; fileUrl?: string; fileType?: string },
  ) {
    const message = await this.groups.saveMessage(
      id,
      this.userId(headers),
      dto.content.trim(),
      dto.fileUrl,
      dto.fileType,
    );
    return { message };
  }

  @Patch("rooms/:id/read")
  async read(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
  ) {
    await this.groups.markRead(id, this.userId(headers));
    return { ok: true };
  }
}
