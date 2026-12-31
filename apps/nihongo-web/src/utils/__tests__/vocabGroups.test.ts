import { describe, expect, it } from 'vitest';
import type { Lesson } from '../../types/api';
import {
  getLessonVocabGroupDef,
  groupLessonsForVocabGroup,
  parseVocabGroupKey,
  vocabGroupLabel,
  vocabToolHref,
} from '../vocabGroups';

const lesson = (
  lessonNumber: number,
  jlptLevel: string | null,
  textbook: string | null = null,
  title = `Bài ${lessonNumber}`,
): Lesson => ({
  id: lessonNumber,
  lessonNumber,
  title,
  jlptLevel,
  textbook,
});

const splitLessons = [
  lesson(55011, 'N5', null, 'N5 · Từ vựng bổ sung · Chủ đề A'),
  lesson(55201, 'N5', null, 'N5 · Từ vựng bổ sung · Chủ đề B'),
  lesson(53012, 'N3', null, 'N3 · Từ vựng bổ sung · Con người & quan hệ (2/2)'),
  lesson(53011, 'N3', null, 'N3 · Từ vựng bổ sung · Con người & quan hệ (1/2)'),
  lesson(53021, 'N3', null, 'N3 · Từ vựng bổ sung · Cơ thể & sức khỏe'),
  lesson(52051, 'N2', null, 'N2 · Từ vựng bổ sung · Công việc & kinh tế (1/3)'),
  lesson(52052, 'N2', null, 'N2 · Từ vựng bổ sung · Công việc & kinh tế (2/3)'),
  lesson(52053, 'N2', null, 'N2 · Từ vựng bổ sung · Công việc & kinh tế (3/3)'),
  lesson(51031, 'N1', null, 'N1 · Từ vựng bổ sung · Cảm xúc & tính cách (1/4)'),
  lesson(51032, 'N1', null, 'N1 · Từ vựng bổ sung · Cảm xúc & tính cách (2/4)'),
  lesson(51033, 'N1', null, 'N1 · Từ vựng bổ sung · Cảm xúc & tính cách (3/4)'),
  lesson(51034, 'N1', null, 'N1 · Từ vựng bổ sung · Cảm xúc & tính cách (4/4)'),
  lesson(315, 'N3', null, 'N3 · Ngữ pháp bổ sung (bài 4)'),
  lesson(312, 'N3', null, 'N3 · Ngữ pháp bổ sung (bài 1)'),
  lesson(313, 'N3', null, 'N3 · Ngữ pháp bổ sung (bài 2)'),
  lesson(314, 'N3', null, 'N3 · Ngữ pháp bổ sung (bài 3)'),
  lesson(316, 'N3', null, 'N3 · Ngữ pháp bổ sung (bài 5)'),
  lesson(301, 'N3', null, 'N3 · Bài 1 — Nguyên nhân, điều kiện, mục đích'),
];

