import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Lesson } from '../types/api';

const lesson = (
  lessonNumber: number,
  jlptLevel: string,
  textbook: string | null,
  vocabularies: number,
  title = `Bài ${lessonNumber}`,
): Lesson => ({
  id: lessonNumber,
  lessonNumber,
  title,
  jlptLevel,
  textbook,
  _count: { vocabularies, grammars: 0, exercises: 0 },
});

const soumatomeN5 = [
  lesson(25101, 'N5', 'SOUMATOME', 10),
  lesson(25102, 'N5', 'SOUMATOME', 10),
];
const soumatomeN4 = [
  lesson(24101, 'N4', 'SOUMATOME', 10),
  lesson(24201, 'N4', 'SOUMATOME', 10),
];
const soumatomeN3 = [
  lesson(23101, 'N3', 'SOUMATOME', 10),
  lesson(23102, 'N3', 'SOUMATOME', 10),
];
const soumatomeN1 = [
  lesson(
    21101,
    'N1',
    'SOUMATOME',
    10,
    'Sou Matome N1 · Tuần 1 · Ngày 1 — 〜や否や／〜や · 〜が早いか',
  ),
  lesson(
    21102,
    'N1',
    'SOUMATOME',
    10,
    'Sou Matome N1 · Tuần 1 · Ngày 2 — 〜そばから · 〜を皮切りに',
  ),
  lesson(
    21201,
    'N1',
    'SOUMATOME',
    10,
    'Sou Matome N1 · Tuần 2 · Ngày 1 — 〜をもって · 〜に即して',
  ),
  lesson(
    21202,
    'N1',
    'SOUMATOME',
    10,
    'Sou Matome N1 · Tuần 2 · Ngày 2 — 〜にかかわる · 〜を除いて（は）',
  ),
];
const soumatomeN2 = [
  lesson(22101, 'N2', 'SOUMATOME', 10),
  lesson(22102, 'N2', 'SOUMATOME', 10),
];
const shinkanzenN4 = [
  lesson(
    34201,
    'N4',
    'SHINKANZEN',
    40,
    'Shinkanzen N4 · 語彙 · Phần 1 — Sức khỏe & cơ thể（体と健康） (1)',
  ),
  lesson(
    34202,
    'N4',
    'SHINKANZEN',
    20,
    'Shinkanzen N4 · 語彙 · Phần 2 — Sức khỏe & cơ thể（体と健康） (2)',
  ),
  lesson(
    34203,
    'N4',
    'SHINKANZEN',
    40,
    'Shinkanzen N4 · 語彙 · Phần 3 — Công việc & xã hội（仕事と社会） (1)',
  ),
  lesson(
    34204,
    'N4',
    'SHINKANZEN',
    20,
    'Shinkanzen N4 · 語彙 · Phần 4 — Công việc & xã hội（仕事と社会） (2)',
  ),
];
const shinkanzenN3 = [
  lesson(
    33201,
    'N3',
    'SHINKANZEN',
    40,
    'Shinkanzen N3 · 語彙 · Phần 1 — Con người & tính cách（人と性格） (1)',
  ),
  lesson(
    33202,
    'N3',
    'SHINKANZEN',
    20,
    'Shinkanzen N3 · 語彙 · Phần 2 — Con người & tính cách（人と性格） (2)',
  ),
];
const shinkanzenN2 = [
  lesson(
    32201,
    'N2',
    'SHINKANZEN',
    40,
    'Shinkanzen N2 · 語彙 · Phần 1 — Kinh tế & tài chính（経済と金融） (1)',
  ),
  lesson(
    32202,
    'N2',
    'SHINKANZEN',
    20,
    'Shinkanzen N2 · 語彙 · Phần 2 — Kinh tế & tài chính（経済と金融） (2)',
  ),
];
const n5Supplementary = [
  lesson(55011, 'N5', null, 33, 'N5 · Từ vựng bổ sung · Chủ đề A'),
  lesson(55091, 'N5', null, 38, 'N5 · Từ vựng bổ sung · Chủ đề B'),
];
const splitSupplementary = [
  lesson(53011, 'N3', null, 36, 'N3 · Từ vựng bổ sung · Con người & quan hệ (1/2)'),
  lesson(53012, 'N3', null, 36, 'N3 · Từ vựng bổ sung · Con người & quan hệ (2/2)'),
  lesson(53021, 'N3', null, 51, 'N3 · Từ vựng bổ sung · Cơ thể & sức khỏe'),
  lesson(52031, 'N2', null, 34, 'N2 · Từ vựng bổ sung · Cảm xúc & tính cách (1/2)'),
  lesson(52032, 'N2', null, 34, 'N2 · Từ vựng bổ sung · Cảm xúc & tính cách (2/2)'),
  lesson(52041, 'N2', null, 50, 'N2 · Từ vựng bổ sung · Suy nghĩ & giao tiếp'),
  lesson(52051, 'N2', null, 44, 'N2 · Từ vựng bổ sung · Công việc & kinh tế (1/3)'),
  lesson(52052, 'N2', null, 43, 'N2 · Từ vựng bổ sung · Công việc & kinh tế (2/3)'),
  lesson(52053, 'N2', null, 44, 'N2 · Từ vựng bổ sung · Công việc & kinh tế (3/3)'),
  lesson(51031, 'N1', null, 10, 'N1 · Từ vựng bổ sung · Cảm xúc & tính cách (1/4)'),
  lesson(51032, 'N1', null, 10, 'N1 · Từ vựng bổ sung · Cảm xúc & tính cách (2/4)'),
  lesson(51033, 'N1', null, 10, 'N1 · Từ vựng bổ sung · Cảm xúc & tính cách (3/4)'),
  lesson(51034, 'N1', null, 10, 'N1 · Từ vựng bổ sung · Cảm xúc & tính cách (4/4)'),
  lesson(51041, 'N1', null, 20, 'N1 · Từ vựng bổ sung · Suy nghĩ & giao tiếp'),
  lesson(301, 'N3', null, 40, 'N3 · Bài 1 — Nguyên nhân, điều kiện, mục đích'),
  lesson(312, 'N3', null, 17, 'N3 · Ngữ pháp bổ sung (bài 1)'),
  lesson(313, 'N3', null, 16, 'N3 · Ngữ pháp bổ sung (bài 2)'),
  lesson(314, 'N3', null, 17, 'N3 · Ngữ pháp bổ sung (bài 3)'),
  lesson(315, 'N3', null, 17, 'N3 · Ngữ pháp bổ sung (bài 4)'),
  lesson(316, 'N3', null, 17, 'N3 · Ngữ pháp bổ sung (bài 5)'),
];
const jlptN2 = [
  lesson(401, 'N2', null, 30, 'N2 · Bài 1 — Thời điểm, đồng thời, ngay khi'),
  lesson(402, 'N2', null, 30, 'N2 · Bài 2 — Căn cứ, lập trường, quan hệ'),
  lesson(403, 'N2', null, 30, 'N2 · Bài 3 — Nhấn mạnh, phủ định, hạn định'),
];
const jlptN1 = [
  lesson(501, 'N1', null, 28, 'N1 · Bài 1 — Nhấn mạnh & sắc thái văn viết'),
  lesson(502, 'N1', null, 30, 'N1 · Bài 2 — Quan hệ logic & nhượng bộ'),
  lesson(503, 'N1', null, 30, 'N1 · Bài 3 — Cảm xúc, đánh giá, thành ngữ ngữ pháp'),
];
const tryLesson = [lesson(44107, 'N4', 'TRY', 12)];
const allLessons = [
  ...soumatomeN5,
  ...soumatomeN4,
  ...soumatomeN3,
  ...soumatomeN2,
  ...soumatomeN1,
  ...n5Supplementary,
  ...splitSupplementary,
  ...shinkanzenN4,
  ...shinkanzenN3,
  ...shinkanzenN2,
  ...jlptN2,
  ...jlptN1,
  ...tryLesson,
];

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('../hooks/queries', () => ({
  useLessons: (options?: { has?: string }) => ({
    data: options?.has ? allLessons : allLessons,
    isLoading: false,
    isError: false,
  }),
}));

