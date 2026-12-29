/**
 * Các từ vựng có cách đọc đặc biệt (熟字訓 / 当て字) giống 二十歳 = はたち.
 * Phần chữ Hán + kana dùng để khớp với bảng Vocabulary trong CSDL; nghĩa, cấp JLPT,
 * romaji và bài học được lấy trực tiếp từ dữ liệu DB trả về.
 */

export type IrregularReadingCategoryId = 'jukujikun' | 'ateji';

export interface IrregularReadingCategoryMeta {
  id: IrregularReadingCategoryId;
  label: string;
  ja: string;
  description: string;
}

export interface IrregularReadingDefinition {
  kanji: string;
  kana: string;
  category: IrregularReadingCategoryId;
  note: string;
}

export interface IrregularReadingVocabRow {
  id: number;
  kanji?: string | null;
  kana: string;
  romaji?: string | null;
  meaning: string;
  jlptLevel?: string | null;
  lessonId: number;
}

export interface IrregularReadingEntry {
  id: number;
  kanji: string;
  kana: string;
  romaji: string;
  meaning: string;
  jlptLevel: string | null;
  lessonId: number;
  category: IrregularReadingCategoryId;
  note: string;
}

export const IRREGULAR_READING_CATEGORIES: IrregularReadingCategoryMeta[] = [
  {
    id: 'jukujikun',
    label: 'Cả từ đọc riêng',
    ja: '熟字訓',
    description: 'Cả từ ghép có cách đọc thuần Nhật riêng, không ghép từ âm Hán/từng chữ.',
  },
  {
    id: 'ateji',
    label: 'Mượn chữ Hán',
    ja: '当て字',
    description: 'Dùng chữ Hán để viết một từ có cách đọc riêng, thường không theo nghĩa từng chữ.',
  },
];

export const IRREGULAR_READING_CATEGORY_MAP: Record<
  IrregularReadingCategoryId,
  IrregularReadingCategoryMeta
> = IRREGULAR_READING_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<IrregularReadingCategoryId, IrregularReadingCategoryMeta>,
);

