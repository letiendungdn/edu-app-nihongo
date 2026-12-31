export type HomophoneGroup = {
  kana: string;
  items: Array<{
    kanji: string | null;
    meaning: string;
    meaningEn?: string | null;
    hanViet?: string | null;
    id: number;
    jlptLevel?: string | null;
  }>;
};

const KANA_ONLY = /^[ぁ-んァ-ヶー]+$/;
const VALID_WRITING = /^[一-龯ぁ-んァ-ヶー々〆]+$/;
const HAS_KANJI = /[一-龯]/;
const POLITE_ENDING = /(ます|です|ました|ません|でした)$/;

/**
 * Gom các từ đồng âm (cùng kana, khác chữ viết) từ toàn bộ từ vựng.
 * Chỉ giữ những cách viết có kanji hợp lệ để câu đố luôn có lựa chọn khác nhau;
 * bỏ dạng chia lịch sự (～ます/～です) và ký hiệu ngữ pháp (～, ［ ］...).
 */
export function buildHomophoneGroups(
  vocab: Array<{
    id: number;
    kana: string;
    kanji?: string | null;
    meaning: string;
    meaningEn?: string | null;
    hanViet?: string | null;
    jlptLevel?: string | null;
  }>,
): HomophoneGroup[] {
  const byKana = new Map<string, Map<string, HomophoneGroup['items'][number]>>();

  for (const row of vocab) {
    const kana = (row.kana ?? '').replace(/[\s　]/g, '');
    if (kana.length < 2 || !KANA_ONLY.test(kana) || POLITE_ENDING.test(kana)) continue;

    const kanji = (row.kanji ?? '').trim();
    if (!kanji || !VALID_WRITING.test(kanji) || !HAS_KANJI.test(kanji)) continue;
    if (POLITE_ENDING.test(kanji)) continue;

    const writing = `${kanji}::${kana}`;
    let byWriting = byKana.get(kana);
    if (!byWriting) {
      byWriting = new Map();
      byKana.set(kana, byWriting);
    }

    const nextItem = {
      kanji,
      meaning: row.meaning,
      meaningEn: row.meaningEn ?? null,
      hanViet: row.hanViet ?? null,
      id: row.id,
      jlptLevel: row.jlptLevel ?? null,
    };
    const existing = byWriting.get(writing);
    // Cùng một cách viết xuất hiện ở nhiều bài/sách: giữ nghĩa gọn nhất.
    if (
      !existing ||
      (row.meaning?.trim() &&
        (!existing.meaning?.trim() || row.meaning.trim().length < existing.meaning.trim().length))
    ) {
      byWriting.set(writing, {
        ...nextItem,
        meaningEn: nextItem.meaningEn || existing?.meaningEn || null,
        hanViet: nextItem.hanViet || existing?.hanViet || null,
      });
    } else if (existing) {
      if (!existing.meaningEn && nextItem.meaningEn) existing.meaningEn = nextItem.meaningEn;
      if (!existing.hanViet && nextItem.hanViet) existing.hanViet = nextItem.hanViet;
    }
  }

  return [...byKana.entries()]
    .map(([kana, byWriting]) => ({ kana, items: [...byWriting.values()] }))
    .filter((g) => g.items.length >= 2)
    .sort((a, b) => b.items.length - a.items.length || a.kana.localeCompare(b.kana, 'ja'));
}
