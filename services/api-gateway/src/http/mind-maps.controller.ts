import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  BadRequestException,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { MindMapKind, Role } from "@prisma/client";
import {
  OptionalJwtAuthGuard,
  Public,
  Roles,
  RolesGuard,
  type AuthUserPayload,
} from "@app/common";
import { MindMapsService } from "./mind-maps.service";
import { MindMapDataService } from "./mind-map-data.service";
import type { DataMindLevel } from "./mind-map-data.service";
import { ContentAccessService, type ContentCategory } from "./content-access.service";
import {
  CreateMindMapLevelDto,
  UpdateMindMapLevelDto,
  UpsertMindMapsDto,
} from "./dto/mind-map.dto";

@ApiTags("mind-maps")
@Controller("api/mind-maps")
export class MindMapsController {
  constructor(
    private readonly mindMaps: MindMapsService,
    private readonly mindMapData: MindMapDataService,
    private readonly contentAccess: ContentAccessService,
  ) {}

  @Get()
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: "List mind maps (optional ?kind=GRAMMAR|VOCAB|KANJI)",
  })
  async list(
    @Query("kind") kind?: string,
    @Req() req?: { user?: AuthUserPayload | null },
  ) {
    const maps = await this.mindMaps.list(kind);
    const accessible: typeof maps = [];
    for (const map of maps) {
      const category = this.categoryForKind(map.kind);
      if (
        await this.contentAccess.canAccessDescriptor(
          category,
          { jlptLevel: map.level },
          req?.user,
        )
      ) {
        accessible.push(map);
      }
    }
    return accessible;
  }

  @Post("bulk-upsert")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Upsert nhiều sơ đồ / seed mặc định (admin)" })
  bulkUpsert(@Body() dto: UpsertMindMapsDto) {
    return this.mindMaps.upsertMany(dto.levels, dto.replaceKind);
  }

  /** Đặt trước ":id" — nếu không, "data" bị ParseIntPipe của ":id" bắt nhầm. */
  @Get("data")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary:
      "Sơ đồ sinh từ toàn bộ dữ liệu (?kind=GRAMMAR|VOCAB|KANJI), mỗi cấp tối đa 8 nhánh",
  })
  async data(
    @Query("kind") kind?: string,
    @Req() req?: { user?: AuthUserPayload | null },
  ) {
    const upper = kind?.toUpperCase();
    if (!upper || !(Object.values(MindMapKind) as string[]).includes(upper)) {
      throw new BadRequestException("kind phải là GRAMMAR, VOCAB hoặc KANJI");
    }
    const category = this.categoryForKind(upper as MindMapKind);
    const levels = await this.mindMapData.build(upper as MindMapKind);
    return this.filterDataLevels(levels, category, req?.user);
  }

  @Get(":id")
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: "Get mind map by id" })
  async findOne(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: { user?: AuthUserPayload | null },
  ) {
    const map = await this.mindMaps.findOne(id);
    await this.contentAccess.assertAccess(
      { category: this.categoryForKind(map.kind), jlptLevel: map.level },
      req.user,
    );
    return map;
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create mind map level (admin)" })
  create(@Body() dto: CreateMindMapLevelDto) {
    return this.mindMaps.create(dto);
  }

  @Patch(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update mind map level (admin)" })
  update(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateMindMapLevelDto,
  ) {
    return this.mindMaps.update(id, dto);
  }

  @Delete(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete mind map level (admin)" })
  remove(@Param("id", ParseIntPipe) id: number) {
    return this.mindMaps.remove(id);
  }

  private categoryForKind(kind: MindMapKind): ContentCategory {
    if (kind === MindMapKind.VOCAB) return "vocabulary";
    if (kind === MindMapKind.KANJI) return "kanji";
    return "grammar";
  }

  private async filterDataLevels(
    levels: DataMindLevel[],
    category: ContentCategory,
    user: AuthUserPayload | null | undefined,
  ): Promise<DataMindLevel[]> {
    const visible: DataMindLevel[] = [];
    for (const level of levels) {
      const branches = [];
      let total = 0;
      for (const branch of level.branches) {
        const patterns = await this.contentAccess.filterDescriptors(
          category,
          branch.patterns,
          (item) => ({
            jlptLevel: level.level,
            lessonNumber: item.lessonNumber,
          }),
          user,
        );
        if (patterns.length) {
          total += patterns.length;
          branches.push({ ...branch, patterns });
        }
      }
      if (branches.length) visible.push({ ...level, total, branches });
    }
    return visible;
  }
}
