import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Lesson } from '../types/api';

const lesson = (
  lessonNumber: number,
  jlptLevel: string,
  textbook: string | null,
  vocabularies: number,
): Lesson => ({
  id: lessonNumber,
  lessonNumber,
  title: `Bài ${lessonNumber}`,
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
const n5Supplementary = [
  lesson(55011, 'N5', null, 33),
  lesson(55091, 'N5', null, 38),
];
const shinkanzen = [lesson(31101, 'N3', 'SHINKANZEN', 12)];
const allLessons = [...soumatomeN5, ...soumatomeN4, ...n5Supplementary, ...shinkanzen];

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

describe('VocabLessonPickerView', () => {
  it('gom mỗi nhóm được chọn thành 1 bài tổng hợp', () => {
    render(<VocabLessonPickerView />);

    expect(screen.getByRole('heading', { name: /Sou Matome N5/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Sou Matome N4/ })).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: /JLPT N5 · Từ vựng bổ sung theo chủ đề/ }),
    ).toBeTruthy();

    const linkByHref = (href: string) =>
      screen.getAllByRole('link').find((link) => link.getAttribute('href') === href);

    const soumatomeN5Card = linkByHref('/vocab?group=SOUMATOME-N5');
    expect(soumatomeN5Card?.textContent).toContain('Tổng hợp');
    expect(soumatomeN5Card?.textContent).toContain('Sou Matome N5');
    expect(soumatomeN5Card?.textContent).toContain('20 từ');

    const soumatomeN4Card = linkByHref('/vocab?group=SOUMATOME-N4');
    expect(soumatomeN4Card?.textContent).toContain('Sou Matome N4');
    expect(soumatomeN4Card?.textContent).toContain('20 từ');

    const n5Card = linkByHref('/vocab?group=n5-supplementary');
    expect(n5Card?.textContent).toContain('JLPT N5 · Từ vựng bổ sung theo chủ đề');
    expect(n5Card?.textContent).toContain('71 từ');

    // Ba nhóm gom thành 3 thẻ tổng hợp, không còn thẻ bài lẻ trong các nhóm này.
    expect(screen.queryByText('Bài 25101')).toBeNull();
    expect(screen.queryByText('Bài 55011')).toBeNull();
    expect(linkByHref('/vocab?lesson=31101')).toBeTruthy();
  });
});
