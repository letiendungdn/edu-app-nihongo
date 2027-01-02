import type { KanjiEntry } from '../types/api';
import {
  applyKanjiStructureOverrides,
  isCodedElement,
  isKanji,
  kanjiLayout,
  meaningfulChildren,
  type KanjiComponentIndex,
  type KanjiNode,
} from './kanji-structure';

export const KANJI_GROUP_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const;
export type KanjiGroupLevel = (typeof KANJI_GROUP_LEVELS)[number] | 'ALL';

export interface KanjiComponentGroup {
  /** Dạng gốc chuẩn hóa dùng để gom nhóm (vd. 亻 → 人, 氵 → 水). */
  component: string;
  /** Các dạng chữ thực tế gặp trong dữ liệu (vd. 人, 亻). */
  forms: string[];
  /** Các chữ kanji trong DB có thành phần này. */
  chars: string[];
}

export interface KanjiLayoutGroup {
  symbol: string;
  label: string;
  chars: string[];
}

export interface KanjiGroupData {
  entriesByChar: Map<string, KanjiEntry>;
  componentGroups: KanjiComponentGroup[];
  layoutGroups: KanjiLayoutGroup[];
  /** Thành phần cấu tạo của từng chữ (khóa của componentGroups). */
  componentsByChar: Map<string, string[]>;
  /** Bố cục của từng chữ (symbol của layoutGroups). */
  layoutByChar: Map<string, string>;
}

export interface KanjiSampleWord {
  character: string;
  word: string;
  reading: string;
  meaningVi: string;
}

const LAYOUT_ORDER = ['⿰', '⿱', '⿴', '⿸', '⿺', '⿲', '⿳', '◻', '?'];
const UNKNOWN_LAYOUT_LABEL = 'Bố cục khác / chưa xác định';

export function entryJlptLevel(entry: KanjiEntry | undefined): string | null {
  if (!entry) return null;
  return entry.jlptLevel ?? entry.lesson?.jlptLevel ?? null;
}

function compareEntries(a: KanjiEntry | undefined, b: KanjiEntry | undefined): number {
  const aLevel = entryJlptLevel(a);
  const bLevel = entryJlptLevel(b);
  const aRank = aLevel ? KANJI_GROUP_LEVELS.indexOf(aLevel as (typeof KANJI_GROUP_LEVELS)[number]) : -1;
  const bRank = bLevel ? KANJI_GROUP_LEVELS.indexOf(bLevel as (typeof KANJI_GROUP_LEVELS)[number]) : -1;
  if (aRank !== bRank) {
    // Cấp càng nhỏ (N5) càng đứng trước; cấp không rõ xếp cuối.
    const rankA = aRank < 0 ? KANJI_GROUP_LEVELS.length : aRank;
    const rankB = bRank < 0 ? KANJI_GROUP_LEVELS.length : bRank;
    if (rankA !== rankB) return rankA - rankB;
  }
  const aLesson = a?.lesson?.lessonNumber ?? Number.MAX_SAFE_INTEGER;
  const bLesson = b?.lesson?.lessonNumber ?? Number.MAX_SAFE_INTEGER;
  if (aLesson !== bLesson) return aLesson - bLesson;
  return (a?.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b?.sortOrder ?? Number.MAX_SAFE_INTEGER);
}

