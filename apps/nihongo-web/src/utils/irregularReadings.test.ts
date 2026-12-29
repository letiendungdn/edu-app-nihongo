import { describe, expect, it } from 'vitest';
import {
  IRREGULAR_READING_CATEGORIES,
  IRREGULAR_READING_DEFINITIONS,
  buildIrregularReadingEntries,
} from './irregularReadings';

describe('dữ liệu từ đọc đặc biệt', () => {
  it('có đủ nhóm, không trùng kanji+kana và mỗi mục có chú thích', () => {
    const keys = IRREGULAR_READING_DEFINITIONS.map((item) => `${item.kanji}|${item.kana}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(IRREGULAR_READING_DEFINITIONS.some((item) => item.kanji === '二十歳' && item.kana === 'はたち')).toBe(true);

    for (const category of IRREGULAR_READING_CATEGORIES) {
      expect(IRREGULAR_READING_DEFINITIONS.some((item) => item.category === category.id)).toBe(true);
    }

    for (const item of IRREGULAR_READING_DEFINITIONS) {
      expect(item.kanji.trim()).not.toBe('');
      expect(item.kana.trim()).not.toBe('');
      expect(item.note.trim()).not.toBe('');
    }
  });

  it('lọc từ vựng CSDL, giữ bản ghi tốt nhất và bỏ qua từ không nằm trong danh sách', () => {
    const entries = buildIrregularReadingEntries([
      {
        id: 10,
        kanji: '二十歳',
        kana: 'はたち',
        romaji: 'hatachi',
        meaning: 'hai mươi tuổi',
        jlptLevel: 'N5',
        lessonId: 16846,
      },
      {
        id: 20,
        kanji: '今日',
        kana: 'きょう',
        romaji: 'kyou',
        meaning: 'hôm nay (bản khác)',
        jlptLevel: 'N4',
        lessonId: 10,
      },
      {
        id: 21,
        kanji: '今日',
        kana: 'きょう',
        romaji: 'kyou',
        meaning: 'hôm nay',
        jlptLevel: 'N5',
        lessonId: 9,
      },
      {
        id: 30,
        kanji: '天気',
        kana: 'てんき',
        romaji: 'tenki',
        meaning: 'thời tiết',
        jlptLevel: 'N5',
        lessonId: 1,
      },
      {
        id: 40,
        kanji: '煙草',
        kana: 'たばこ',
        romaji: 'tabako',
        meaning: 'thuốc lá',
        jlptLevel: 'N5',
        lessonId: 3,
      },
    ]);

    expect(entries.map((entry) => entry.kanji)).toEqual(['二十歳', '今日', '煙草']);
    const today = entries.find((entry) => entry.kanji === '今日');
    expect(today).toMatchObject({
      id: 21,
      kana: 'きょう',
      meaning: 'hôm nay',
      jlptLevel: 'N5',
      category: 'jukujikun',
    });
    expect(entries.find((entry) => entry.kanji === '煙草')?.category).toBe('ateji');
    expect(entries.find((entry) => entry.kanji === '二十歳')?.note).toContain('はたち');
  });

  it('bỏ qua dòng thiếu kanji hoặc không có trong CSDL', () => {
    const entries = buildIrregularReadingEntries([
      {
        id: 1,
        kanji: null,
        kana: 'はたち',
        romaji: 'hatachi',
        meaning: 'hai mươi tuổi',
        jlptLevel: 'N5',
        lessonId: 1,
      },
      {
        id: 2,
        kanji: '二十歳',
        kana: 'はたち',
        romaji: 'hatachi',
        meaning: 'hai mươi tuổi',
        jlptLevel: 'N5',
        lessonId: 1,
      },
    ]);

    expect(entries).toHaveLength(1);
    expect(entries[0]?.id).toBe(2);
  });
});
