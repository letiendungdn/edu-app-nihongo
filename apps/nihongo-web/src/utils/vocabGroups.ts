import type { Lesson } from '../types/api';
import { groupLessons, isSupplementaryTopicLesson } from './lessonGroups';

/**
 * Các nhóm bài được gom thành một mục "tổng hợp" trên trang chọn bài từ vựng.
 * Dữ liệu gốc (từng bài, ngữ pháp, bài tập, vị trí từ) giữ nguyên; khi mở mục tổng hợp
 * client tải và gộp từ vựng của tất cả các bài trong nhóm.
 *
 * Ngoài 3 nhóm cố định bên dưới, mọi bài "Từ vựng bổ sung" có tiêu đề dạng
 * `Chủ đề (1/3)`, `Chủ đề (2/3)`, ... cùng chủ đề được tự động gom thành 1 nhóm
 * với khóa `split-<số bài đầu tiên>`.
 */
export type FixedVocabGroupKey =
  | 'SOUMATOME-N5'
  | 'SOUMATOME-N4'
  | 'SOUMATOME-N3'
  | 'SOUMATOME-N2'
  | 'n5-supplementary'
  | 'SHINKANZEN-N3'
  | 'SHINKANZEN-N2'
  | 'JLPT-N2'
  | 'JLPT-N1';

export type VocabGroupKey =
  | FixedVocabGroupKey
  | `split-${number}`
  | `grammar-supplement-${number}`
  | `pair-${number}`
  | `week-${number}`
  | `section-${string}`;

export type VocabGroupDef = {
  key: VocabGroupKey;
  label: string;
  matches: (lesson: Lesson) => boolean;
  /** Danh sách bài thành viên (với nhóm cố định thì không cần khai báo). */
  lessonNumbers?: number[];
};

const VOCAB_GROUPS: VocabGroupDef[] = [
  {
    key: 'SOUMATOME-N5',
    label: 'Sou Matome N5',
    matches: (lesson) => lesson.textbook === 'SOUMATOME' && lesson.jlptLevel === 'N5',
  },
  {
    key: 'SOUMATOME-N4',
    label: 'Sou Matome N4',
    matches: (lesson) => lesson.textbook === 'SOUMATOME' && lesson.jlptLevel === 'N4',
  },
  {
    key: 'SOUMATOME-N3',
    label: 'Sou Matome N3',
    matches: (lesson) => lesson.textbook === 'SOUMATOME' && lesson.jlptLevel === 'N3',
  },
  {
    key: 'SOUMATOME-N2',
    label: 'Sou Matome N2',
    matches: (lesson) => lesson.textbook === 'SOUMATOME' && lesson.jlptLevel === 'N2',
  },
  {
    key: 'n5-supplementary',
    label: 'JLPT N5 · Từ vựng bổ sung theo chủ đề',
    matches: (lesson) =>
      isSupplementaryTopicLesson(lesson.lessonNumber) &&
      (lesson.jlptLevel === 'N5' || !lesson.jlptLevel),
  },
  {
    key: 'SHINKANZEN-N3',
    label: 'Shinkanzen N3',
    matches: (lesson) => lesson.textbook === 'SHINKANZEN' && lesson.jlptLevel === 'N3',
  },
  {
    key: 'SHINKANZEN-N2',
    label: 'Shinkanzen N2',
    matches: (lesson) => lesson.textbook === 'SHINKANZEN' && lesson.jlptLevel === 'N2',
  },
  {
    key: 'JLPT-N2',
    label: 'JLPT N2',
    matches: (lesson) => lesson.lessonNumber >= 401 && lesson.lessonNumber <= 410,
  },
  {
    key: 'JLPT-N1',
    label: 'JLPT N1',
    matches: (lesson) => lesson.lessonNumber >= 501 && lesson.lessonNumber <= 509,
  },
];

const DYNAMIC_KEY_RE = /^(?:split|grammar-supplement|pair|week)-([1-9]\d*)$/;
const SECTION_KEY_RE = /^section-[A-Za-z0-9-]+$/;
const SPLIT_TITLE_RE = /^(.*?)\s*[（(]\s*\d+\s*\/\s*\d+\s*[）)]\s*$/;
const GRAMMAR_SUPPLEMENT_TITLE_RE = /^(.*?)\s*\(bài\s+\d+\)\s*$/i;
const PAIR_TITLE_RE = /^(.*?)\s*[（(]\s*\d+\s*[）)]\s*$/;
const WEEK_TITLE_RE = /^(.*?)\s*·\s*(Tuần\s+\d+)\s*·\s*Ngày\s+\d+/iu;

type DynamicGroupSeed = {
  prefix: 'split' | 'grammar-supplement' | 'pair' | 'week';
  base: string;
};