function mergeVocabulary(entries: KanjiEntry[]): KanjiEntry['vocabularies'] {
  const seen = new Set<string>();
  const out: NonNullable<KanjiEntry['vocabularies']> = [];
  for (const entry of entries) {
    for (const vocab of entry.vocabularies ?? []) {
      const id = `${vocab.word}|${vocab.reading}|${vocab.meaningVi}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(vocab);
    }
  }
  return out;
}

/** Gộp các bản ghi trùng chữ (cùng kanji nằm ở nhiều giáo trình) thành một mục. */
export function dedupeKanjiEntries(entries: readonly KanjiEntry[]): Map<string, KanjiEntry> {
  const grouped = new Map<string, KanjiEntry[]>();
  for (const entry of entries) {
    const char = entry.character.trim();
    if (!char) continue;
    const list = grouped.get(char);
    if (list) list.push(entry);
    else grouped.set(char, [entry]);
  }

  const out = new Map<string, KanjiEntry>();
  for (const [char, list] of grouped) {
    // Chọn bản ghi có nhiều từ vựng/ghi chú nhất làm nền, rồi bù các trường còn thiếu.
    const sorted = [...list].sort(
      (a, b) =>
        (b.vocabularies?.length ?? 0) - (a.vocabularies?.length ?? 0) ||
        Number(Boolean(b.hanViet)) - Number(Boolean(a.hanViet)) ||
        (b.meaningVi ? 1 : 0) - (a.meaningVi ? 1 : 0) ||
        a.id - b.id,
    );
    const base = sorted[0]!;
    const merged: KanjiEntry = { ...base, character: char };
    for (const other of sorted.slice(1)) {
      if (!merged.hanViet && other.hanViet) merged.hanViet = other.hanViet;
      if (!merged.meaningEn && other.meaningEn) merged.meaningEn = other.meaningEn;
      if (!merged.onyomi && other.onyomi) merged.onyomi = other.onyomi;
      if (!merged.kunyomi && other.kunyomi) merged.kunyomi = other.kunyomi;
      if (!merged.jlptLevel && other.jlptLevel) merged.jlptLevel = other.jlptLevel;
      if (!merged.lesson && other.lesson) merged.lesson = other.lesson;
    }
    merged.vocabularies = mergeVocabulary(sorted);
    out.set(char, merged);
  }
  return out;
}

function componentIdentity(node: KanjiNode): { key: string; form: string } | null {
  const element = node.e && !isCodedElement(node.e) ? node.e : '';
  const original =
    node.o && !isCodedElement(node.o) && isKanji(node.o) && node.o !== node.e ? node.o : '';
  const key = original || element;
  if (!key) return null;
  return { key, form: element || original };
}

/** Thành phần cấp 1 có nghĩa của một chữ kanji (không đi sâu vào các nét con). */
export function directKanjiComponents(char: string, root: KanjiNode): string[] {
  const tree = applyKanjiStructureOverrides(char, root);
  const keys = new Set<string>();
  for (const node of meaningfulChildren(tree)) {
    const identity = componentIdentity(node);
    if (!identity || identity.key === char) continue;
    keys.add(identity.key);
  }
  return [...keys];
}

/**
 * Dựng danh sách nhóm kanji cùng cấu tạo từ danh sách kanji trong DB và chỉ mục KanjiVG.
 * - Cùng thành phần: các chữ có chung thành phần cấp 1 (gộp dạng biến thể như 亻→人, 氵→水).
 * - Cùng bố cục: các chữ có cùng kiểu bố cục trái–phải / trên–dưới / bao quanh…
 */
export function buildKanjiGroupData(
  entries: readonly KanjiEntry[],
  index: KanjiComponentIndex,
): KanjiGroupData {
  const entriesByChar = dedupeKanjiEntries(entries);
  const componentBuckets = new Map<string, { forms: Set<string>; chars: Set<string> }>();
  const layoutBuckets = new Map<string, { label: string; chars: Set<string> }>();
  const componentsByChar = new Map<string, string[]>();
  const layoutByChar = new Map<string, string>();

  for (const char of entriesByChar.keys()) {
    const root = index[char];
    if (!root) continue;
    const tree = applyKanjiStructureOverrides(char, root);

    const components = new Set<string>();
    for (const node of meaningfulChildren(tree)) {
      const identity = componentIdentity(node);
      if (!identity || identity.key === char) continue;
      components.add(identity.key);
      let bucket = componentBuckets.get(identity.key);
      if (!bucket) {
        bucket = { forms: new Set<string>(), chars: new Set<string>() };
        componentBuckets.set(identity.key, bucket);
      }
      bucket.forms.add(identity.form);
      bucket.chars.add(char);
    }
    componentsByChar.set(char, [...components]);

    const layout = kanjiLayout(tree);
    const symbol = layout?.symbol ?? '?';
    const label = layout?.label ?? UNKNOWN_LAYOUT_LABEL;
    layoutByChar.set(char, symbol);
    let layoutBucket = layoutBuckets.get(symbol);
    if (!layoutBucket) {
      layoutBucket = { label, chars: new Set<string>() };
      layoutBuckets.set(symbol, layoutBucket);
    }
    layoutBucket.chars.add(char);
  }

  const sortChars = (chars: Iterable<string>) =>
    [...chars].sort((a, b) => {
      const byEntry = compareEntries(entriesByChar.get(a), entriesByChar.get(b));
      return byEntry !== 0 ? byEntry : a.localeCompare(b, 'ja');
    });

  const componentGroups: KanjiComponentGroup[] = [...componentBuckets.entries()]
    .map(([component, bucket]) => ({
      component,
      forms: [...bucket.forms].sort((a, b) => {
        if (a === component) return -1;
        if (b === component) return 1;
        return a.localeCompare(b, 'ja');
      }),
      chars: sortChars(bucket.chars),
    }))
    .filter((group) => group.chars.length >= 2)
    .sort(
      (a, b) =>
        b.chars.length - a.chars.length || a.component.localeCompare(b.component, 'ja'),
    );

  const layoutGroups: KanjiLayoutGroup[] = [...layoutBuckets.entries()]
    .map(([symbol, bucket]) => ({
      symbol,
      label: bucket.label,
      chars: sortChars(bucket.chars),
    }))
    .filter((group) => group.chars.length >= 2)
    .sort((a, b) => {
      const aRank = LAYOUT_ORDER.indexOf(a.symbol);
      const bRank = LAYOUT_ORDER.indexOf(b.symbol);
      const rankA = aRank < 0 ? LAYOUT_ORDER.length : aRank;
      const rankB = bRank < 0 ? LAYOUT_ORDER.length : bRank;
      return rankA - rankB || b.chars.length - a.chars.length;
    });

  return { entriesByChar, componentGroups, layoutGroups, componentsByChar, layoutByChar };
}

/** Lấy vài từ vựng tiêu biểu trong DB thuộc các chữ của nhóm. */
export function collectGroupSampleWords(
  entriesByChar: Map<string, KanjiEntry>,
  chars: readonly string[],
  limit = 3,
): KanjiSampleWord[] {
  const out: KanjiSampleWord[] = [];
  const seen = new Set<string>();
  for (const char of chars) {
    const entry = entriesByChar.get(char);
    for (const vocab of entry?.vocabularies ?? []) {
      const word = vocab.word.trim();
      if (!word) continue;
      const id = `${word}|${vocab.reading}|${vocab.meaningVi}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        character: char,
        word,
        reading: vocab.reading,
        meaningVi: vocab.meaningVi,
      });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export function kanjiEntrySearchText(entry: KanjiEntry): string {
  return [
    entry.character,
    entry.hanViet,
    entry.onyomi,
    entry.kunyomi,
    entry.meaningVi,
    entry.meaningEn,
    entry.jlptLevel,
    entry.lesson?.jlptLevel,
    entry.lesson?.lessonNumber != null ? `bài ${entry.lesson.lessonNumber}` : '',
    ...(entry.vocabularies ?? []).flatMap((vocab) => [
      vocab.word,
      vocab.reading,
      vocab.meaningVi,
    ]),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}