import VocabLessonPickerView from './VocabLessonPickerView';

const linkByHref = (href: string) =>
  screen.getAllByRole('link').find((link) => link.getAttribute('href') === href);

describe('VocabLessonPickerView', () => {
  it('gom mỗi nhóm cố định thành 1 bài tổng hợp', () => {
    render(<VocabLessonPickerView />);

    expect(screen.getByRole('heading', { name: /Sou Matome N5/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Sou Matome N4/ })).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: /JLPT N5 · Từ vựng bổ sung theo chủ đề/ }),
    ).toBeTruthy();

    const soumatomeN5Card = linkByHref('/vocab?group=SOUMATOME-N5');
    expect(soumatomeN5Card?.textContent).toContain('Tổng hợp');
    expect(soumatomeN5Card?.textContent).toContain('Sou Matome N5');
    expect(soumatomeN5Card?.textContent).toContain('20 từ');

    const soumatomeN4Card = linkByHref('/vocab?group=SOUMATOME-N4');
    expect(soumatomeN4Card?.textContent).toContain('Sou Matome N4');
    expect(soumatomeN4Card?.textContent).toContain('20 từ');

    expect(linkByHref('/vocab?group=n5-supplementary')).toBeUndefined();
    expect(linkByHref('/vocab?lesson=55011')).toBeTruthy();
    expect(linkByHref('/vocab?lesson=55091')).toBeTruthy();
    expect(linkByHref('/vocab?group=section-n5-supplementary')?.textContent).toContain(
      'Xem tất cả',
    );

    const soumatomeN3Card = linkByHref('/vocab?group=SOUMATOME-N3');
    expect(soumatomeN3Card?.textContent).toContain('Sou Matome N3');
    expect(soumatomeN3Card?.textContent).toContain('20 từ');

    const soumatomeN2Card = linkByHref('/vocab?group=SOUMATOME-N2');
    expect(soumatomeN2Card?.textContent).toContain('Sou Matome N2');

    const shinkanzenN4Pair1 = linkByHref('/vocab?group=pair-34201');
    expect(shinkanzenN4Pair1?.textContent).toContain('Tổng hợp');
    expect(shinkanzenN4Pair1?.textContent).toContain(
      'Shinkanzen N4 · 語彙 · Sức khỏe & cơ thể（体と健康）',
    );
    expect(shinkanzenN4Pair1?.textContent).toContain('60 từ');
    const shinkanzenN4Pair2 = linkByHref('/vocab?group=pair-34203');
    expect(shinkanzenN4Pair2?.textContent).toContain(
      'Shinkanzen N4 · 語彙 · Công việc & xã hội（仕事と社会）',
    );
    expect(shinkanzenN4Pair2?.textContent).toContain('60 từ');
    for (const lessonNumber of [34201, 34202, 34203, 34204]) {
      expect(linkByHref(`/vocab?lesson=${lessonNumber}`)).toBeUndefined();
    }

    expect(linkByHref('/vocab?group=SHINKANZEN-N3')).toBeUndefined();
    const shinkanzenN3Pair = linkByHref('/vocab?group=pair-33201');
    expect(shinkanzenN3Pair?.textContent).toContain('Tổng hợp');
    expect(shinkanzenN3Pair?.textContent).toContain(
      'Shinkanzen N3 · 語彙 · Con người & tính cách（人と性格）',
    );
    expect(shinkanzenN3Pair?.textContent).toContain('60 từ');
    expect(linkByHref('/vocab?lesson=33201')).toBeUndefined();
    expect(linkByHref('/vocab?lesson=33202')).toBeUndefined();

    expect(linkByHref('/vocab?group=SHINKANZEN-N2')).toBeUndefined();
    const shinkanzenN2Pair = linkByHref('/vocab?group=pair-32201');
    expect(shinkanzenN2Pair?.textContent).toContain(
      'Shinkanzen N2 · 語彙 · Kinh tế & tài chính（経済と金融）',
    );
    expect(shinkanzenN2Pair?.textContent).toContain('60 từ');
    expect(linkByHref('/vocab?lesson=32201')).toBeUndefined();
    expect(linkByHref('/vocab?lesson=32202')).toBeUndefined();

    expect(linkByHref('/vocab?group=JLPT-N2')).toBeUndefined();
    for (const lessonNumber of [401, 402, 403]) {
      expect(linkByHref(`/vocab?lesson=${lessonNumber}`)).toBeTruthy();
    }
    expect(linkByHref('/vocab?group=section-n2')?.textContent).toContain('Xem tất cả');

    expect(linkByHref('/vocab?group=JLPT-N1')).toBeUndefined();
    for (const lessonNumber of [501, 502, 503]) {
      expect(linkByHref(`/vocab?lesson=${lessonNumber}`)).toBeTruthy();
    }
    expect(linkByHref('/vocab?group=section-n1')?.textContent).toContain('Xem tất cả');

    const soumatomeN1Week1 = linkByHref('/vocab?group=week-21101');
    expect(soumatomeN1Week1?.textContent).toContain('Tổng hợp');
    expect(soumatomeN1Week1?.textContent).toContain('Sou Matome N1 · Tuần 1');
    expect(soumatomeN1Week1?.textContent).toContain('20 từ');
    const soumatomeN1Week2 = linkByHref('/vocab?group=week-21201');
    expect(soumatomeN1Week2?.textContent).toContain('Sou Matome N1 · Tuần 2');
    expect(soumatomeN1Week2?.textContent).toContain('20 từ');
    for (const lessonNumber of [21101, 21102, 21201, 21202]) {
      expect(linkByHref(`/vocab?lesson=${lessonNumber}`)).toBeUndefined();
    }

    const soumatomeN1All = linkByHref('/vocab?group=section-SOUMATOME-N1');
    expect(soumatomeN1All?.textContent).toContain('Xem tất cả');

    expect(linkByHref('/vocab?lesson=25101')).toBeUndefined();
    expect(linkByHref('/vocab?lesson=23101')).toBeUndefined();
    expect(linkByHref('/vocab?lesson=44107')).toBeTruthy();
  });

  it('gom các bài Ngữ pháp bổ sung (bài 1..5) thành 1 thẻ tổng hợp', () => {
    render(<VocabLessonPickerView />);

    const groupCard = linkByHref('/vocab?group=grammar-supplement-312');
    expect(groupCard?.textContent).toContain('Tổng hợp');
    expect(groupCard?.textContent).toContain('N3 · Ngữ pháp bổ sung');
    expect(groupCard?.textContent).toContain('84 từ');

    for (const lessonNumber of [312, 313, 314, 315, 316]) {
      expect(linkByHref(`/vocab?lesson=${lessonNumber}`)).toBeUndefined();
    }
    expect(linkByHref('/vocab?lesson=301')).toBeTruthy();
  });

  it('gom mọi phần (1/n), (2/n)… cùng chủ đề thành 1 thẻ tổng hợp', () => {
    render(<VocabLessonPickerView />);

    const pairCard = linkByHref('/vocab?group=split-53011');
    expect(pairCard?.textContent).toContain('Tổng hợp');
    expect(pairCard?.textContent).toContain('N3 · Từ vựng bổ sung · Con người & quan hệ');
    expect(pairCard?.textContent).toContain('72 từ');

    const tripleCard = linkByHref('/vocab?group=split-52051');
    expect(tripleCard?.textContent).toContain('N2 · Từ vựng bổ sung · Công việc & kinh tế');
    expect(tripleCard?.textContent).toContain('131 từ');

    const quadCard = linkByHref('/vocab?group=split-51031');
    expect(quadCard?.textContent).toContain('N1 · Từ vựng bổ sung · Cảm xúc & tính cách');
    expect(quadCard?.textContent).toContain('40 từ');

    expect(linkByHref('/vocab?lesson=53011')).toBeUndefined();
    expect(linkByHref('/vocab?lesson=53012')).toBeUndefined();
    expect(linkByHref('/vocab?lesson=52051')).toBeUndefined();
    expect(linkByHref('/vocab?lesson=52052')).toBeUndefined();
    expect(linkByHref('/vocab?lesson=52053')).toBeUndefined();
    expect(linkByHref('/vocab?lesson=51034')).toBeUndefined();

    expect(linkByHref('/vocab?lesson=53021')).toBeTruthy();
    expect(linkByHref('/vocab?lesson=52041')).toBeTruthy();
    expect(linkByHref('/vocab?lesson=51041')).toBeTruthy();
  });
});