describe('vocabGroups', () => {
  it('gom các nhóm cố định Sou Matome N5/N4 và bổ sung N5', () => {
    const lessons = [
      lesson(55011, 'N5'),
      lesson(55201, 'N5'),
      lesson(54011, 'N4'),
      lesson(23101, 'N3', 'SOUMATOME'),
      lesson(22101, 'N2', 'SOUMATOME'),
      lesson(25101, 'N5', 'SOUMATOME'),
      lesson(25201, 'N4', 'SOUMATOME'),
      lesson(24101, 'N4', 'SOUMATOME'),
      lesson(31101, 'N3', 'SHINKANZEN'),
      lesson(32101, 'N2', 'SHINKANZEN'),
      lesson(1, 'N5', 'MINNA'),
      lesson(401, 'N2', null, 'N2 · Bài 1 — Thời điểm, đồng thời, ngay khi'),
      lesson(405, 'N2', null, 'N2 · Bài 5 — Bổ sung, hệ quả, cảm thán'),
      lesson(410, 'N2', null, 'N2 · Bài 10 — Phân loại, đặc trưng'),
      lesson(411, 'N2'),
      lesson(501, 'N1', null, 'N1 · Bài 1 — Nhấn mạnh & sắc thái văn viết'),
      lesson(505, 'N1', null, 'N1 · Bài 5 — Kinh tế, bồi thường'),
      lesson(509, 'N1', null, 'N1 · Bài 9 — Vật chất, tính chất trừu tượng'),
      lesson(510, 'N1'),
    ];

    expect(
      groupLessonsForVocabGroup('SOUMATOME-N5', lessons).map((l) => l.lessonNumber),
    ).toEqual([25101]);
    expect(
      groupLessonsForVocabGroup('SOUMATOME-N4', lessons).map((l) => l.lessonNumber),
    ).toEqual([24101, 25201]);
    expect(
      groupLessonsForVocabGroup('SOUMATOME-N3', lessons).map((l) => l.lessonNumber),
    ).toEqual([23101]);
    expect(
      groupLessonsForVocabGroup('SOUMATOME-N2', lessons).map((l) => l.lessonNumber),
    ).toEqual([22101]);
    expect(
      groupLessonsForVocabGroup('SHINKANZEN-N3', lessons).map((l) => l.lessonNumber),
    ).toEqual([31101]);
    expect(
      groupLessonsForVocabGroup('SHINKANZEN-N2', lessons).map((l) => l.lessonNumber),
    ).toEqual([32101]);
    expect(
      groupLessonsForVocabGroup('n5-supplementary', lessons).map((l) => l.lessonNumber),
    ).toEqual([55011, 55201]);
    expect(vocabGroupLabel('n5-supplementary')).toBe(
      'JLPT N5 · Từ vựng bổ sung theo chủ đề',
    );
    expect(vocabGroupLabel('SOUMATOME-N3')).toBe('Sou Matome N3');
    expect(vocabGroupLabel('SOUMATOME-N2')).toBe('Sou Matome N2');
    expect(vocabGroupLabel('SHINKANZEN-N3')).toBe('Shinkanzen N3');
    expect(vocabGroupLabel('SHINKANZEN-N2')).toBe('Shinkanzen N2');
    expect(
      groupLessonsForVocabGroup('JLPT-N2', lessons).map((l) => l.lessonNumber),
    ).toEqual([401, 405, 410]);
    expect(vocabGroupLabel('JLPT-N2')).toBe('JLPT N2');
    expect(
      groupLessonsForVocabGroup('JLPT-N1', lessons).map((l) => l.lessonNumber),
    ).toEqual([501, 505, 509]);
    expect(vocabGroupLabel('JLPT-N1')).toBe('JLPT N1');
  });

  it('tự động gom mọi phần (1/n), (2/n)… cùng chủ đề thành 1 nhóm', () => {
    expect(
      groupLessonsForVocabGroup('split-53011', splitLessons).map((l) => l.lessonNumber),
    ).toEqual([53011, 53012]);
    expect(
      groupLessonsForVocabGroup('split-52051', splitLessons).map((l) => l.lessonNumber),
    ).toEqual([52051, 52052, 52053]);
    expect(
      groupLessonsForVocabGroup('split-51031', splitLessons).map((l) => l.lessonNumber),
    ).toEqual([51031, 51032, 51033, 51034]);

    expect(getLessonVocabGroupDef(53011, splitLessons)?.key).toBe('split-53011');
    expect(getLessonVocabGroupDef(53012, splitLessons)?.key).toBe('split-53011');
    expect(getLessonVocabGroupDef(52053, splitLessons)?.key).toBe('split-52051');
    expect(getLessonVocabGroupDef(51034, splitLessons)?.key).toBe('split-51031');
    expect(getLessonVocabGroupDef(53021, splitLessons)).toBeUndefined();
    expect(getLessonVocabGroupDef(55011, splitLessons)).toBeUndefined();

    expect(vocabGroupLabel('split-53011', splitLessons)).toBe(
      'N3 · Từ vựng bổ sung · Con người & quan hệ',
    );
    expect(vocabGroupLabel('split-52051', splitLessons)).toBe(
      'N2 · Từ vựng bổ sung · Công việc & kinh tế',
    );
  });

  it('gom các bài Ngữ pháp bổ sung (bài 1..n) cùng cấp thành 1 nhóm', () => {
    expect(
      groupLessonsForVocabGroup('grammar-supplement-312', splitLessons).map(
        (l) => l.lessonNumber,
      ),
    ).toEqual([312, 313, 314, 315, 316]);
    expect(getLessonVocabGroupDef(312, splitLessons)?.key).toBe(
      'grammar-supplement-312',
    );
    expect(getLessonVocabGroupDef(316, splitLessons)?.key).toBe(
      'grammar-supplement-312',
    );
    expect(getLessonVocabGroupDef(301, splitLessons)).toBeUndefined();
    expect(vocabGroupLabel('grammar-supplement-312', splitLessons)).toBe(
      'N3 · Ngữ pháp bổ sung',
    );
  });

  it('nhận key hợp lệ và tạo href tổng hợp', () => {
    expect(parseVocabGroupKey('SOUMATOME-N5')).toBe('SOUMATOME-N5');
    expect(parseVocabGroupKey('JLPT-N2')).toBe('JLPT-N2');
    expect(parseVocabGroupKey('JLPT-N1')).toBe('JLPT-N1');
    expect(parseVocabGroupKey('split-53011')).toBe('split-53011');
    expect(parseVocabGroupKey('grammar-supplement-312')).toBe('grammar-supplement-312');
    expect(parseVocabGroupKey('split-0')).toBeUndefined();
    expect(parseVocabGroupKey('grammar-supplement-0')).toBeUndefined();
    expect(parseVocabGroupKey('invalid')).toBeUndefined();
    expect(parseVocabGroupKey(null)).toBeUndefined();
    expect(vocabToolHref('/vocab/list', undefined, 'SOUMATOME-N4')).toBe(
      '/vocab/list?group=SOUMATOME-N4',
    );
    expect(vocabToolHref('/vocab', 25101)).toBe('/vocab?lesson=25101');
  });
});
