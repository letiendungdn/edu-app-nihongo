import { describe, expect, it } from 'vitest';
import { splitJapaneseSpeech } from '../speech';

describe('splitJapaneseSpeech', () => {
  it('splits a Japanese pause into separate utterance segments', () => {
    expect(splitJapaneseSpeech('だいがくえ、いきます')).toEqual(['だいがくえ', 'いきます']);
  });

  it('keeps Japanese text without pauses intact', () => {
    expect(splitJapaneseSpeech('だいがくへいきます')).toEqual(['だいがくへいきます']);
  });
});
