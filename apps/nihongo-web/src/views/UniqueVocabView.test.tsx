import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { UniqueVocabulary } from '../types/api';

const words: UniqueVocabulary[] = [
  {
    id: 10,
    kanji: null,
    kana: 'カメラ',
    romaji: 'kamera',
    meaning: 'máy ảnh',
    meaningEn: 'camera',
    meaningEnSource: 'jmdict',
    jlptLevel: 'N5',
    lesson: { lessonNumber: 2, title: 'Bài 2', textbook: 'MINNA' },
    placements: [
      { book: 'MINNA', lessonNumber: 2, title: 'Bài 2' },
      { book: 'SOUMATOME', lessonNumber: 24204, title: 'Sou Matome N4' },
      { book: 'TRY', lessonNumber: 44107, title: 'TRY! N4' },
    ],
  },
  {
    id: 40,
    kanji: '本',
    kana: 'ほん',
    romaji: 'hon',
    meaning: 'sách',
    meaningEn: 'book',
    meaningEnSource: 'manual',
    jlptLevel: 'N4',
    lesson: { lessonNumber: 31101, title: 'Shinkanzen N3', textbook: 'SHINKANZEN' },
    placements: [{ book: 'SHINKANZEN', lessonNumber: 31101, title: 'Shinkanzen N3' }],
  },
];

vi.mock('../hooks/queries', () => ({
  useUniqueVocabQuery: () => ({ data: { data: words }, isLoading: false, isError: false }),
}));

import UniqueVocabView from './UniqueVocabView';

describe('UniqueVocabView', () => {
  it('hiển thị từ đã gộp kèm đủ sách/bài và lọc theo sách, cấp JLPT', () => {
    render(<UniqueVocabView />);

    expect(screen.getByText('2 từ')).toBeTruthy();
    expect(screen.getAllByText('Minna · Bài 2').length).toBeGreaterThan(0);
    expect(screen.getByText('Sou Matome · Bài 24204')).toBeTruthy();
    expect(screen.getByText('TRY! · Bài 44107')).toBeTruthy();
    expect(screen.getByText('Shinkanzen · Bài 31101')).toBeTruthy();

    fireEvent.change(screen.getByRole('combobox', { name: 'Lọc theo sách' }), {
      target: { value: 'SHINKANZEN' },
    });
    expect(screen.getByText('1 từ')).toBeTruthy();
    expect(screen.getByText('本')).toBeTruthy();
    expect(screen.queryByText('カメラ')).toBeNull();

    fireEvent.change(screen.getByRole('combobox', { name: 'Lọc theo sách' }), {
      target: { value: 'all' },
    });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Lọc từ vựng tổng hợp' }), {
      target: { value: 'camera' },
    });
    expect(screen.getByText('カメラ')).toBeTruthy();
    expect(screen.queryByText('本')).toBeNull();
  });
});
