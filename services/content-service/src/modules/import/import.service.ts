import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "@app/prisma";

const UNIQUE_STRIP_RE = /[\s～〜~（）()]/g;
function vocabKey(kanji: string | null | undefined, kana: string) {
  const written = kanji?.trim() || kana || "";
  return `${written.replace(UNIQUE_STRIP_RE, "")}\u0000${(kana || "").replace(UNIQUE_STRIP_RE, "")}`;
}

@Injectable()
export class ImportService {
  private readonly logger = new Logger(ImportService.name);

  constructor(private prisma: PrismaService) {}

  async importVocabFromText(lessonNumber: number, text: string) {
    const lines = text
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l);

    let count = 0;
    let skipped = 0;

    await this.prisma.$transaction(async (tx) => {
      const lesson = await tx.lesson.upsert({
        where: { lessonNumber },
        update: {},
        create: { lessonNumber, title: `Bài ${lessonNumber}` },
      });
      const [existingVocab, existingPlacements] = await Promise.all([
        tx.vocabulary.findMany({
          select: { id: true, kanji: true, kana: true },
        }),
        tx.vocabularyPlacement.findMany({
          where: { lessonId: lesson.id },
          select: { vocabularyId: true, sortOrder: true },
        }),
      ]);
      const byKey = new Map(
        existingVocab.map((v) => [vocabKey(v.kanji, v.kana), v.id]),
      );
      const placed = new Set(existingPlacements.map((p) => p.vocabularyId));
      let nextOrder =
        existingPlacements.reduce((max, p) => Math.max(max, p.sortOrder), -1) +
        1;

      for (const line of lines) {
        const parts = line.split("\t").map((p) => p.trim());
        if (parts.length < 3) {
          this.logger.warn(`Skipping malformed line: ${line}`);
          skipped += 1;
          continue;
        }

        let kanji: string | null = null;
        let kana: string;
        let romaji: string;
        let meaning: string;

        if (parts.length >= 4) {
          kanji = parts[0] || null;
          kana = parts[1];
          romaji = parts[2];
          meaning = parts[3];
        } else {
          kana = parts[0];
          romaji = parts[1];
          meaning = parts[2];
        }

        if (!kana || !romaji || !meaning) {
          this.logger.warn(`Skipping incomplete line: ${line}`);
          skipped += 1;
          continue;
        }

        const key = vocabKey(kanji, kana);
        const existingId = byKey.get(key);
        if (existingId != null) {
          if (!placed.has(existingId)) {
            await tx.vocabularyPlacement.create({
              data: {
                lessonId: lesson.id,
                vocabularyId: existingId,
                sortOrder: nextOrder++,
              },
            });
            placed.add(existingId);
          }
        } else {
          const created = await tx.vocabulary.create({
            data: {
              kanji,
              kana,
              romaji,
              meaning,
              lessonId: lesson.id,
              sortOrder: nextOrder,
              placements: {
                create: { lessonId: lesson.id, sortOrder: nextOrder },
              },
            },
          });
          nextOrder += 1;
          if (created && typeof created.id === "number") {
            byKey.set(key, created.id);
            placed.add(created.id);
          }
        }
        count += 1;
      }
    });

    return { success: true, count, skipped, lessonNumber };
  }
}
