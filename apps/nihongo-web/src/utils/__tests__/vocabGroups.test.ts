import { describe, expect, it } from 'vitest';
import type { Lesson } from '../../types/api';
import {
  groupLessonsForVocabGroup,
  parseVocabGroupKey,
  vocabGroupLabel,
  vocabToolHref,
} from '../vocabGroups';

const lesson = (
  lessonNumber: number,
  jlptLevel: string | null,
  textbook: string | null = null,
): Lesson => ({
  id: lessonNumber,
  lessonNumber,
  title: `Bài ${lessonNumber}`,
  jlptLevel,
  textbook,
});

describe('vocabGroups', () => {
  it('gom các bài Sou Matome N5/N4 và bổ sung N5 theo đúng nhóm', () => {
    const lessons = [
      lesson(55011, 'N5'),
      lesson(55201, 'N5'),
      lesson(54011, 'N4'),
      lesson(23101, 'N3', 'SOUMATOME'),
      lesson(25101, 'N5', 'SOUMATOME'),
      lesson(25201, 'N4', 'SOUMATOME'),
      lesson(24101, 'N4', 'SOUMATOME'),
      lesson(1, 'N5', 'MINNA'),
      lesson(53011, 'N3'),
    ];

    expect(
      groupLessonsForVocabGroup('SOUMATOME-N5', lessons).map((l) => l.lessonNumber),
    ).toEqual([25101]);
    expect(
      groupLessonsForVocabGroup('SOUMATOME-N4', lessons).map((l) => l.lessonNumber),
    ).toEqual([24101, 25201]);
    expect(
      groupLessonsForVocabGroup('n5-supplementary', lessons).map((l) => l.lessonNumber),
    ).toEqual([55011, 55201]);
  });

  it('nhận key hợp lệ và tạo href tổng hợp', () => {
    expect(parseVocabGroupKey('SOUMATOME-N5')).toBe('SOUMATOME-N5');
    expect(parseVocabGroupKey('invalid')).toBeUndefined();
    expect(parseVocabGroupKey(null)).toBeUndefined();
    expect(vocabGroupLabel('n5-supplementary')).toBe(
      'JLPT N5 · Từ vựng bổ sung theo chủ đề',
    );
    expect(vocabToolHref('/vocab/list', undefined, 'SOUMATOME-N4')).toBe(
      '/vocab/list?group=SOUMATOME-N4',
    );
    expect(vocabToolHref('/vocab', 25101)).toBe('/vocab?lesson=25101');
  });
});
