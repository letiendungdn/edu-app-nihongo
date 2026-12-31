import type { Lesson } from '../types/api';
import { isSupplementaryTopicLesson } from './lessonGroups';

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
  | 'SHINKANZEN-N2';

export type VocabGroupKey = FixedVocabGroupKey | `split-${number}`;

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
];

const SPLIT_KEY_RE = /^split-([1-9]\d*)$/;
const SPLIT_TITLE_RE = /^(.*?)\s*[（(]\s*\d+\s*\/\s*\d+\s*[）)]\s*$/;

function splitBaseTitle(title: string | null | undefined): string | null {
  if (!title) return null;
  const match = title.trim().match(SPLIT_TITLE_RE);
  const base = match?.[1]?.trim();
  return base ? base : null;
}

function buildSplitGroups(lessons: Lesson[]): Map<string, VocabGroupDef> {
  const byBase = new Map<string, Lesson[]>();
  for (const lesson of lessons) {
    if (!isSupplementaryTopicLesson(lesson.lessonNumber)) continue;
    const base = splitBaseTitle(lesson.title);
    if (!base) continue;
    const members = byBase.get(base);
    if (members) members.push(lesson);
    else byBase.set(base, [lesson]);
  }

  const groups = new Map<string, VocabGroupDef>();
  for (const [base, members] of byBase) {
    if (members.length < 2) continue;
    const lessonNumbers = members
      .map((lesson) => lesson.lessonNumber)
      .sort((a, b) => a - b);
    const first = lessonNumbers[0];
    const key = `split-${first}` as VocabGroupKey;
    groups.set(key, {
      key,
      label: base,
      lessonNumbers,
      matches: (lesson) => lessonNumbers.includes(lesson.lessonNumber),
    });
  }
  return groups;
}

export function parseVocabGroupKey(raw: string | null | undefined): VocabGroupKey | undefined {
  if (!raw) return undefined;
  if (VOCAB_GROUPS.some((group) => group.key === raw)) return raw as VocabGroupKey;
  if (SPLIT_KEY_RE.test(raw)) return raw as VocabGroupKey;
  return undefined;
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
  if (!parsed || !SPLIT_KEY_RE.test(parsed)) return undefined;
  return buildSplitGroups(lessons).get(parsed);
}

/**
 * Nhóm gom theo tiêu đề dạng `(1/3)`, `(2/3)`… của một bài cụ thể.
 * Dùng để gom thẻ bài lẻ trong danh sách mà không gom cả nhóm cấp độ.
 */
export function getLessonVocabGroupDef(
  lessonNumber: number,
  lessons: Lesson[],
): VocabGroupDef | undefined {
  for (const group of buildSplitGroups(lessons).values()) {
    if (group.lessonNumbers?.includes(lessonNumber)) return group;
  }
  return undefined;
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
