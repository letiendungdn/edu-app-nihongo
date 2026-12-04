import type { PrismaService } from "@app/prisma";
import { KanaRomajiService } from "./kana-romaji.service";

describe("KanaRomajiService", () => {
  it("uses dictionary furigana for a selected kanji prefix", async () => {
    const vocabulary = {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([
        {
          id: 1,
          kanji: "面白い",
          furigana: '[["面白","おもしろ"],["い",""]]',
          meaning: "thú vị",
        },
      ]),
    };
    const findKanjiEntries = jest.fn().mockResolvedValue([]);
    const prisma = {
      kanaRomaji: {
        findMany: jest.fn().mockResolvedValue([
          { kana: "お", romaji: "o" },
          { kana: "も", romaji: "mo" },
          { kana: "し", romaji: "shi" },
          { kana: "ろ", romaji: "ro" },
        ]),
      },
      vocabulary,
      kanjiEntry: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: findKanjiEntries,
      },
      kanjiVocab: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;
    const service = new KanaRomajiService(prisma);
    await service.reload();

    const result = await service.resolveReading("面白");

    expect(result).toMatchObject({ kana: "おもしろ", romaji: "omoshiro" });
    expect(vocabulary.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { kanji: { startsWith: "面白" } } })
    );
    expect(findKanjiEntries).not.toHaveBeenCalled();
  });
});
