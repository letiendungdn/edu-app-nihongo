import { describe, expect, it } from 'vitest';
import { compareJapaneseTranscript, groupTranscriptDifferences } from './pronunciationDiff';

describe('compareJapaneseTranscript', () => {
  it('ignores punctuation and whitespace like the ML scorer', () => {
    expect(compareJapaneseTranscript('「ねこ。」', 'ねこ')).toEqual([
      { kind: 'match', expected: 'ね', recognized: 'ね' },
      { kind: 'match', expected: 'こ', recognized: 'こ' },
    ]);
  });

  it('treats equivalent hiragana and katakana as matching while preserving display text', () => {
    expect(compareJapaneseTranscript('カタカナ', 'かたかな')).toEqual([
      { kind: 'match', expected: 'カ', recognized: 'か' },
      { kind: 'match', expected: 'タ', recognized: 'た' },
      { kind: 'match', expected: 'カ', recognized: 'か' },
      { kind: 'match', expected: 'ナ', recognized: 'な' },
    ]);
  });

  it('aligns substitutions, missing characters, and extra characters', () => {
    const operations = compareJapaneseTranscript('ねこです', 'ねごで');
    expect(groupTranscriptDifferences(operations)).toEqual([
      { kind: 'substitution', expected: 'こ', recognized: 'ご' },
      { kind: 'missing', expected: 'す', recognized: '' },
    ]);

    expect(groupTranscriptDifferences(compareJapaneseTranscript('ねこ', 'ねここ'))).toEqual([
      { kind: 'extra', expected: '', recognized: 'こ' },
    ]);
  });

  it('handles empty recognition as omitted expected text', () => {
    expect(groupTranscriptDifferences(compareJapaneseTranscript('あいう', ''))).toEqual([
      { kind: 'missing', expected: 'あいう', recognized: '' },
    ]);
  });
});
