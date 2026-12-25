import { describe, expect, it } from 'vitest';
import { buildHomophoneGroups } from './homophones';

describe('buildHomophoneGroups', () => {
  it('gom các cách viết khác nhau của cùng kana và bỏ dạng chia lịch sự', () => {
    const groups = buildHomophoneGroups([
      { id: 1, kana: 'あつい', kanji: '暑い', meaning: 'nóng (thời tiết)', jlptLevel: 'N5' },
      { id: 2, kana: 'あつい', kanji: '厚い', meaning: 'dày', jlptLevel: 'N4' },
      { id: 3, kana: 'あつい', kanji: '暑い', meaning: 'nóng', jlptLevel: 'N5' },
      { id: 4, kana: 'はし', kanji: '橋', meaning: 'cầu', jlptLevel: 'N5' },
      { id: 5, kana: 'はし', kanji: '', meaning: 'đũa', jlptLevel: 'N5' },
      { id: 6, kana: 'かきます', kanji: '書きます', meaning: 'viết', jlptLevel: 'N5' },
      { id: 7, kana: 'かきます', kanji: '描きます', meaning: 'vẽ', jlptLevel: 'N5' },
      { id: 8, kana: '～ご', kanji: '～語', meaning: 'tiếng ~', jlptLevel: 'N3' },
      { id: 9, kana: '～ご', kanji: '～後', meaning: 'sau ~', jlptLevel: 'N3' },
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].kana).toBe('あつい');
    expect(groups[0].items.map((item) => item.kanji)).toEqual(['暑い', '厚い']);
  });

  it('không tạo nhóm khi trùng cách viết hoặc thiếu kanji', () => {
    const groups = buildHomophoneGroups([
      { id: 1, kana: 'はし', kanji: '橋', meaning: 'cầu', jlptLevel: 'N5' },
      { id: 2, kana: 'はし', kanji: '橋', meaning: 'cây cầu', jlptLevel: 'N5' },
      { id: 3, kana: 'はし', kanji: null, meaning: 'đũa', jlptLevel: 'N5' },
    ]);

    expect(groups).toEqual([]);
  });
});
