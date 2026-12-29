import { of } from "rxjs";
import { LessonPaginationDto } from "@app/contracts";
import {
  VocabulariesController,
  parseIrregularReadingPairs,
} from "./vocabularies.controller";
import { ContentAccessService } from "./content-access.service";

describe("VocabulariesController", () => {
  it("applies access filtering to the katakana vocabulary list", async () => {
    const result = { data: [{ id: 1 }], total: 1, page: 1, limit: 1 };
    const contentClient = {
      send: jest.fn().mockReturnValue(of(result)),
    };
    const contentAccess = {
      filterRecords: jest.fn().mockResolvedValue(result),
    };
    const controller = new VocabulariesController(
      contentClient as never,
      {} as never,
      contentAccess as unknown as ContentAccessService
    );

    await controller.findAll(
      Object.assign(new LessonPaginationDto(), { script: "katakana" }),
      { user: null }
    );

    expect(contentAccess.filterRecords).toHaveBeenCalledWith(
      "vocabulary",
      result,
      null
    );
  });

  it("looks up curated irregular readings directly from the vocabulary table", async () => {
    const rows = [
      {
        id: 38400,
        kanji: "二十歳",
        kana: "はたち",
        romaji: "hatachi",
        meaning: "hai mươi tuổi",
        jlptLevel: "N5",
        lessonId: 16846,
      },
    ];
    const findMany = jest.fn().mockResolvedValue(rows);
    const controller = new VocabulariesController(
      { send: jest.fn() } as never,
      { vocabulary: { findMany } } as never,
      { filterRecords: jest.fn() } as unknown as ContentAccessService
    );

    await expect(
      controller.irregularReadings("二十歳|はたち,今日|きょう")
    ).resolves.toEqual(rows);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { kanji: "二十歳", kana: "はたち" },
          { kanji: "今日", kana: "きょう" },
        ],
      },
      select: {
        id: true,
        kanji: true,
        kana: true,
        romaji: true,
        meaning: true,
        jlptLevel: true,
        lessonId: true,
      },
    });
  });

  it("parses, dedupes and caps curated pairs", () => {
    expect(parseIrregularReadingPairs(undefined)).toEqual([]);
    expect(parseIrregularReadingPairs(" , x, 二十歳|はたち, 二十歳|はたち")).toEqual([
      { kanji: "二十歳", kana: "はたち" },
    ]);
    const many = Array.from({ length: 120 }, (_, i) => `語${i}|ご${i}`).join(",");
    expect(parseIrregularReadingPairs(many)).toHaveLength(100);
  });
});