export const IRREGULAR_READING_DEFINITIONS: IrregularReadingDefinition[] = [
  // ── Thời gian & tuổi & số đếm ──
  {
    kanji: '二十歳',
    kana: 'はたち',
    category: 'jukujikun',
    note: 'Đọc はたち (20 tuổi); にじゅっさい chỉ dùng khi trang trọng hoặc trên giấy tờ.',
  },
  {
    kanji: '今日',
    kana: 'きょう',
    category: 'jukujikun',
    note: 'Cả từ đọc きょう; こんにち là cách đọc khác (ngày nay, trịnh trọng).',
  },
  {
    kanji: '明日',
    kana: 'あした',
    category: 'jukujikun',
    note: 'Cách đọc thường ngày; 明日 còn đọc あす (trang trọng hơn).',
  },
  {
    kanji: '明日',
    kana: 'あす',
    category: 'jukujikun',
    note: 'Cách đọc trang trọng hơn của 明日; cùng chữ với あした.',
  },
  {
    kanji: '昨日',
    kana: 'きのう',
    category: 'jukujikun',
    note: 'Cả từ đọc きのう, không ghép theo âm Hán của 昨 + 日.',
  },
  {
    kanji: '二人',
    kana: 'ふたり',
    category: 'jukujikun',
    note: 'Đếm người bằng ふたり, không đọc ににん; 一人 là ひとり.',
  },

  // ── Người & đời sống ──
  {
    kanji: '大人',
    kana: 'おとな',
    category: 'jukujikun',
    note: 'Cả từ đọc おとな (người lớn), không đọc だいじん.',
  },
  {
    kanji: '田舎',
    kana: 'いなか',
    category: 'jukujikun',
    note: 'Cả từ đọc いなか (quê, nông thôn), không đọc でんしゃ.',
  },
  {
    kanji: '果物',
    kana: 'くだもの',
    category: 'jukujikun',
    note: 'Đọc くだもの; 果 đọc く, 物 đọc もの.',
  },
  {
    kanji: '土産',
    kana: 'みやげ',
    category: 'jukujikun',
    note: 'Cả từ đọc みやげ (quà), không đọc どさん.',
  },
  {
    kanji: '時計',
    kana: 'とけい',
    category: 'jukujikun',
    note: 'Đọc とけい; 時 đọc と thay vì とき/じ.',
  },
  {
    kanji: '眼鏡',
    kana: 'めがね',
    category: 'jukujikun',
    note: 'Cả từ đọc めがね (kính), không đọc がんきょう.',
  },
  {
    kanji: '風邪',
    kana: 'かぜ',
    category: 'jukujikun',
    note: 'Cả từ đọc かぜ (cảm), không đọc ふうじゃ.',
  },
  {
    kanji: '上手',
    kana: 'じょうず',
    category: 'jukujikun',
    note: 'Đọc じょうず (giỏi); 手 đọc ず, không đọc て/しゅ.',
  },
  {
    kanji: '下手',
    kana: 'へた',
    category: 'jukujikun',
    note: 'Đọc へた (kém), không theo âm Hán của 下 + 手.',
  },
  {
    kanji: '紅葉',
    kana: 'もみじ',
    category: 'jukujikun',
    note: 'Đọc もみじ (lá đỏ); こうよう cũng là cách đọc khác (sự đỏ lá).',
  },
  {
    kanji: '梅雨',
    kana: 'つゆ',
    category: 'jukujikun',
    note: 'Đọc つゆ (mùa mưa), không đọc ばいう.',
  },
  {
    kanji: '相撲',
    kana: 'すもう',
    category: 'jukujikun',
    note: 'Đọc すもう (sumo), không đọc そうぼく.',
  },
  {
    kanji: '八百屋',
    kana: 'やおや',
    category: 'jukujikun',
    note: 'Đọc やおや (cửa hàng rau), không đọc はっぴゃくや.',
  },
  {
    kanji: '木綿',
    kana: 'もめん',
    category: 'jukujikun',
    note: 'Đọc もめん (vải bông), không đọc もくめん.',
  },
  {
    kanji: '浴衣',
    kana: 'ゆかた',
    category: 'jukujikun',
    note: 'Đọc ゆかた (yukata), không đọc よくい.',
  },
  {
    kanji: '草履',
    kana: 'ぞうり',
    category: 'jukujikun',
    note: 'Đọc ぞうり (dép truyền thống), không đọc そうり.',
  },
  {
    kanji: '下駄',
    kana: 'げた',
    category: 'jukujikun',
    note: 'Đọc げた (guốc gỗ), không đọc かだ.',
  },
  {
    kanji: '団扇',
    kana: 'うちわ',
    category: 'jukujikun',
    note: 'Đọc うちわ (quạt tay), không đọc だんせん.',
  },
  {
    kanji: '風呂',
    kana: 'ふろ',
    category: 'jukujikun',
    note: 'Đọc ふろ (bồn tắm), không đọc ふうろ.',
  },
  {
    kanji: '息子',
    kana: 'むすこ',
    category: 'jukujikun',
    note: 'Đọc むすこ (con trai), không đọc そくし.',
  },
  {
    kanji: '娘',
    kana: 'むすめ',
    category: 'jukujikun',
    note: 'Đọc むすめ (con gái); chữ Hán biểu ý, cách đọc không theo âm Hán.',
  },
  {
    kanji: '従兄弟',
    kana: 'いとこ',
    category: 'jukujikun',
    note: 'Đọc いとこ (anh chị em họ), không đọc じゅうけいてい.',
  },
  {
    kanji: '味噌',
    kana: 'みそ',
    category: 'jukujikun',
    note: 'Đọc みそ (tương miso), không đọc みしょう.',
  },
  {
    kanji: '歌舞伎',
    kana: 'かぶき',
    category: 'jukujikun',
    note: 'Đọc かぶき (kabuki), không ghép theo âm Hán từng chữ.',
  },
  {
    kanji: '雪崩',
    kana: 'なだれ',
    category: 'jukujikun',
    note: 'Đọc なだれ (tuyết lở), không đọc せつほう.',
  },
  {
    kanji: '素人',
    kana: 'しろうと',
    category: 'jukujikun',
    note: 'Đọc しろうと (người nghiệp dư), không đọc そじん.',
  },
  {
    kanji: '玄人',
    kana: 'くろうと',
    category: 'jukujikun',
    note: 'Đọc くろうと (chuyên gia), không đọc げんじん.',
  },
  {
    kanji: '何処',
    kana: 'どこ',
    category: 'jukujikun',
    note: 'Đọc どこ (ở đâu), không đọc なにしょ.',
  },
  {
    kanji: '彼女',
    kana: 'かのじょ',
    category: 'jukujikun',
    note: 'Đọc かのじょ (cô ấy, bạn gái); 彼 đọc かの.',
  },
  {
    kanji: '部屋',
    kana: 'へや',
    category: 'jukujikun',
    note: 'Đọc へや (căn phòng), không đọc ぶおく.',
  },
  {
    kanji: '博士',
    kana: 'はかせ',
    category: 'jukujikun',
    note: 'Đọc はかせ (tiến sĩ); trong một số từ ghép còn đọc はくし.',
  },
  {
    kanji: '為替',
    kana: 'かわせ',
    category: 'jukujikun',
    note: 'Đọc かわせ (hối đoái), không đọc いかえ.',
  },

  // ── 当て字 ──
  {
    kanji: '煙草',
    kana: 'たばこ',
    category: 'ateji',
    note: 'Đọc たばこ (thuốc lá); 煙草 là 当て字, không đọc えんそう.',
  },
  {
    kanji: '素敵',
    kana: 'すてき',
    category: 'ateji',
    note: 'Đọc すてき (tuyệt, đẹp); viết bằng 当て字.',
  },
  {
    kanji: '無茶苦茶',
    kana: 'むちゃくちゃ',
    category: 'ateji',
    note: 'Đọc むちゃくちゃ (lộn xộn, cực kỳ); viết bằng 当て字.',
  },
  {
    kanji: '怪我',
    kana: 'けが',
    category: 'ateji',
    note: 'Đọc けが (bị thương); 怪我 là 当て字, không đọc かいが.',
  },
  {
    kanji: '火燵',
    kana: 'こたつ',
    category: 'ateji',
    note: 'Đọc こたつ (bàn sưởi); 火燵 là cách viết 当て字 (biến thể của 炬燵).',
  },
  {
    kanji: '素晴らしい',
    kana: 'すばらしい',
    category: 'ateji',
    note: 'Đọc すばらしい (tuyệt vời); viết theo lối 当て字.',
  },
];

