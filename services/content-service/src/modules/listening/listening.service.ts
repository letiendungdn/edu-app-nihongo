import { Injectable } from "@nestjs/common";
import { shuffle, speechTextFromJapanese } from "@app/common";
import { PrismaService } from "@app/prisma";
import { LEVEL_POOL_LESSON } from "@app/prisma/level-pool";

export interface ListeningPlaylistItem {
  id: string;
  type: "vocab" | "sentence";
  speakText: string;
  display: string;
  meaning: string;
  lessonNumber: number;
}

@Injectable()
export class ListeningService {
  constructor(private prisma: PrismaService) {}

  async getPlaylist(
    lessonFrom: number,
    lessonTo: number,
    limit = 120,
    jlptLevel?: "N5" | "N4" | "N3" | "N2" | "N1",
  ) {
    // Lesson.lessonNumber không còn là dải độc quyền theo cấp (nội dung JLPT
    // "boost/expand" nằm ở nhiều dải số khác nhau, có thể chồng lấn giữa các
    // cấp) — khi biết jlptLevel, lọc theo field đó đáng tin cậy hơn range.
    const lessons = await this.prisma.lesson.findMany({
      where: jlptLevel
        ? { jlptLevel, ...LEVEL_POOL_LESSON }
        : { lessonNumber: { gte: lessonFrom, lte: lessonTo } },
      select: { id: true, lessonNumber: true },
      orderBy: { lessonNumber: "asc" },
    });

    const lessonIds = lessons.map((l) => l.id);
    const lessonById = new Map(lessons.map((l) => [l.id, l.lessonNumber]));

    if (!lessonIds.length) {
      return { goalMinutes: 15, lessonFrom, lessonTo, items: [] };
    }

    const [vocabularyPlacements, grammars] = await Promise.all([
      this.prisma.vocabularyPlacement.findMany({
        where: { lessonId: { in: lessonIds } },
        include: { vocabulary: true },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      }),
      this.prisma.grammar.findMany({
        where: { lessonId: { in: lessonIds } },
        include: { examples: true },
      }),
    ]);

    const items: ListeningPlaylistItem[] = [];

    for (const placement of vocabularyPlacements) {
      const vocab = placement.vocabulary;
      if (!vocab.kana?.trim()) continue;
      const lessonNumber = lessonById.get(placement.lessonId) ?? 0;
      items.push({
        id: `v-${vocab.id}-${lessonNumber}`,
        type: "vocab",
        speakText: vocab.kana,
        display: vocab.kanji || vocab.kana,
        meaning: vocab.meaning,
        lessonNumber,
      });
    }

    for (const grammar of grammars) {
      const lessonNumber = lessonById.get(grammar.lessonId) ?? 0;
      for (const example of grammar.examples) {
        if (!example.jp?.trim()) continue;
        const meaning =
          example.vi?.trim() || example.en?.trim() || grammar.meaning;
        items.push({
          id: `s-${example.id}`,
          type: "sentence",
          speakText: speechTextFromJapanese(example.jp),
          display: example.jp.trim(),
          meaning,
          lessonNumber,
        });
      }
    }

    return {
      goalMinutes: 15,
      lessonFrom,
      lessonTo,
      totalAvailable: items.length,
      items: shuffle(items).slice(0, Math.min(limit, items.length)),
    };
  }
}
