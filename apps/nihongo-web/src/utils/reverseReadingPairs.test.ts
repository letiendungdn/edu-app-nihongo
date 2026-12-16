import { describe, expect, it } from 'vitest';
import { REVERSE_READING_PAIRS, reverseKanaMora } from './reverseReadingPairs';

describe('reverseReadingPairs', () => {
  it('reverses morae while keeping small kana attached', () => {
    expect(reverseKanaMora('きょう')).toBe('うきょ');
    expect(reverseKanaMora('キャット')).toBe('とっきゃ');
  });

  it('contains curated pairs whose mora readings reverse exactly', () => {
    expect(REVERSE_READING_PAIRS.length).toBeGreaterThan(0);
    for (const pair of REVERSE_READING_PAIRS) {
      expect(reverseKanaMora(pair.forward.kana)).toBe(pair.backward.kana);
      expect(pair.forward.entries[0].meaning).not.toBe('');
      expect(pair.backward.entries[0].meaning).not.toBe('');
    }
  });
});
