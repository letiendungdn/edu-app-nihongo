import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { CACHE_MANAGER } from "@nestjs/cache-manager";
import type { Cache } from "cache-manager";
import { PrismaService } from "@app/prisma";
import {
  CacheKeys,
  CacheTTL,
  RomajiTrie,
  looksLikeRomaji,
  normalizeRomaji,
  romajiKeys,
  toFurigana,
} from "@app/common";
import { JlptLevel, Prisma } from "@prisma/client";
import { CreateVocabularyDto, UpdateVocabularyDto } from "@app/contracts";
import { LEVEL_POOL_LESSON } from "@app/prisma/level-pool";
import { bookCode, withAlsoIn } from "../shared/book-overlap";

/** Câu ví dụ nằm ở bảng VocabularyExample; đọc kèm theo thứ tự hiển thị. */
const EXAMPLES_INCLUDE = {
  examples: {
    orderBy: { sortOrder: "asc" as const },
    select: { ja: true, kana: true, vi: true, en: true },
  },
};

type VocabExampleRow = {
  ja: string;
  kana: string | null;
  vi: string | null;
  en?: string | null;
};

/**
 * Giữ exampleJa/Kana/Vi (câu đầu tiên) trong response để client cũ vẫn chạy;
 * `examples` là toàn bộ câu của từ.
 */
export function withExampleFields<T extends { examples?: VocabExampleRow[] }>(
  vocab: T,
) {
  const examples = vocab.examples ?? [];
  const [first] = examples;
  return {
    ...vocab,
    examples,
    exampleJa: first?.ja ?? null,
    exampleKana: first?.kana ?? null,
    exampleVi: first?.vi ?? null,
    exampleEn: first?.en ?? null,
  };
}

type ExampleDto = {
  exampleJa?: string | null;
  exampleKana?: string | null;
  exampleVi?: string | null;
};

/** Ghi câu ví dụ đầu tiên (sortOrder 0) theo các trường example* của DTO. */
function firstExampleWrite(vocabularyId: number, dto: ExampleDto) {
  const kana = dto.exampleKana?.trim() || null;
  const vi = dto.exampleVi?.trim() || null;
  if (dto.exampleJa !== undefined) {
    const ja = dto.exampleJa?.trim();
    if (!ja) return { deleteMany: { sortOrder: 0 } };
    const fields = {
      ja,
      ...(dto.exampleKana !== undefined ? { kana } : {}),
      ...(dto.exampleVi !== undefined ? { vi } : {}),
    };
    return {
      upsert: {
        where: { vocabularyId_sortOrder: { vocabularyId, sortOrder: 0 } },
        create: { ...fields, sortOrder: 0 },
        update: fields,
      },
    };
  }
  if (dto.exampleKana === undefined && dto.exampleVi === undefined)
    return undefined;
  return {
    updateMany: {
      where: { sortOrder: 0 },
      data: {
        ...(dto.exampleKana !== undefined ? { kana } : {}),
        ...(dto.exampleVi !== undefined ? { vi } : {}),
      },
    },
  };
}

function splitExampleDto<T extends ExampleDto>(dto: T) {
  const { exampleJa, exampleKana, exampleVi, ...rest } = dto;
  return { examples: { exampleJa, exampleKana, exampleVi }, rest };
}

/** Số ứng viên tối đa lấy về để xếp hạng khi tra từ. */
const SEARCH_POOL = 500;

/**
 * Chỉ mục romaji → id trong bộ nhớ được dựng lại sau khoảng này. Mỗi pod content-service giữ bản riêng:
 * sửa từ ở pod này thì pod này xóa chỉ mục ngay, pod khác cập nhật chậm nhất sau TTL.
 */
export const ROMAJI_INDEX_TTL_MS = 10 * 60 * 1000;

/** Dạng viết (kanji nếu có, không thì kana) là katakana, không kèm hiragana hay Hán tự. */
export function isKatakanaWritten(
  kanji: string | null | undefined,
  kana: string,
): boolean {
  const written = (kanji?.trim() || kana || "").trim();
  return /[ァ-ヶ]/.test(written) && !/[ぁ-ん一-龯]/.test(written);
}

function katakanaWrittenKey(row: {
  kanji: string | null;
  kana: string;
}): string {
  return (row.kanji?.trim() || row.kana || "").trim().normalize("NFKC");
}

/** Cùng quy tắc với view "VocabularyUnique": bỏ khoảng trắng và ký hiệu trang trí. */
const UNIQUE_STRIP_RE = /[\s～〜~（）()]/g;

