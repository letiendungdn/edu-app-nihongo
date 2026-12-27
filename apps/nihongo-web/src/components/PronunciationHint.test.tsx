import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PronunciationHint from './PronunciationHint';

describe('PronunciationHint', () => {
  it('hiện gợi ý đọc gần đúng cho từ có biến âm', () => {
    render(<PronunciationHint kana="さんびゃく" />);
    expect(screen.getByText('sam-byaku')).toBeTruthy();
    expect(screen.getByText('Đọc nghe như')).toBeTruthy();
  });

  it('không hiện gì nếu từ đọc bình thường đã rõ', () => {
    const { container } = render(<PronunciationHint kana="てがみ" />);
    expect(container.textContent).toBe('');
  });
});