function dynamicGroupSeed(lesson: Lesson): DynamicGroupSeed | null {
  const title = lesson.title?.trim();
  if (!title) return null;

  if (isSupplementaryTopicLesson(lesson.lessonNumber)) {
    const match = title.match(SPLIT_TITLE_RE);
    const base = match?.[1]?.trim();
    if (base) return { prefix: 'split', base };
  }

  const supplementMatch = title.match(GRAMMAR_SUPPLEMENT_TITLE_RE);
  const supplementBase = supplementMatch?.[1]?.trim();
  if (supplementBase && /ngữ pháp bổ sung/i.test(supplementBase)) {
    return { prefix: 'grammar-supplement', base: supplementBase };
  }

  if (
    lesson.textbook === 'SHINKANZEN' &&
    lesson.jlptLevel === 'N4' &&
    /語彙/.test(title)
  ) {
    const pairMatch = title.match(PAIR_TITLE_RE);
    const pairBase = pairMatch?.[1]?.trim();
    if (pairBase) {
      return {
        prefix: 'pair',
        base: pairBase.replace(/(\s*·\s*)Phần\s+\d+\s*—\s*/u, '$1'),
      };
    }
  }

  if (lesson.textbook === 'SOUMATOME' && lesson.jlptLevel === 'N1') {
    const weekMatch = title.match(WEEK_TITLE_RE);
    if (weekMatch) {
      return {
        prefix: 'week',
        base: `${weekMatch[1].trim()} · ${weekMatch[2].trim()}`,
      };
    }
  }

  return null;
}

function buildDynamicGroups(lessons: Lesson[]): Map<string, VocabGroupDef> {
  const buckets = new Map<string, { seed: DynamicGroupSeed; members: Lesson[] }>();
  for (const lesson of lessons) {
    const seed = dynamicGroupSeed(lesson);
    if (!seed) continue;
    const bucketKey = `${seed.prefix}:${seed.base}`;
    const bucket = buckets.get(bucketKey);
    if (bucket) bucket.members.push(lesson);
    else buckets.set(bucketKey, { seed, members: [lesson] });
  }

  const groups = new Map<string, VocabGroupDef>();
  for (const { seed, members } of buckets.values()) {
    if (members.length < 2) continue;
    const lessonNumbers = members
      .map((lesson) => lesson.lessonNumber)
      .sort((a, b) => a - b);
    const first = lessonNumbers[0];
    const key = `${seed.prefix}-${first}` as VocabGroupKey;
    groups.set(key, {
      key,
      label: seed.base,
      lessonNumbers,
      matches: (lesson) => lessonNumbers.includes(lesson.lessonNumber),
    });
  }
  return groups;
}

export function parseVocabGroupKey(raw: string | null | undefined): VocabGroupKey | undefined {
  if (!raw) return undefined;
  if (VOCAB_GROUPS.some((group) => group.key === raw)) return raw as VocabGroupKey;
  if (DYNAMIC_KEY_RE.test(raw) || SECTION_KEY_RE.test(raw)) {
    return raw as VocabGroupKey;
  }
  return undefined;
}

function buildSectionGroup(
  key: string,
  lessons: Lesson[],
): VocabGroupDef | undefined {
  const sectionKey = key.slice('section-'.length);
  const section = groupLessons(lessons).find((group) => group.key === sectionKey);
  if (!section) return undefined;
  const lessonNumbers = new Set(section.items.map((lesson) => lesson.lessonNumber));
  return {
    key: key as VocabGroupKey,
    label: section.label,
    matches: (lesson) => lessonNumbers.has(lesson.lessonNumber),
  };
}

export function getVocabGroupDef(key: string | null | undefined): VocabGroupDef | undefined {
  return key ? VOCAB_GROUPS.find((group) => group.key === key) : undefined;
}

export function resolveVocabGroupDef(
  key: string | null | undefined,
  lessons: Lesson[],
): VocabGroupDef | undefined {
  const fixed = getVocabGroupDef(key);
  if (fixed) return fixed;
  const parsed = parseVocabGroupKey(key);
  if (!parsed) return undefined;
  if (SECTION_KEY_RE.test(parsed)) return buildSectionGroup(parsed, lessons);
  if (!DYNAMIC_KEY_RE.test(parsed)) return undefined;
  return buildDynamicGroups(lessons).get(parsed);
}

/**
 * Nhóm gom theo tiêu đề dạng `(1/3)`, `(2/3)`… của một bài cụ thể.
 * Dùng để gom thẻ bài lẻ trong danh sách mà không gom cả nhóm cấp độ.
 */
export function getLessonVocabGroupDef(
  lessonNumber: number,
  lessons: Lesson[],
): VocabGroupDef | undefined {
  for (const group of buildDynamicGroups(lessons).values()) {
    if (group.lessonNumbers?.includes(lessonNumber)) return group;
  }
  return undefined;
}

/** Nhóm cố định (Sou Matome, Shinkanzen, JLPT N2…) chứa bài này, nếu có. */
export function getFixedVocabGroupDefForLesson(
  lesson: Lesson,
): VocabGroupDef | undefined {
  return VOCAB_GROUPS.find((group) => group.matches(lesson));
}

export function groupLessonsForVocabGroup(
  key: string | null | undefined,
  lessons: Lesson[],
): Lesson[] {
  const def = resolveVocabGroupDef(key, lessons);
  if (!def) return [];
  return lessons.filter(def.matches).sort((a, b) => a.lessonNumber - b.lessonNumber);
}

export function vocabGroupLabel(
  key: string | null | undefined,
  lessons?: Lesson[],
): string | undefined {
  const fixed = getVocabGroupDef(key);
  if (fixed) return fixed.label;
  if (!key || !lessons) return undefined;
  return resolveVocabGroupDef(key, lessons)?.label;
}

export function vocabToolHref(
  path: '/vocab' | '/vocab/list' | '/vocab/picture',
  lessonNumber?: number,
  groupKey?: string | null,
): string {
  if (groupKey) return `${path}?group=${encodeURIComponent(groupKey)}`;
  return `${path}?lesson=${lessonNumber ?? 1}`;
}