export function uniqueVocabParts(row: {
  kanji: string | null;
  kana: string;
}): { word: string; reading: string } {
  const written = row.kanji?.trim() || row.kana || "";
  return {
    word: written.replace(UNIQUE_STRIP_RE, ""),
    reading: (row.kana || "").replace(UNIQUE_STRIP_RE, ""),
  };
}

export function uniqueVocabKey(row: {
  kanji: string | null;
  kana: string;
}): string {
  const { word, reading } = uniqueVocabParts(row);
  return `${word}\u0000${reading}`;
}

function withPlacementFields<
  T extends { examples?: VocabExampleRow[] },
>(vocab: T, placement: { lessonId: number; sortOrder: number }) {
  return {
    ...withExampleFields(vocab),
    lessonId: placement.lessonId,
    sortOrder: placement.sortOrder,
  };
}

type UniqueVocabRow = {
  id: number;
  kanji: string | null;
  kana: string;
  romaji: string;
  meaning: string;
  meaningEn: string | null;
  meaningEnSource: string | null;
  jlptLevel: string | null;
  sortOrder: number;
  lesson: {
    lessonNumber: number;
    title: string | null;
    textbook: string | null;
  };
};

const UNIQUE_BOOK_ORDER = [
  "MINNA",
  "KLL",
  "JLPT",
  "SOUMATOME",
  "SHINKANZEN",
  "TRY",
];

function uniqueBookRank(book: string): number {
  const index = UNIQUE_BOOK_ORDER.indexOf(book);
  return index === -1 ? 99 : index;
}

const JLPT_ORDER = ["N5", "N4", "N3", "N2", "N1"];

function easiestJlpt(levels: Array<string | null>): string | null {
  let best: string | null = null;
  let bestRank = 99;
  for (const level of levels) {
    if (!level) continue;
    const rank = JLPT_ORDER.indexOf(level);
    if (rank !== -1 && rank < bestRank) {
      best = level;
      bestRank = rank;
    }
  }
  return best;
}

/**
 * Gộp các dòng từ vựng trùng nhau giữa sách/bài (cùng chữ viết + cách đọc) thành một từ duy nhất.
 * Giữ dòng đầu theo thứ tự sách/bài làm đại diện, kèm tất cả vị trí (sách + bài) đang có từ đó.
 */
export function groupUniqueVocabulary(rows: UniqueVocabRow[]) {
  const groups = new Map<string, UniqueVocabRow[]>();
  for (const row of rows) {
    const key = uniqueVocabKey(row);
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }

  const entries = [...groups.values()].map((group) => {
    const sorted = [...group].sort((a, b) => {
      const bookDiff =
        uniqueBookRank(bookCode(a.lesson.textbook)) -
        uniqueBookRank(bookCode(b.lesson.textbook));
      if (bookDiff !== 0) return bookDiff;
      const lessonDiff = a.lesson.lessonNumber - b.lesson.lessonNumber;
      if (lessonDiff !== 0) return lessonDiff;
      return a.sortOrder - b.sortOrder || a.id - b.id;
    });
    const canonical = sorted[0];
    const enRow =
      sorted.find((row) => row.meaningEn?.trim()) ?? canonical;
    const placements: Array<{
      book: string;
      lessonNumber: number;
      title: string | null;
    }> = [];
    const seenPlacements = new Set<string>();
    for (const row of sorted) {
      const book = bookCode(row.lesson.textbook);
      const placementKey = `${book}:${row.lesson.lessonNumber}`;
      if (seenPlacements.has(placementKey)) continue;
      seenPlacements.add(placementKey);
      placements.push({
        book,
        lessonNumber: row.lesson.lessonNumber,
        title: row.lesson.title,
      });
    }
    return {
      bookRank: uniqueBookRank(bookCode(canonical.lesson.textbook)),
      lessonNumber: canonical.lesson.lessonNumber,
      sortOrder: canonical.sortOrder,
      id: canonical.id,
      value: {
        id: canonical.id,
        kanji: canonical.kanji,
        kana: canonical.kana,
        romaji: canonical.romaji,
        meaning: canonical.meaning,
        meaningEn: canonical.meaningEn?.trim()
          ? canonical.meaningEn
          : enRow.meaningEn,
        meaningEnSource: canonical.meaningEn?.trim()
          ? canonical.meaningEnSource
          : enRow.meaningEnSource,
        jlptLevel: easiestJlpt(sorted.map((row) => row.jlptLevel)),
        lesson: canonical.lesson,
        placements,
      },
    };
  });

  entries.sort(
    (a, b) =>
      a.bookRank - b.bookRank ||
      a.lessonNumber - b.lessonNumber ||
      a.sortOrder - b.sortOrder ||
      a.id - b.id,
  );
  return entries.map((entry) => entry.value);
}

