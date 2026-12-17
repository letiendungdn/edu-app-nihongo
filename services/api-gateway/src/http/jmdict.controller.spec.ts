import { BadRequestException } from "@nestjs/common";
import { JmdictController } from "./jmdict.controller";

describe("JmdictController", () => {
  it("searches written forms, readings, and glosses with pagination", async () => {
    const rows = [
      { entSeq: 1, writtenForms: ["烏賊"], readingForms: ["いか"] },
    ];
    const prisma = {
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce(rows)
        .mockResolvedValueOnce([{ total: 1n }]),
    };
    const controller = new JmdictController(prisma as never);

    await expect(controller.search(" いか ", 2, 10)).resolves.toEqual({
      data: rows,
      total: 1,
      page: 2,
      limit: 10,
    });
    const dataQuery = prisma.$queryRaw.mock.calls[0][0];
    expect(dataQuery.sql).toContain('"writtenForms" @> ARRAY[?]::text[]');
    expect(dataQuery.sql).toContain("ORDER BY CASE");
    expect(dataQuery.values).toContain("いか");
    expect(dataQuery.values.slice(-2)).toEqual([10, 10]);
  });

  it("rejects empty or excessive searches and invalid pagination", async () => {
    const controller = new JmdictController({} as never);

    await expect(controller.search("  ")).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(controller.search("x".repeat(101))).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(controller.search("ねこ", 0, 20)).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(controller.search("ねこ", 1, 51)).rejects.toBeInstanceOf(
      BadRequestException
    );
  });
});
