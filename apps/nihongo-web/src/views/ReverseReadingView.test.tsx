import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const speech = vi.hoisted(() => ({ playAudio: vi.fn() }));
vi.mock('../utils/speech', () => speech);

import ReverseReadingView from './ReverseReadingView';

beforeEach(() => vi.clearAllMocks());

describe('ReverseReadingView', () => {
  it('shows both readings, filters pairs, and plays the selected reading', () => {
    render(<ReverseReadingView />);

    expect(screen.getAllByText('いか').length).toBeGreaterThan(0);
    expect(screen.getAllByText('かい').length).toBeGreaterThan(0);
    expect(screen.getByText(/烏賊/)).toBeInTheDocument();
    expect(screen.getByText('mực')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tra いか trong Jisho' })).toHaveAttribute(
      'href',
      'https://jisho.org/search/%E3%81%84%E3%81%8B%20%23words',
    );
    expect(screen.getByRole('link', { name: 'Mở 傘 trong Từ vựng' })).toHaveAttribute(
      'href',
      '/vocab?lesson=2&word=27034',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Nghe いか' }));
    expect(speech.playAudio).toHaveBeenCalledWith('いか', 'ja-JP');

    fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm cặp từ đọc xuôi ngược' }), {
      target: { value: 'không có' },
    });
    expect(screen.getByText('Không tìm thấy cặp từ phù hợp.')).toBeInTheDocument();
  });
});