/**
 * Mỗi từ katakana có thể xuất hiện ở nhiều sách/bài (MINNA, SOUMATOME, TRY…).
 * Trang tra cứu chỉ cần một dòng cho mỗi cách viết: giữ bản gặp đầu tiên theo thứ tự bài.
 */
export function dedupeKatakanaRows<
  T extends { kanji: string | null; kana: string },
>(rows: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const row of rows) {
    const key = katakanaWrittenKey(row);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(row);
  }
  return result;
}

type SearchableVocab = {
  id: number;
  kanji: string | null;
  kana: string;
  romaji: string;
  meaning: string;
};

/**
 * Xếp kết quả tra từ: khớp đúng cả từ → bắt đầu bằng từ khóa → chứa từ khóa;
 * cùng mức thì từ ngắn hơn (từ đơn trước cụm/câu) rồi theo id.
 */
export function rankVocabSearch<T extends SearchableVocab>(
  items: T[],
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  // Gõ romaji không dấu ("kando") vẫn khớp từ lưu có dấu trường âm ("kandō shimasu")
  const nq = looksLikeRomaji(q) ? normalizeRomaji(q) : "";
  const tier = (v: T) => {
    const words = [v.kanji, v.kana, v.romaji]
      .filter(Boolean)
      .map((w) => w!.toLowerCase());
    const romaji = nq ? romajiKeys(v.romaji) : [];
    const meanings = v.meaning
      .toLowerCase()
      .split(/[,;、，/]/)
      .map((m) => m.trim());
    if (words.includes(q) || meanings.includes(q) || romaji.includes(nq))
      return 0;
    if (
      words.some((w) => w.startsWith(q)) ||
      meanings.some((m) => m.startsWith(q)) ||
      romaji.some((k) => k.startsWith(nq))
    )
      return 1;
    return 2;
  };
  const len = (v: T) => (v.kanji || v.kana).length;
  return items
    .map((v) => ({ v, t: tier(v), l: len(v) }))
    .sort((a, b) => a.t - b.t || a.l - b.l || a.v.id - b.v.id)
    .map((x) => x.v);
}

/** Furigana lưu dạng JSON để mọi client vẽ giống nhau; null nếu không có kanji hoặc không tách được. */
function furiganaJson(kanji: string | null | undefined, kana: string): string | null {
  const seg = toFurigana(kanji, kana);
  return seg ? JSON.stringify(seg) : null;
}

@Injectable()
export class VocabulariesService {
  private romajiIndex?: { trie: RomajiTrie<number>; builtAt: number };
  /** Đang dựng: các request đến cùng lúc dùng chung một lần dựng, không đọc DB nhiều lần. */
  private romajiIndexBuild?: Promise<RomajiTrie<number>>;
  /** Tăng mỗi lần từ vựng đổi: bản dựng bắt đầu trước khi đổi thì không được lưu lại (dữ liệu cũ). */
  private romajiGeneration = 0;

