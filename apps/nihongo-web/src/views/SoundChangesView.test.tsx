import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  JLPT_LEVELS,
  SOUND_CHANGE_ENTRIES,
  SOUND_CHANGE_KINDS,
} from '../data/japaneseSoundChanges';

const speech = vi.hoisted(() => ({
  playAudio: vi.fn(),
  loadSpeechVoices: vi.fn(),
  speechTextFromJapanese: vi.fn((text: string) => text),
}));
vi.mock('../utils/speech', () => ({
  ...speech,
  SPEECH_LANG: { ja: 'ja-JP', vi: 'vi-VN' },
}));

import SoundChangesView from './SoundChangesView';

describe('dữ liệu biến âm', () => {
  it('có đủ N5–N1, đủ 5 kiểu và không trùng id', () => {
    const ids = SOUND_CHANGE_ENTRIES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const level of JLPT_LEVELS) {
      expect(SOUND_CHANGE_ENTRIES.filter((entry) => entry.level === level).length).toBeGreaterThan(0);
    }
    for (const kind of SOUND_CHANGE_KINDS) {
      expect(SOUND_CHANGE_ENTRIES.filter((entry) => entry.kind === kind.id).length).toBeGreaterThan(0);
    }
    for (const entry of SOUND_CHANGE_ENTRIES) {
      expect(entry.word.trim()).not.toBe('');
      expect(entry.reading.trim()).not.toBe('');
      expect(entry.meaning.trim()).not.toBe('');
      expect(entry.change.trim()).not.toBe('');
      expect(entry.note.trim()).not.toBe('');
    }
  });
});

describe('SoundChangesView', () => {
  beforeEach(() => {
    speech.playAudio.mockClear();
  });

  it('hiện tiêu đề, các nhóm JLPT và danh sách N5 trước N1', () => {
    render(<SoundChangesView />);
    expect(screen.getByRole('heading', { name: 'Biến âm trong tiếng Nhật' })).toBeTruthy();
    for (const level of JLPT_LEVELS) {
      expect(screen.getByRole('heading', { name: level })).toBeTruthy();
    }
    expect(screen.getByText('手紙')).toBeTruthy();
    expect(screen.getAllByText('tegami').length).toBeGreaterThan(0);
    expect(screen.getAllByText('kami → gami').length).toBeGreaterThan(0);
    expect(screen.getByText('一切')).toBeTruthy();
    expect(screen.getByText('sam-bon')).toBeTruthy();
    expect(screen.getByText('gak-kou')).toBeTruthy();
  });

  it('lọc theo JLPT', () => {
    render(<SoundChangesView />);
    fireEvent.click(screen.getByRole('button', { name: /Lọc N1/ }));
    expect(screen.queryByText('手紙')).toBeNull();
    expect(screen.getByText('一切')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'N1' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'N5' })).toBeNull();
  });

  it('lọc theo kiểu biến âm và tìm kiếm', () => {
    render(<SoundChangesView />);
    fireEvent.click(screen.getByRole('button', { name: /Lọc kiểu Âm tiện/ }));
    expect(screen.getByText('書く → 書いて')).toBeTruthy();
    expect(screen.queryByText('手紙')).toBeNull();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm từ bị biến âm' }), {
      target: { value: 'itte' },
    });
    expect(screen.getByText('行く → 行って')).toBeTruthy();
    expect(screen.queryByText('書く → 書いて')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
    expect(screen.getByText('手紙')).toBeTruthy();
  });

  it('bấm nút loa thì đọc dạng sau biến âm', () => {
    render(<SoundChangesView />);
    fireEvent.click(screen.getByRole('button', { name: 'Nghe phát âm 書いて' }));
    expect(speech.playAudio).toHaveBeenCalledWith('書いて', 'ja-JP');
  });
});