const LEVEL_ORDER: Record<string, number> = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };

function levelRank(level?: string | null): number {
  if (!level) return 99;
  return LEVEL_ORDER[level] ?? 98;
}

function pickBestRow(rows: IrregularReadingVocabRow[]): IrregularReadingVocabRow {
  return [...rows].sort(
    (a, b) =>
      levelRank(a.jlptLevel) - levelRank(b.jlptLevel) ||
      (a.meaning?.trim().length ?? 0) - (b.meaning?.trim().length ?? 0) ||
      a.id - b.id,
  )[0];
}

/**
 * Lọc các từ vựng trong DB khớp với danh sách cách đọc đặc biệt.
 * Một từ có thể xuất hiện ở nhiều bài: chỉ giữ bản ghi tốt nhất (ưu tiên cấp JLPT thấp hơn).
 */
export function buildIrregularReadingEntries(
  vocab: IrregularReadingVocabRow[],
): IrregularReadingEntry[] {
  const byWriting = new Map<string, IrregularReadingVocabRow[]>();

  for (const row of vocab) {
    const kanji = (row.kanji ?? '').trim();
    const kana = (row.kana ?? '').trim();
    if (!kanji || !kana) continue;
    const key = `${kanji}|${kana}`;
    const list = byWriting.get(key);
    if (list) list.push(row);
    else byWriting.set(key, [row]);
  }

  const entries: IrregularReadingEntry[] = [];
  for (const definition of IRREGULAR_READING_DEFINITIONS) {
    const rows = byWriting.get(`${definition.kanji}|${definition.kana}`);
    if (!rows || rows.length === 0) continue;
    const row = pickBestRow(rows);
    entries.push({
      id: row.id,
      kanji: definition.kanji,
      kana: definition.kana,
      romaji: row.romaji?.trim() ?? '',
      meaning: row.meaning?.trim() ?? '',
      jlptLevel: row.jlptLevel ?? null,
      lessonId: row.lessonId,
      category: definition.category,
      note: definition.note,
    });
  }

  return entries;
}
