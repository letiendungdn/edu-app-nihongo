import {
  BadRequestException,
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Query,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import { Public } from "@app/common";
import { PrismaService } from "@app/prisma";

@ApiTags("jmdict")
@Controller("api/jmdict")
export class JmdictController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: "Search the imported JMdict dictionary" })
  async search(
    @Query("q") rawQuery: string | undefined,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query("limit", new DefaultValuePipe(20), ParseIntPipe) limit = 20
  ) {
    const query = rawQuery?.trim().normalize("NFKC");
    if (!query || query.length > 100) {
      throw new BadRequestException(
        "q must contain between 1 and 100 characters"
      );
    }
    if (page < 1 || limit < 1 || limit > 50) {
      throw new BadRequestException(
        "page must be positive and limit must be between 1 and 50"
      );
    }

    const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
    const condition = Prisma.sql`(
      "writtenForms" @> ARRAY[${query}]::text[]
      OR "readingForms" @> ARRAY[${query}]::text[]
      OR "searchText" ILIKE ${pattern} ESCAPE chr(92)
    )`;
    const dataQuery = Prisma.sql`
      SELECT "entSeq", "writtenForms", "readingForms", "entryData"
      FROM "JmdictEntry"
      WHERE ${condition}
      ORDER BY CASE
        WHEN ${query} = ANY("writtenForms") OR ${query} = ANY("readingForms") THEN 0
        ELSE 1
      END, "entSeq" ASC
      LIMIT ${limit} OFFSET ${(page - 1) * limit}
    `;
    const countQuery = Prisma.sql`
      SELECT count(*) AS "total"
      FROM "JmdictEntry"
      WHERE ${condition}
    `;
    const [data, countRows] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{
          entSeq: number;
          writtenForms: string[];
          readingForms: string[];
          entryData: Prisma.JsonValue;
        }>
      >(dataQuery),
      this.prisma.$queryRaw<Array<{ total: bigint }>>(countQuery),
    ]);

    return { data, total: Number(countRows[0]?.total ?? 0n), page, limit };
  }
}
