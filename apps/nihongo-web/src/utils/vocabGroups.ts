import type { Lesson } from '../types/api';
import { isSupplementaryTopicLesson } from './lessonGroups';

/**
 * Các nhóm bài được gom thành một mục "tổng hợp" trên trang chọn bài từ vựng.
 * Dữ liệu gốc (từng bài, ngữ pháp, bài tập, vị trí từ) giữ nguyên; khi mở mục tổng hợp
 * client tải và gộp từ vựng của tất cả các bài trong nhóm.
 */
export type VocabGroupKey = 'SOUMATOME-N5' | 'SOUMATOME-N4' | 'n5-supplementary';

type VocabGroupDef = {
  key: VocabGroupKey;
  label: string;
  matches: (lesson: Lesson) => boolean;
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
    key: 'n5-supplementary',
    label: 'JLPT N5 · Từ vựng bổ sung theo chủ đề',
    matches: (lesson) =>
      isSupplementaryTopicLesson(lesson.lessonNumber) &&
      (lesson.jlptLevel === 'N5' || !lesson.jlptLevel),
  },
];

export function parseVocabGroupKey(raw: string | null | undefined): VocabGroupKey | undefined {
  if (!raw) return undefined;
  return VOCAB_GROUPS.some((group) => group.key === raw) ? (raw as VocabGroupKey) : undefined;
}

export function getVocabGroupDef(key: string | null | undefined): VocabGroupDef | undefined {
  return key ? VOCAB_GROUPS.find((group) => group.key === key) : undefined;
}

export function groupLessonsForVocabGroup(
  key: string | null | undefined,
  lessons: Lesson[],
): Lesson[] {
  const def = getVocabGroupDef(key);
  if (!def) return [];
  return lessons.filter(def.matches).sort((a, b) => a.lessonNumber - b.lessonNumber);
}

export function vocabGroupLabel(key: string | null | undefined): string | undefined {
  return getVocabGroupDef(key)?.label;
}

export function vocabToolHref(
  path: '/vocab' | '/vocab/list' | '/vocab/picture',
  lessonNumber?: number,
  groupKey?: string | null,
): string {
  if (groupKey) return `${path}?group=${encodeURIComponent(groupKey)}`;
  return `${path}?lesson=${lessonNumber ?? 1}`;
}
