import { describe, expect, it } from 'vitest';
import { SYNONYM_GROUPS } from './synonyms';

describe('SYNONYM_GROUPS', () => {
  it('mỗi câu có đáp án nằm trong danh sách lựa chọn', () => {
    for (const group of SYNONYM_GROUPS) {
      expect(group.options.some((option) => option.word === group.answer)).toBe(true);
      expect(group.options).toHaveLength(3);
    }
  });

  it('mỗi câu có đúng một đáp án đúng và không trùng lựa chọn', () => {
    for (const group of SYNONYM_GROUPS) {
      expect(group.options.filter((option) => option.word === group.answer)).toHaveLength(1);
      expect(new Set(group.options.map((option) => option.word)).size).toBe(3);
    }
  });

  it('id duy nhất và có đủ N1–N5', () => {
    const ids = SYNONYM_GROUPS.map((group) => group.id);
    expect(new Set(ids).size).toBe(ids.length);
    const levels = new Set(SYNONYM_GROUPS.map((group) => group.jlptLevel));
    for (const level of ['N5', 'N4', 'N3', 'N2', 'N1']) {
      expect(levels.has(level)).toBe(true);
    }
  });
});
