import { describe, expect, it } from 'vitest';
import {
  kanaToPronunciation,
  kanaToRomaji,
  pronunciationHint,
  pronunciationReasons,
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
    expect(pronunciationHint('しんぶん')).toBe('shim-bun');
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

describe('pronunciationReasons', () => {
  it('giải thích っ (sokuon) cho ざっし', () => {
    const reasons = pronunciationReasons('ざっし');
    expect(reasons).toHaveLength(1);
    expect(reasons[0].kind).toBe('sokuon');
    expect(reasons[0].text).toContain('zas-shi');
    expect(reasons[0].text).toContain('zasshi');
    expect(reasons[0].text).toContain('し');
  });

  it('giải thích ん trước b/p/m thành [m]', () => {
    const reasons = pronunciationReasons('しんぶん');
    expect(reasons).toHaveLength(1);
    expect(reasons[0].kind).toBe('nasal-assimilation');
    expect(reasons[0].text).toContain('shim-bun');
    expect(reasons[0].text).toContain('しんぶん');
  });

  it('trả về rỗng khi không có biến âm hoặc chuỗi không hợp lệ', () => {
    expect(pronunciationReasons('てがみ')).toEqual([]);
    expect(pronunciationReasons('かく → かいて')).toEqual([]);
    expect(pronunciationReasons('')).toEqual([]);
    expect(pronunciationReasons(null)).toEqual([]);
  });
});
