import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SIMILAR_SOUND_CATEGORIES,
  SIMILAR_SOUND_PAIRS,
} from '../data/similarSoundPairs';

const speech = vi.hoisted(() => ({ playAudio: vi.fn() }));
vi.mock('../utils/speech', () => speech);

import SimilarSoundsView from './SimilarSoundsView';

describe('dữ liệu cặp từ gần âm', () => {
  it('có đủ nhóm, id không trùng và mỗi cặp đủ thông tin', () => {
    const ids = SIMILAR_SOUND_PAIRS.map((pair) => pair.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const category of SIMILAR_SOUND_CATEGORIES) {
      expect(SIMILAR_SOUND_PAIRS.filter((pair) => pair.category === category.id).length).toBeGreaterThan(
        0,
      );
    }

    for (const pair of SIMILAR_SOUND_PAIRS) {
      expect(pair.a.kana).not.toBe(pair.b.kana);
      expect(pair.contrast.trim()).not.toBe('');
      expect(pair.tip.trim()).not.toBe('');
      for (const word of [pair.a, pair.b]) {
        expect(word.kana).toMatch(/^[\u3041-\u3096\u30a1-\u30fa\u30fc]+$/);
        expect(word.meaning.trim()).not.toBe('');
        expect(word.level).toMatch(/^N[1-5]$/);
      }
    }

    const byId = new Map(SIMILAR_SOUND_PAIRS.map((pair) => [pair.id, pair]));
    expect(byId.get('sanbyaku-roppyaku')?.a.kanji).toBe('三百');
    expect(byId.get('sanbyaku-roppyaku')?.b.kanji).toBe('六百');
    expect(byId.get('byouin-biyouin')?.b.kanji).toBe('美容院');
  });
});

describe('SimilarSoundsView', () => {
  beforeEach(() => {
    speech.playAudio.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hiện tiêu đề, cặp từ và gợi ý đọc biến âm', () => {
    render(<SimilarSoundsView />);
    expect(screen.getByRole('heading', { name: 'Từ phát âm gần giống nhau' })).toBeTruthy();
    expect(screen.getByText('天気')).toBeTruthy();
    expect(screen.getByText('電気')).toBeTruthy();
    expect(screen.getAllByText('sam-byaku').length).toBeGreaterThan(0);
    expect(screen.getAllByText('rop-pyaku').length).toBeGreaterThan(0);
    expect(screen.getAllByText('sam-bon').length).toBeGreaterThan(0);
  });

  it('lọc theo nhóm, tìm kiếm và ẩn nghĩa', () => {
    render(<SimilarSoundsView />);

    fireEvent.click(screen.getByRole('button', { name: /Âm ngắt っ/ }));
    expect(screen.getByText('夫')).toBeTruthy();
    expect(screen.queryByText('天気')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Tất cả nhóm/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm cặp từ gần âm' }), {
      target: { value: 'びょういん' },
    });
    expect(screen.getByText('病院')).toBeTruthy();
    expect(screen.getByText('美容院')).toBeTruthy();
    expect(screen.queryByText('天気')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
    expect(screen.getByText('天気')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Ẩn nghĩa/ }));
    expect(screen.getAllByText('Nghĩa đang ẩn').length).toBeGreaterThan(0);
    expect(screen.queryByText('thời tiết')).toBeNull();
  });

  it('bấm loa và nút nghe chậm để đọc từ', () => {
    render(<SimilarSoundsView />);
    fireEvent.click(screen.getByRole('button', { name: 'Nghe てんき' }));
    expect(speech.playAudio).toHaveBeenCalledWith('てんき', 'ja-JP');

    fireEvent.click(screen.getByRole('button', { name: 'Nghe chậm てんき' }));
    expect(speech.playAudio).toHaveBeenCalledWith('てんき', 'ja-JP', { rate: 0.55 });
  });

  it('luyện nghe: phát từ, chấm đúng/sai, xem đáp án và sang câu kế', () => {
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<SimilarSoundsView />);

    fireEvent.click(screen.getByRole('button', { name: /Luyện nghe/ }));
    expect(screen.getByRole('heading', { name: 'Luyện nghe phân biệt' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu luyện nghe/ }));
    expect(speech.playAudio).toHaveBeenCalledWith('てんき', 'ja-JP');
    expect(screen.getByText('Đúng 0/0')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Nghe chậm/ }));
    expect(speech.playAudio).toHaveBeenLastCalledWith('てんき', 'ja-JP', { rate: 0.55 });

    fireEvent.click(screen.getByRole('button', { name: 'Chọn てんき' }));
    expect(screen.getByText('Chính xác!')).toBeTruthy();
    expect(screen.getByText('Đúng 1/1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Nghe てんき' }));
    expect(speech.playAudio).toHaveBeenLastCalledWith('てんき', 'ja-JP');
    fireEvent.click(screen.getByRole('button', { name: 'Nghe でんき' }));
    expect(speech.playAudio).toHaveBeenLastCalledWith('でんき', 'ja-JP');
    fireEvent.click(screen.getByRole('button', { name: 'Nghe chậm でんき' }));
    expect(speech.playAudio).toHaveBeenLastCalledWith('でんき', 'ja-JP', { rate: 0.55 });

    fireEvent.click(screen.getByRole('button', { name: /Câu tiếp theo/ }));
    expect(speech.playAudio).toHaveBeenLastCalledWith('にし', 'ja-JP');
    fireEvent.click(screen.getByRole('button', { name: 'Chọn にし' }));
    expect(screen.getByText('Chính xác!')).toBeTruthy();
    expect(screen.getByText('Đúng 2/2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Câu tiếp theo/ }));
    expect(speech.playAudio).toHaveBeenLastCalledWith('てんき', 'ja-JP');
    fireEvent.click(screen.getByRole('button', { name: 'Chọn でんき' }));
    expect(screen.getByText('Chưa đúng.')).toBeTruthy();
    expect(screen.getByText('Đúng 2/3')).toBeTruthy();
    expect(screen.getByText(/Đáp án là 天気 \(てんき\) — thời tiết/)).toBeTruthy();
    expect(randomSpy).toHaveBeenCalled();
  });
});
