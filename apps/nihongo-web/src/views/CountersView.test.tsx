import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  startPlayAll: vi.fn(),
  stopPlayAll: vi.fn(),
}));

vi.mock('../hooks/queries', () => ({
  useJapaneseCountersQuery: () => ({
    data: {
      categories: [
        {
          id: 'people',
          label: 'Người',
          hint: '',
          items: [
            { n: 1, kana: 'ひとり', romaji: 'hitori', vi: 'một người', kanji: '一人' },
            { n: 2, kana: 'ふたり', romaji: 'futari', vi: 'hai người', kanji: '二人' },
            { n: 300, kana: 'さんびゃく', romaji: 'sanbyaku', vi: 'ba trăm', kanji: '三百' },
          ],
        },
      ],
    },
    isLoading: false,
  }),
}));

vi.mock('../hooks/usePlayAll', () => ({
  usePlayAll: () => ({
    isPlayingAll: false,
    startPlayAll: mocks.startPlayAll,
    stopPlayAll: mocks.stopPlayAll,
  }),
}));

vi.mock('../utils/speech', () => ({ playAudio: vi.fn() }));
vi.mock('../components/StrokeOrder', () => ({ default: () => null }));

import CountersView from './CountersView';

describe('CountersView playback feedback', () => {
  beforeEach(() => {
    mocks.startPlayAll.mockReset();
    mocks.stopPlayAll.mockReset();
  });

  it('highlights and announces the counter reported by sequential playback', () => {
    mocks.startPlayAll.mockImplementation((_items, options) => {
      options.onItemIndex(1);
      return Promise.resolve();
    });

    render(<CountersView />);
    fireEvent.click(screen.getAllByRole('button', { name: /phát tất cả/i })[0]);

    expect(screen.getByRole('status').textContent).toBe('Đang đọc: 二人 · ふたり');
    expect(document.querySelector('[data-counter-index="1"]')?.classList.contains('is-speaking')).toBe(true);
    expect(document.querySelector('[data-counter-index="0"]')?.classList.contains('is-speaking')).toBe(false);
  });

  it('hiện gợi ý đọc gần đúng cho 三百', () => {
    render(<CountersView />);
    expect(screen.getByText('sam-byaku')).toBeTruthy();
  });
});
