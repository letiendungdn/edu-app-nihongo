import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
  Sse,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { Observable } from "rxjs";
import { CurrentUser, type AuthUserPayload } from "@app/common";
import { ChatClientService } from "../chat/chat-client.service";
import { ChatEventsService } from "../realtime/chat-events.service";
import {
  AddMembersDto,
  CreateGroupDto,
  DirectChatDto,
} from "./dto/community.dto";

@ApiTags("Community")
@ApiBearerAuth()
@Controller("api/community")
export class CommunityController {
  constructor(
    private readonly chat: ChatClientService,
    private readonly chatEvents: ChatEventsService,
  ) {}

  @Get("rooms")
  @ApiOperation({ summary: "Danh sách phòng chat của user" })
  listRooms(@CurrentUser() user: AuthUserPayload) {
    return this.chat.request("GET", "/api/community/rooms", { user });
  }

  @Get("rooms/:id")
  @ApiOperation({ summary: "Chi tiết phòng + lịch sử tin nhắn" })
  getRoom(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.chat.request("GET", `/api/community/rooms/${id}`, { user });
  }

  @Post("rooms/group")
  @ApiOperation({ summary: "Tạo nhóm chat mới" })
  async createGroup(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: CreateGroupDto,
  ) {
    return this.chat.request("POST", "/api/community/rooms/group", {
      user,
      body,
    });
  }

  @Post("rooms/direct")
  @ApiOperation({ summary: "Mở hoặc tạo chat 1:1 với học viên khác" })
  async directChat(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: DirectChatDto,
  ) {
    return this.chat.request("POST", "/api/community/rooms/direct", {
      user,
      body,
    });
  }

  @Post("rooms/:id/members")
  @ApiOperation({ summary: "Thêm thành viên vào nhóm" })
  addMembers(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
    @Body() body: AddMembersDto,
  ) {
    return this.chat.request("POST", `/api/community/rooms/${id}/members`, {
      user,
      body,
    });
  }

  @Get("users")
  @ApiOperation({ summary: "Tìm học viên để chat" })
  searchUsers(@CurrentUser() user: AuthUserPayload, @Query("q") q = "") {
    return this.chat.request("GET", "/api/community/users", {
      user,
      query: { q },
    });
  }

  @Get("online")
  @ApiOperation({ summary: "Học viên đang online (video call)" })
  async listOnline(@CurrentUser() user: AuthUserPayload) {
    return this.chat.request("GET", "/api/community/online", { user });
  }

  @Post("rooms/:id/messages")
  @ApiOperation({ summary: "Gửi tin nhắn trong phòng" })
  async sendMessage(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
    @Body() body: { content: string; fileUrl?: string; fileType?: string },
  ) {
    return this.chat.request("POST", `/api/community/rooms/${id}/messages`, {
      user,
      body,
    });
  }

  @Patch("rooms/:id/read")
  @ApiOperation({ summary: "Đánh dấu đã đọc phòng chat" })
  async markRead(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.chat.request("PATCH", `/api/community/rooms/${id}/read`, { user });
  }

  @Sse("rooms/:id/stream")
  @ApiOperation({ summary: "SSE stream — tin nhắn mới trong phòng" })
  async streamRoom(
    @CurrentUser() user: AuthUserPayload,
    @Param("id", ParseIntPipe) id: number,
    @Res() res: Response,
  ): Promise<Observable<MessageEvent>> {
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("X-Accel-Buffering", "no");
    await this.chat.request("GET", `/api/community/rooms/${id}`, { user });
    return this.chatEvents.observe("community", id);
  }
}
