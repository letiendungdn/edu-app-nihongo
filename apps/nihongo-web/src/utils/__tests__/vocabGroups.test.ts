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
  it('gom các nhóm cố định Sou Matome N5/N4/N3/N2', () => {
    const lessons = [
      lesson(55011, 'N5'),
      lesson(55201, 'N5'),
      lesson(54011, 'N4'),
      lesson(23101, 'N3', 'SOUMATOME'),
      lesson(22101, 'N2', 'SOUMATOME'),
      lesson(25101, 'N5', 'SOUMATOME'),
      lesson(25201, 'N4', 'SOUMATOME'),
      lesson(24101, 'N4', 'SOUMATOME'),
      lesson(1, 'N5', 'MINNA'),
      lesson(401, 'N2', null, 'N2 · Bài 1 — Thời điểm, đồng thời, ngay khi'),
      lesson(501, 'N1', null, 'N1 · Bài 1 — Nhấn mạnh & sắc thái văn viết'),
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
    expect(vocabGroupLabel('SOUMATOME-N3')).toBe('Sou Matome N3');
    expect(vocabGroupLabel('SOUMATOME-N2')).toBe('Sou Matome N2');
    expect(getLessonVocabGroupDef(401, lessons)).toBeUndefined();
    expect(getLessonVocabGroupDef(501, lessons)).toBeUndefined();
    expect(getLessonVocabGroupDef(55011, lessons)).toBeUndefined();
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

  it('gom từng cặp Shinkanzen 語彙 (1)/(2) cùng chủ đề thành 1 nhóm', () => {
    const shinkanzen = [
      lesson(
        34202,
        'N4',
        'SHINKANZEN',
        'Shinkanzen N4 · 語彙 · Phần 2 — Sức khỏe & cơ thể（体と健康） (2)',
      ),
      lesson(
        34201,
        'N4',
        'SHINKANZEN',
        'Shinkanzen N4 · 語彙 · Phần 1 — Sức khỏe & cơ thể（体と健康） (1)',
      ),
      lesson(
        34204,
        'N4',
        'SHINKANZEN',
        'Shinkanzen N4 · 語彙 · Phần 4 — Công việc & xã hội（仕事と社会） (2)',
      ),
      lesson(
        34203,
        'N4',
        'SHINKANZEN',
        'Shinkanzen N4 · 語彙 · Phần 3 — Công việc & xã hội（仕事と社会） (1)',
      ),
      lesson(
        33202,
        'N3',
        'SHINKANZEN',
        'Shinkanzen N3 · 語彙 · Phần 2 — Con người & tính cách（人と性格） (2)',
      ),
      lesson(
        33201,
        'N3',
        'SHINKANZEN',
        'Shinkanzen N3 · 語彙 · Phần 1 — Con người & tính cách（人と性格） (1)',
      ),
      lesson(
        32202,
        'N2',
        'SHINKANZEN',
        'Shinkanzen N2 · 語彙 · Phần 2 — Kinh tế & tài chính（経済と金融） (2)',
      ),
      lesson(
        32201,
        'N2',
        'SHINKANZEN',
        'Shinkanzen N2 · 語彙 · Phần 1 — Kinh tế & tài chính（経済と金融） (1)',
      ),
      lesson(
        34108,
        'N4',
        'SHINKANZEN',
        'Shinkanzen N4 · 文法 · Phần 8 — Trạng thái, mức độ & mục đích (1)',
      ),
    ];

    expect(
      groupLessonsForVocabGroup('pair-34201', shinkanzen).map((l) => l.lessonNumber),
    ).toEqual([34201, 34202]);
    expect(
      groupLessonsForVocabGroup('pair-34203', shinkanzen).map((l) => l.lessonNumber),
    ).toEqual([34203, 34204]);
    expect(
      groupLessonsForVocabGroup('pair-33201', shinkanzen).map((l) => l.lessonNumber),
    ).toEqual([33201, 33202]);
    expect(
      groupLessonsForVocabGroup('pair-32201', shinkanzen).map((l) => l.lessonNumber),
    ).toEqual([32201, 32202]);
    expect(getLessonVocabGroupDef(34201, shinkanzen)?.key).toBe('pair-34201');
    expect(getLessonVocabGroupDef(34203, shinkanzen)?.key).toBe('pair-34203');
    expect(getLessonVocabGroupDef(33201, shinkanzen)?.key).toBe('pair-33201');
    expect(getLessonVocabGroupDef(32202, shinkanzen)?.key).toBe('pair-32201');
    expect(getLessonVocabGroupDef(34108, shinkanzen)).toBeUndefined();
    expect(vocabGroupLabel('pair-34201', shinkanzen)).toBe(
      'Shinkanzen N4 · 語彙 · Sức khỏe & cơ thể（体と健康）',
    );
    expect(vocabGroupLabel('pair-33201', shinkanzen)).toBe(
      'Shinkanzen N3 · 語彙 · Con người & tính cách（人と性格）',
    );
    expect(vocabGroupLabel('pair-32201', shinkanzen)).toBe(
      'Shinkanzen N2 · 語彙 · Kinh tế & tài chính（経済と金融）',
    );
  });

  it('gom Sou Matome N1 theo từng tuần thành 1 nhóm', () => {
    const soumatomeN1 = [
      lesson(
        21102,
        'N1',
        'SOUMATOME',
        'Sou Matome N1 · Tuần 1 · Ngày 2 — 〜そばから · 〜を皮切りに',
      ),
      lesson(
        21101,
        'N1',
        'SOUMATOME',
        'Sou Matome N1 · Tuần 1 · Ngày 1 — 〜や否や／〜や · 〜が早いか',
      ),
      lesson(
        21201,
        'N1',
        'SOUMATOME',
        'Sou Matome N1 · Tuần 2 · Ngày 1 — 〜をもって · 〜に即して',
      ),
      lesson(
        21202,
        'N1',
        'SOUMATOME',
        'Sou Matome N1 · Tuần 2 · Ngày 2 — 〜にかかわる · 〜を除いて（は）',
      ),
    ];

    expect(
      groupLessonsForVocabGroup('week-21101', soumatomeN1).map((l) => l.lessonNumber),
    ).toEqual([21101, 21102]);
    expect(
      groupLessonsForVocabGroup('week-21201', soumatomeN1).map((l) => l.lessonNumber),
    ).toEqual([21201, 21202]);
    expect(getLessonVocabGroupDef(21101, soumatomeN1)?.key).toBe('week-21101');
    expect(getLessonVocabGroupDef(21202, soumatomeN1)?.key).toBe('week-21201');
    expect(vocabGroupLabel('week-21101', soumatomeN1)).toBe(
      'Sou Matome N1 · Tuần 1',
    );
  });

  it('gom tất cả bài trong một nhóm theo section-<khóa nhóm>', () => {
    const lessons = [
      lesson(1, 'N5', 'MINNA'),
      lesson(2, 'N5', 'MINNA'),
      lesson(
        21101,
        'N1',
        'SOUMATOME',
        'Sou Matome N1 · Tuần 1 · Ngày 1 — 〜や否や／〜や · 〜が早いか',
      ),
      lesson(
        21102,
        'N1',
        'SOUMATOME',
        'Sou Matome N1 · Tuần 1 · Ngày 2 — 〜そばから · 〜を皮切りに',
      ),
    ];

    expect(
      groupLessonsForVocabGroup('section-MINNA-TEST', lessons),
    ).toEqual([]);
    expect(
      groupLessonsForVocabGroup('section-minna', lessons).map((l) => l.lessonNumber),
    ).toEqual([1, 2]);
    expect(
      groupLessonsForVocabGroup('section-SOUMATOME-N1', lessons).map(
        (l) => l.lessonNumber,
      ),
    ).toEqual([21101, 21102]);
    expect(vocabGroupLabel('section-SOUMATOME-N1', lessons)).toBe('Sou Matome N1');
    expect(parseVocabGroupKey('section-SOUMATOME-N1')).toBe('section-SOUMATOME-N1');
    expect(parseVocabGroupKey('section-')).toBeUndefined();
  });

  it('nhận key hợp lệ và tạo href tổng hợp', () => {
    expect(parseVocabGroupKey('SOUMATOME-N5')).toBe('SOUMATOME-N5');
    expect(parseVocabGroupKey('JLPT-N2')).toBeUndefined();
    expect(parseVocabGroupKey('JLPT-N1')).toBeUndefined();
    expect(parseVocabGroupKey('n5-supplementary')).toBeUndefined();
    expect(parseVocabGroupKey('SHINKANZEN-N3')).toBeUndefined();
    expect(parseVocabGroupKey('SHINKANZEN-N2')).toBeUndefined();
    expect(parseVocabGroupKey('split-53011')).toBe('split-53011');
    expect(parseVocabGroupKey('grammar-supplement-312')).toBe('grammar-supplement-312');
    expect(parseVocabGroupKey('pair-34201')).toBe('pair-34201');
    expect(parseVocabGroupKey('week-21101')).toBe('week-21101');
    expect(parseVocabGroupKey('split-0')).toBeUndefined();
    expect(parseVocabGroupKey('grammar-supplement-0')).toBeUndefined();
    expect(parseVocabGroupKey('pair-0')).toBeUndefined();
    expect(parseVocabGroupKey('week-0')).toBeUndefined();
    expect(parseVocabGroupKey('invalid')).toBeUndefined();
    expect(parseVocabGroupKey(null)).toBeUndefined();
    expect(vocabToolHref('/vocab/list', undefined, 'SOUMATOME-N4')).toBe(
      '/vocab/list?group=SOUMATOME-N4',
    );
    expect(vocabToolHref('/vocab', 25101)).toBe('/vocab?lesson=25101');
  });
});
