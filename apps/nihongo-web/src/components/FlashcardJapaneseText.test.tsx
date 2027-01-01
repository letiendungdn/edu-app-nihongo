import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import FlashcardJapaneseText from './FlashcardJapaneseText';

describe('FlashcardJapaneseText', () => {
  it('tách phần trong ngoặc vuông và hiển thị bằng ngoặc vuông ASCII', () => {
    const { container } = render(<FlashcardJapaneseText text="［カセット］テープ" />);

    expect(container.textContent).toBe('[カセット]テープ');
    expect(container.querySelector('.flashcard-jp-optional')?.textContent).toBe('[カセット]');
    expect(container.querySelector('.flashcard-jp-core')?.textContent).toBe('テープ');
  });
});
