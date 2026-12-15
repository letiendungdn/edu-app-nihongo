import { Controller, Get, Query, Inject, Req, UseGuards } from "@nestjs/common";
import { ClientProxy } from "@nestjs/microservices";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { firstValueFrom } from "rxjs";
import { CONTENT_PATTERNS } from "@app/contracts";
import {
  OptionalJwtAuthGuard,
  Public,
  type AuthUserPayload,
} from "@app/common";
import { ContentAccessService } from "./content-access.service";

type ListeningAccessResponse = {
  items: Array<{ lessonNumber: number }>;
  [key: string]: unknown;
};

@ApiTags("listening")
@Controller("api/listening")
export class ListeningController {
  constructor(
    @Inject("CONTENT_SERVICE") private readonly contentClient: ClientProxy,
    private readonly contentAccess: ContentAccessService,
  ) {}

  @Get("playlist")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Get listening playlist" })
  async getPlaylist(
    @Query("lessonFrom") lessonFrom = "1",
    @Query("lessonTo") lessonTo = "25",
    @Query("limit") limit = "120",
    @Query("jlptLevel") jlptLevel?: "N5" | "N4" | "N3" | "N2" | "N1",
    @Req() req?: { user?: AuthUserPayload | null },
  ) {
    const playlist = await firstValueFrom(
      this.contentClient.send<ListeningAccessResponse>(
        CONTENT_PATTERNS.GET_LISTENING_PLAYLIST,
        {
        lessonFrom: +lessonFrom,
        lessonTo: +lessonTo,
        limit: +limit,
        jlptLevel,
        },
      ),
    );
    const items = jlptLevel
      ? await this.contentAccess.filterDescriptors(
          "listening",
          playlist.items,
          (item) => ({
            lessonNumber: item.lessonNumber,
            jlptLevel,
          }),
          req?.user,
        )
      : await this.contentAccess.filterLessonContent(
          "listening",
          playlist.items,
          req?.user,
        );
    return { ...playlist, totalAvailable: items.length, items };
  }
}