  constructor(
    private prisma: PrismaService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  async create(dto: CreateVocabularyDto) {
    const maxOrder = await this.prisma.vocabularyPlacement.aggregate({
      where: { lessonId: dto.lessonId },
      _max: { sortOrder: true },
    });
    const sortOrder = (maxOrder._max.sortOrder ?? -1) + 1;

    const candidates = await this.prisma.vocabulary.findMany({
      select: { id: true, kanji: true, kana: true },
    });
    const key = uniqueVocabKey({ kanji: dto.kanji ?? null, kana: dto.kana });
    const existing = candidates.find((row) => uniqueVocabKey(row) === key);

    if (existing) {
      const placement = await this.prisma.vocabularyPlacement.upsert({
        where: {
          lessonId_vocabularyId: {
            lessonId: dto.lessonId,
            vocabularyId: existing.id,
          },
        },
        create: {
          lessonId: dto.lessonId,
          vocabularyId: existing.id,
          sortOrder,
        },
        update: {},
      });
      const vocab = await this.prisma.vocabulary.findUnique({
        where: { id: existing.id },
        include: EXAMPLES_INCLUDE,
      });
      await this.invalidateLessonCaches(dto.lessonId);
      return vocab
        ? withPlacementFields(vocab, placement)
        : {
            id: existing.id,
            lessonId: placement.lessonId,
            sortOrder: placement.sortOrder,
          };
    }

    const vocab = await this.prisma.vocabulary.create({
      data: {
        kanji: dto.kanji ?? null,
        kana: dto.kana,
        romaji: dto.romaji,
        meaning: dto.meaning,
        furigana: furiganaJson(dto.kanji, dto.kana),
        hanViet: await this.hanVietOf(dto.kanji),
        ...(dto.meaningEn?.trim()
          ? { meaningEn: dto.meaningEn.trim(), meaningEnSource: "manual" }
          : {}),
        lessonId: dto.lessonId,
        sortOrder,
        placements: {
          create: { lessonId: dto.lessonId, sortOrder },
        },
        ...(dto.partOfSpeech !== undefined
          ? { partOfSpeech: dto.partOfSpeech }
          : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.exampleJa?.trim()
          ? {
              examples: {
                create: {
                  ja: dto.exampleJa.trim(),
                  kana: dto.exampleKana?.trim() || null,
                  vi: dto.exampleVi?.trim() || null,
                  sortOrder: 0,
                },
              },
            }
          : {}),
      },
      include: EXAMPLES_INCLUDE,
    });
    await this.invalidateLessonCaches(dto.lessonId);
    return withExampleFields(vocab);
  }

  /**
   * Tra từ trên mọi bài (kanji / kana / romaji / nghĩa), xếp theo độ khớp.
   * Lấy thêm riêng các từ khớp chính xác để không bị lọt khi truy vấn quá rộng.
   */
  private async search(
    base: Prisma.VocabularyWhereInput,
    query: string,
    page: number,
    limit: number,
    placementLesson?: {
      id: number;
      lessonNumber: number;
      title: string | null;
      jlptLevel: JlptLevel | null;
      textbook: string | null;
    },
  ) {
    const fields = ["kanji", "kana", "romaji", "meaning", "meaningEn"] as const;
    // ILIKE không bỏ dấu: "kando" không chứa trong "kandō shimasu". Trie romaji bù phần này.
    const romajiIds = looksLikeRomaji(query)
      ? (await this.getRomajiIndex()).search(query, SEARCH_POOL)
      : [];
    const match = (op: "contains" | "equals") => ({
      ...base,
      OR: [
        ...fields.map((f) => ({ [f]: { [op]: query, mode: "insensitive" } })),
        ...(op === "contains" && romajiIds.length > 0
          ? [{ id: { in: romajiIds } }]
          : []),
      ],
    });
    const include = {
      ...EXAMPLES_INCLUDE,
      // Kết quả tra từ cần biết từ nằm ở bài nào để mở đúng bài
      lesson: {
        select: {
          lessonNumber: true,
          title: true,
          jlptLevel: true,
          textbook: true,
        },
      },
      ...(placementLesson
        ? {
            placements: {
              where: { lessonId: placementLesson.id },
              select: { sortOrder: true },
            },
          }
        : {}),
    };
    const [exact, candidates, total] = await this.prisma.$transaction([
      this.prisma.vocabulary.findMany({
        where: match("equals"),
        include,
        take: SEARCH_POOL,
      }),
      this.prisma.vocabulary.findMany({
        where: match("contains"),
        include,
        orderBy: { id: "asc" },
        take: SEARCH_POOL,
      }),
      this.prisma.vocabulary.count({ where: match("contains") }),
    ]);
    const byId = new Map([...exact, ...candidates].map((v) => [v.id, v]));
    const ranked = rankVocabSearch([...byId.values()], query);
    const data = ranked
      .slice((page - 1) * limit, page * limit)
      .map((row) => {
        const withExamples = withExampleFields(row);
        if (!placementLesson) return withExamples;
        const placement = row.placements?.[0];
        return {
          ...withExamples,
          lessonId: placementLesson.id,
          sortOrder: placement?.sortOrder ?? 0,
          lesson: {
            lessonNumber: placementLesson.lessonNumber,
            title: placementLesson.title,
            jlptLevel: placementLesson.jlptLevel,
            textbook: placementLesson.textbook,
          },
        };
      });
    return { data, total, page, limit };
  }

  async findAll(
    lessonNumber?: number,
    page = 1,
    limit = 50,
    jlptLevel?: string,
    query?: string,
    script?: string,
  ) {
    if (script === "katakana") return this.findKatakana();
    if (script === "unique") return this.findUnique();

    if (query?.trim()) {
      const where: Prisma.VocabularyWhereInput = {};
      let placementLesson:
        | {
            id: number;
            lessonNumber: number;
            title: string | null;
            jlptLevel: JlptLevel | null;
            textbook: string | null;
          }
        | undefined;
      if (lessonNumber) {
        const lesson = await this.prisma.lesson.findUnique({
          where: { lessonNumber },
          select: {
            id: true,
            lessonNumber: true,
            title: true,
            jlptLevel: true,
            textbook: true,
          },
        });
        if (!lesson) return { data: [], total: 0, page, limit };
        placementLesson = lesson;
        where.placements = { some: { lessonId: lesson.id } };
      }
      if (jlptLevel) {
        where.jlptLevel = jlptLevel as JlptLevel;
        // Kho theo cấp: bỏ bài soạn theo sách (trùng mục JLPT). Từ đã gộp chỉ
        // còn một bản ghi nên phải xét mọi vị trí thay vì bài chính.
        if (!lessonNumber) {
          where.placements = { some: { lesson: LEVEL_POOL_LESSON } };
        }
      }
      return this.search(
        where,
        query.trim(),
        page,
        limit,
        placementLesson,
      );
    }

    if (lessonNumber) {
      const lesson = await this.prisma.lesson.findUnique({
        where: { lessonNumber },
        select: { id: true, textbook: true },
      });
      if (!lesson) return { data: [], total: 0, page, limit };

      const cacheKey = `${CacheKeys.vocabByLesson(lesson.id)}:places${
        jlptLevel ? `:${jlptLevel}` : ""
      }`;
      const cached = await this.cacheManager.get<{
        data: unknown[];
        total: number;
        page: number;
        limit: number;
      }>(cacheKey);
      if (cached && cached.page === page && cached.limit === limit) {
        return cached;
      }

      const where: Prisma.VocabularyPlacementWhereInput = {
        lessonId: lesson.id,
        ...(jlptLevel
          ? {
              vocabulary: {
                jlptLevel:
                  jlptLevel as JlptLevel,
              },
            }
          : {}),
      };
      const [placements, total] = await this.prisma.$transaction([
        this.prisma.vocabularyPlacement.findMany({
          where,
          include: { vocabulary: { include: EXAMPLES_INCLUDE } },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.vocabularyPlacement.count({ where }),
      ]);

      const mapped = placements.map((placement) =>
        withPlacementFields(placement.vocabulary, placement),
      );
      const data = await withAlsoIn(
        this.prisma,
        "vocab",
        mapped,
        (row) => row.kana,
        lesson.textbook,
      );
      const result = { data, total, page, limit };
      await this.cacheManager.set(
        cacheKey,
        result,
        CacheTTL.medium * 1000,
      );
      return result;
    }

    const where: Prisma.VocabularyWhereInput = {};
    if (jlptLevel) {
      where.jlptLevel = jlptLevel as JlptLevel;
      where.placements = { some: { lesson: LEVEL_POOL_LESSON } };
    }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.vocabulary.findMany({
        where,
        include: EXAMPLES_INCLUDE,
        orderBy: [{ id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.vocabulary.count({ where }),
    ]);
    return { data: rows.map(withExampleFields), total, page, limit };
  }

  private async findKatakana() {
    const cacheKey = CacheKeys.vocabKatakana();
    const cached = await this.cacheManager.get<{
      data: unknown[];
      total: number;
      page: number;
      limit: number;
    }>(cacheKey);
    if (cached) return cached;

    const rows = await this.prisma.vocabulary.findMany({
      select: {
        id: true,
        kanji: true,
        kana: true,
        romaji: true,
        meaning: true,
        meaningEn: true,
        meaningEnSource: true,
        jlptLevel: true,
        lesson: {
          select: { lessonNumber: true, title: true, textbook: true },
        },
      },
      orderBy: [
        { lesson: { lessonNumber: "asc" } },
        { sortOrder: "asc" },
        { id: "asc" },
      ],
    });
    const data = dedupeKatakanaRows(
      rows.filter((row) => isKatakanaWritten(row.kanji, row.kana)),
    );
    const result = { data, total: data.length, page: 1, limit: data.length };
    await this.cacheManager.set(cacheKey, result, CacheTTL.medium * 1000);
    return result;
  }

  private async findUnique() {
    const cacheKey = CacheKeys.vocabUnique();
    const cached = await this.cacheManager.get<{
      data: unknown[];
      total: number;
      page: number;
      limit: number;
    }>(cacheKey);
    if (cached) return cached;

    const placements = await this.prisma.vocabularyPlacement.findMany({
      select: {
        sortOrder: true,
        lesson: {
          select: { lessonNumber: true, title: true, textbook: true },
        },
        vocabulary: {
          select: {
            id: true,
            kanji: true,
            kana: true,
            romaji: true,
            meaning: true,
            meaningEn: true,
            meaningEnSource: true,
            jlptLevel: true,
          },
        },
      },
    });
    const rows: UniqueVocabRow[] = placements.map((placement) => ({
      ...placement.vocabulary,
      sortOrder: placement.sortOrder,
      lesson: placement.lesson,
    }));
    const data = groupUniqueVocabulary(rows);
    const result = { data, total: data.length, page: 1, limit: data.length };
    await this.cacheManager.set(cacheKey, result, CacheTTL.medium * 1000);
    return result;
  }

  async findOne(id: number) {
    const vocab = await this.prisma.vocabulary.findUnique({
      where: { id },
      include: EXAMPLES_INCLUDE,
    });
    return vocab ? withExampleFields(vocab) : null;
  }

  async update(id: number, dto: UpdateVocabularyDto) {
    const [prev, placements] = await Promise.all([
      this.prisma.vocabulary.findUnique({
        where: { id },
        select: { lessonId: true, kanji: true, kana: true, meaningEn: true },
      }),
      this.prisma.vocabularyPlacement.findMany({
        where: { vocabularyId: id },
        select: { lessonId: true },
      }),
    ]);
    const { examples, rest } = splitExampleDto(dto);
    const { lessonId: nextLessonId, sourceLessonId, ...restFields } = rest;
    const examplesWrite = firstExampleWrite(id, examples);
    const derived: Record<string, unknown> = {};
    const touchedLessons = new Set<number>([
      ...placements.map((p) => p.lessonId),
      ...(prev ? [prev.lessonId] : []),
    ]);

    // Admin sửa từ trong một bài thường gửi lại đúng lessonId đang xem.
    // sourceLessonId (nếu có) là vị trí đang đứng trước khi đổi bài; nếu không có thì giữ
    // tương thích cũ: coi bài chính hiện tại là nơi cần chuyển đi.
    const fromLessonId = sourceLessonId ?? prev?.lessonId;
    if (
      nextLessonId != null &&
      fromLessonId != null &&
      nextLessonId !== fromLessonId
    ) {
      const targetPlacement = await this.prisma.vocabularyPlacement.findUnique({
        where: {
          lessonId_vocabularyId: {
            lessonId: nextLessonId,
            vocabularyId: id,
          },
        },
      });
      const sourcePlacement = await this.prisma.vocabularyPlacement.findUnique({
        where: {
          lessonId_vocabularyId: {
            lessonId: fromLessonId,
            vocabularyId: id,
          },
        },
      });
      // Khi đổi bài tường minh (có sourceLessonId) mà bài đích đã có từ thì chỉ bỏ
      // vị trí cũ để "chuyển" sang bài đích, không nhân đôi trong cùng một bài.
      // Không có sourceLessonId: giữ hành vi cũ (bài đích đã có thì không làm gì).
      if (!targetPlacement || sourceLessonId != null) {
        if (
          sourcePlacement &&
          (!targetPlacement || sourcePlacement.lessonId !== nextLessonId)
        ) {
          await this.prisma.vocabularyPlacement.delete({
            where: { id: sourcePlacement.id },
          });
        }
        if (!targetPlacement) {
          const maxOrder = await this.prisma.vocabularyPlacement.aggregate({
            where: { lessonId: nextLessonId },
            _max: { sortOrder: true },
          });
          const movedSortOrder = (maxOrder._max.sortOrder ?? -1) + 1;
          await this.prisma.vocabularyPlacement.create({
            data: {
              lessonId: nextLessonId,
              vocabularyId: id,
              sortOrder: movedSortOrder,
            },
          });
        }
        touchedLessons.add(fromLessonId);
        touchedLessons.add(nextLessonId);
        const canonical = await this.canonicalPlacementOf(id);
        if (canonical) {
          derived.lessonId = canonical.lessonId;
          derived.sortOrder = canonical.sortOrder;
        }
      }
    }

    // Đổi chữ hoặc cách đọc thì tính lại furigana
    if (prev && (dto.kanji !== undefined || dto.kana !== undefined)) {
      derived.furigana = furiganaJson(
        dto.kanji !== undefined ? dto.kanji : prev.kanji,
        dto.kana ?? prev.kana,
      );
    }
    // Đổi kanji thì âm Hán Việt cũ không còn đúng: tính lại
    if (prev && dto.kanji !== undefined && dto.kanji !== prev.kanji) {
      derived.hanViet = await this.hanVietOf(dto.kanji, id);
    }
    // Người soạn sửa nghĩa tiếng Anh → nguồn thành manual (bỏ nhãn "dịch máy")
    if (dto.meaningEn !== undefined && dto.meaningEn !== prev?.meaningEn) {
      derived.meaningEn = dto.meaningEn?.trim() || null;
      derived.meaningEnSource = dto.meaningEn?.trim() ? "manual" : null;
    }
    const vocab = await this.prisma.vocabulary.update({
      where: { id },
      data: {
        ...restFields,
        ...derived,
        ...(examplesWrite ? { examples: examplesWrite } : {}),
      },
      include: EXAMPLES_INCLUDE,
    });
    touchedLessons.add(vocab.lessonId);
    await this.invalidateLessonCaches([...touchedLessons]);
    return withExampleFields(vocab);
  }

  /**
   * Âm Hán Việt của cả từ, cùng quy tắc với scripts/vocab-enrich/han-viet.sql: ghép âm từng chữ trong
   * KanjiEntry (chữ nhiều âm lấy âm đầu), chỉ khi mọi chữ đều có âm; có chữ số hoặc 々 thì null.
   * Có từ khác cùng chữ đã có Hán Việt (đã qua bảng ngoại lệ của script: 銀行 → NGÂN HÀNG) thì dùng lại âm đó.
   */
  private async hanVietOf(kanji: string | null | undefined, selfId?: number): Promise<string | null> {
    const word = (kanji ?? "").split(/[、／/]/)[0];
    if (!/[\u4e00-\u9fff]/.test(word) || /[0-9０-９々]/.test(word)) return null;
    const same = await this.prisma.vocabulary.findFirst({
      where: { kanji, hanViet: { not: null }, ...(selfId ? { id: { not: selfId } } : {}) },
      select: { hanViet: true },
    });
    if (same?.hanViet) return same.hanViet;
    const chars = [...word].filter((c) => /[\u4e00-\u9fff]/.test(c));
    const entries = await this.prisma.kanjiEntry.findMany({
      where: { character: { in: [...new Set(chars)] }, hanViet: { not: null } },
      select: { character: true, hanViet: true },
    });
    const reading = new Map<string, string>();
    for (const e of entries) {
      const first = (e.hanViet ?? "").split(/\s*[,/;、]/)[0].trim().toUpperCase();
      if (first && !reading.has(e.character)) reading.set(e.character, first);
    }
    if (chars.some((c) => !reading.has(c))) return null;
    return chars.map((c) => reading.get(c)).join(" ");
  }

  /** Vị trí chính theo đúng thứ tự ưu tiên sách/bài dùng khi gộp từ vựng. */
  private async canonicalPlacementOf(vocabularyId: number) {
    const placements = await this.prisma.vocabularyPlacement.findMany({
      where: { vocabularyId },
      select: {
        lessonId: true,
        sortOrder: true,
        lesson: { select: { lessonNumber: true, textbook: true } },
      },
    });
    if (!placements.length) return null;
    placements.sort((a, b) => {
      const bookDiff =
        uniqueBookRank(bookCode(a.lesson.textbook)) -
        uniqueBookRank(bookCode(b.lesson.textbook));
      if (bookDiff !== 0) return bookDiff;
      const lessonDiff = a.lesson.lessonNumber - b.lesson.lessonNumber;
      if (lessonDiff !== 0) return lessonDiff;
      return a.sortOrder - b.sortOrder || a.lessonId - b.lessonId;
    });
    const best = placements[0];
    return { lessonId: best.lessonId, sortOrder: best.sortOrder };
  }

  async remove(id: number, lessonId?: number) {
    if (lessonId != null) {
      const placement = await this.prisma.vocabularyPlacement.findUnique({
        where: {
          lessonId_vocabularyId: { lessonId, vocabularyId: id },
        },
      });
      if (!placement) {
        throw new NotFoundException("Vocabulary not found in this lesson");
      }
      await this.prisma.vocabularyPlacement.delete({
        where: {
          lessonId_vocabularyId: { lessonId, vocabularyId: id },
        },
      });
      const remaining = await this.prisma.vocabularyPlacement.count({
        where: { vocabularyId: id },
      });
      let result: Record<string, unknown>;
      const touched = new Set<number>([lessonId]);
      if (remaining === 0) {
        result = await this.prisma.vocabulary.delete({ where: { id } });
      } else {
        let vocab = await this.prisma.vocabulary.findUnique({
          where: { id },
        });
        if (vocab) {
          touched.add(vocab.lessonId);
          const canonical = await this.canonicalPlacementOf(id);
          if (
            canonical &&
            (vocab.lessonId !== canonical.lessonId ||
              vocab.sortOrder !== canonical.sortOrder)
          ) {
            vocab = await this.prisma.vocabulary.update({
              where: { id },
              data: {
                lessonId: canonical.lessonId,
                sortOrder: canonical.sortOrder,
              },
            });
            touched.add(canonical.lessonId);
          }
        }
        result = {
          ...(vocab ?? { id }),
          lessonId,
          sortOrder: placement.sortOrder,
        };
      }
      await this.invalidateLessonCaches([...touched]);
      return result;
    }

    const placements = await this.prisma.vocabularyPlacement.findMany({
      where: { vocabularyId: id },
      select: { lessonId: true },
    });
    const vocab = await this.prisma.vocabulary.delete({ where: { id } });
    await this.invalidateLessonCaches([
      vocab.lessonId,
      ...placements.map((p) => p.lessonId),
    ]);
    return vocab;
  }

  async reorder(lessonId: number, orderedIds: number[]) {
    const existing = await this.prisma.vocabularyPlacement.findMany({
      where: { lessonId },
      select: { vocabularyId: true },
    });
    const existingIds = new Set(existing.map((item) => item.vocabularyId));
    if (
      orderedIds.length !== existingIds.size ||
      orderedIds.some((id) => !existingIds.has(id))
    ) {
      throw new NotFoundException(
        "orderedIds must include every vocabulary for this lesson",
      );
    }

    await this.prisma.$transaction([
      ...orderedIds.map((vocabularyId, index) =>
        this.prisma.vocabularyPlacement.updateMany({
          where: { lessonId, vocabularyId },
          data: { sortOrder: index },
        }),
      ),
      ...orderedIds.map((vocabularyId, index) =>
        this.prisma.vocabulary.updateMany({
          where: { id: vocabularyId, lessonId },
          data: { sortOrder: index },
        }),
      ),
    ]);

    await this.invalidateLessonCaches(lessonId);
    const placements = await this.prisma.vocabularyPlacement.findMany({
      where: { lessonId },
      include: { vocabulary: { include: EXAMPLES_INCLUDE } },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    return placements.map((placement) =>
      withPlacementFields(placement.vocabulary, placement),
    );
  }

  private async getRomajiIndex(): Promise<RomajiTrie<number>> {
    const fresh =
      this.romajiIndex &&
      Date.now() - this.romajiIndex.builtAt < ROMAJI_INDEX_TTL_MS;
    if (fresh) return this.romajiIndex!.trie;
    const generation = this.romajiGeneration;
    this.romajiIndexBuild ??= this.prisma.vocabulary
      .findMany({ select: { id: true, romaji: true } })
      .then((rows) => {
        const trie = new RomajiTrie<number>();
        for (const r of rows) trie.insert(r.romaji, r.id);
        if (generation === this.romajiGeneration) {
          this.romajiIndex = { trie, builtAt: Date.now() };
        }
        return trie;
      })
      .finally(() => {
        this.romajiIndexBuild = undefined;
      });
    return this.romajiIndexBuild;
  }

  private async invalidateLessonCaches(lessonIds: number | number[]) {
    // Từ vựng đổi: chỉ mục romaji dựng lại ở lần tra kế tiếp
    this.romajiIndex = undefined;
    this.romajiGeneration++;
    const ids = Array.isArray(lessonIds) ? lessonIds : [lessonIds];
    const lessonKeys = new Set<string>();
    for (const id of new Set(ids)) {
      const base = CacheKeys.vocabByLesson(id);
      lessonKeys.add(base);
      lessonKeys.add(`${base}:places`);
      for (const level of ["N5", "N4", "N3", "N2", "N1"]) {
        lessonKeys.add(`${base}:places:${level}`);
      }
    }
    await Promise.all([...lessonKeys].map((key) => this.cacheManager.del(key)));
    await this.cacheManager.del(CacheKeys.vocabKatakana());
    await this.cacheManager.del(CacheKeys.vocabUnique());
    await Promise.all(
      CacheKeys.lessonListAll().map((key) => this.cacheManager.del(key)),
    );
  }
}
