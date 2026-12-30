import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const playAudio = vi.hoisted(() => vi.fn());
vi.mock('../utils/speech', () => ({ playAudio }));

import PronunciationHint from './PronunciationHint';

describe('PronunciationHint', () => {
  beforeEach(() => {
    playAudio.mockReset();
  });

  it('hiện gợi ý đọc gần đúng cho từ có biến âm', () => {
    render(<PronunciationHint kana="さんびゃく" />);
    expect(screen.getByText('sam-byaku')).toBeTruthy();
    expect(screen.getByText('Đọc nghe như')).toBeTruthy();
  });

  it('không hiện gì nếu từ đọc bình thường đã rõ', () => {
    const { container } = render(<PronunciationHint kana="てがみ" />);
    expect(container.textContent).toBe('');
  });

  it('hiện gợi ý khi ん đổi vị trí ngữ âm trước b', () => {
    render(<PronunciationHint kana="しんぶん" />);
    expect(screen.getByText('shim-bun')).toBeTruthy();
  });

  it('bấm 🐢 để nghe chậm cách đọc', () => {
    render(<PronunciationHint kana="ろっぴゃく" />);
    fireEvent.click(screen.getByRole('button', { name: 'Nghe chậm ろっぴゃく' }));
    expect(playAudio).toHaveBeenCalledWith('ろっぴゃく', 'ja-JP', { rate: 0.55 });
  });

  it('hiện lý do biến âm bên dưới khi bật showReason', () => {
    render(<PronunciationHint kana="ざっし" compact showReason />);
    expect(screen.getByText('zas-shi')).toBeTruthy();
    expect(screen.getByText(/sokuon/)).toBeTruthy();
    expect(screen.getByText(/zasshi/)).toBeTruthy();
  });

  it('không hiện lý do nếu không bật showReason', () => {
    render(<PronunciationHint kana="ざっし" compact />);
    expect(screen.queryByText(/sokuon/)).toBeNull();
  });
});
