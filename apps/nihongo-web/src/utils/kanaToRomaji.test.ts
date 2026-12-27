import { describe, expect, it } from 'vitest';
import {
  kanaToPronunciation,
  kanaToRomaji,
  pronunciationHint,
} from './kanaToRomaji';

describe('kanaToRomaji', () => {
  it('giữ romaji Hepburn chuẩn', () => {
    expect(kanaToRomaji('さんびゃく')).toBe('sanbyaku');
    expect(kanaToRomaji('がっこう')).toBe('gakkou');
    expect(kanaToRomaji('しんぶん')).toBe('shinbun');
  });
});

describe('kanaToPronunciation', () => {
  it('đổi ん trước b/p/m thành m và tách nhịp', () => {
    expect(kanaToPronunciation('さんびゃく')).toBe('sam-byaku');
    expect(kanaToPronunciation('さんぼん')).toBe('sam-bon');
    expect(kanaToPronunciation('しんぱい')).toBe('shim-pai');
    expect(kanaToPronunciation('しんぶん')).toBe('shim-bun');
    expect(kanaToPronunciation('さんびゃくえん')).toBe('sam-byakuen');
  });

  it('tách nhịp っ trước phụ âm sau', () => {
    expect(kanaToPronunciation('がっこう')).toBe('gak-kou');
    expect(kanaToPronunciation('いっしょ')).toBe('is-sho');
    expect(kanaToPronunciation('いっぽん')).toBe('ip-pon');
    expect(kanaToPronunciation('ろっぴゃく')).toBe('rop-pyaku');
    expect(kanaToPronunciation('まっちゃ')).toBe('mat-cha');
  });

  it('giữ nguyên các từ không có biến âm đặc biệt', () => {
    expect(kanaToPronunciation('てがみ')).toBe('tegami');
    expect(kanaToPronunciation('さんにん')).toBe('sannin');
  });
});

describe('pronunciationHint', () => {
  it('trả về gợi ý cho từ có ん trước b/p/m hoặc っ', () => {
    expect(pronunciationHint('さんびゃく')).toBe('sam-byaku');
    expect(pronunciationHint('さんぼん')).toBe('sam-bon');
    expect(pronunciationHint('がっこう')).toBe('gak-kou');
    expect(pronunciationHint('さんびゃく → さんびゃく')).toBe('sam-byaku');
  });

  it('bỏ qua từ không cần gợi ý hoặc chuỗi có kanji/ngoặc', () => {
    expect(pronunciationHint('てがみ')).toBeNull();
    expect(pronunciationHint('かく → かいて')).toBeNull();
    expect(pronunciationHint('あの ひと（あの かた）')).toBeNull();
    expect(pronunciationHint('')).toBeNull();
    expect(pronunciationHint(null)).toBeNull();
  });
});
