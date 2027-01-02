import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { KanjiEntry } from '../types/api';
import {
  buildKanjiGroupData,
  collectGroupSampleWords,
  dedupeKanjiEntries,
  directKanjiComponents,
  kanjiEntrySearchText,
} from '../utils/kanjiGroups';
import type { KanjiComponentIndex } from '../utils/kanji-structure';

const index = JSON.parse(
  readFileSync(join(__dirname, '../../public/media/kanji-components.json'), 'utf8'),
) as KanjiComponentIndex;

function entry(partial: Partial<KanjiEntry> & Pick<KanjiEntry, 'id' | 'character'>): KanjiEntry {
  return {
    hanViet: null,
    onyomi: null,
    kunyomi: null,
    meaningVi: '',
    ...partial,
  };
}

const sample: KanjiEntry[] = [
  entry({
    id: 1,
    character: '休',
    hanViet: 'HƯU',
    meaningVi: 'nghỉ',
    jlptLevel: 'N5',
    lesson: { lessonNumber: 3, title: 'Bài 3', jlptLevel: 'N5' },
    vocabularies: [
      { id: 11, word: '休む', reading: 'やすむ', meaningVi: 'nghỉ' },
      { id: 12, word: '休日', reading: 'きゅうじつ', meaningVi: 'ngày nghỉ' },
    ],
  }),
  entry({
    id: 2,
    character: '働',
    hanViet: 'ĐỘNG',
    meaningVi: 'làm việc',
    jlptLevel: 'N4',
    lesson: { lessonNumber: 20, title: 'Bài 20', jlptLevel: 'N4' },
    vocabularies: [{ id: 21, word: '働く', reading: 'はたらく', meaningVi: 'làm việc' }],
  }),
  // Bản trùng 休 ở giáo trình khác, nhiều từ vựng hơn + bù trường thiếu.
  entry({
    id: 3,
    character: '休',
    hanViet: null,
    meaningVi: 'nghỉ ngơi',
    jlptLevel: null,
    lesson: { lessonNumber: 9, title: 'Bài 9', jlptLevel: 'N5' },
    vocabularies: [{ id: 13, word: '休み', reading: 'やすみ', meaningVi: 'kỳ nghỉ' }],
  }),
  entry({
    id: 4,
    character: '語',
    hanViet: 'NGỮ',
    meaningVi: 'tiếng, ngôn ngữ',
    jlptLevel: 'N5',
    lesson: { lessonNumber: 1, title: 'Bài 1', jlptLevel: 'N5' },
    vocabularies: [{ id: 31, word: '日本語', reading: 'にほんご', meaningVi: 'tiếng Nhật' }],
  }),
  entry({
    id: 5,
    character: '聞',
    hanViet: 'VĂN',
    meaningVi: 'nghe, hỏi',
    jlptLevel: 'N5',
    lesson: { lessonNumber: 4, title: 'Bài 4', jlptLevel: 'N5' },
  }),
  entry({
    id: 6,
    character: '明',
    hanViet: 'MINH',
    meaningVi: 'sáng',
    jlptLevel: 'N4',
    lesson: { lessonNumber: 12, title: 'Bài 12', jlptLevel: 'N4' },
  }),
];

describe('kanjiGroups', () => {
  it('gộp bản ghi trùng chữ và bù từ vựng / JLPT / bài', () => {
    const map = dedupeKanjiEntries(sample);
    expect([...map.keys()]).toEqual(['休', '働', '語', '聞', '明']);
    const kyuu = map.get('休')!;
    expect(kyuu.vocabularies?.map((v) => v.word)).toEqual(['休む', '休日', '休み']);
    expect(kyuu.jlptLevel).toBe('N5');
    expect(kyuu.hanViet).toBe('HƯU');
    expect(kyuu.meaningVi).toBe('nghỉ');
  });

  it('lấy thành phần cấp 1 gốc chuẩn hóa và bố cục từ chỉ mục KanjiVG', () => {
    expect(directKanjiComponents('休', index['休']!)).toEqual(['人', '木']);
    expect(directKanjiComponents('語', index['語']!)).toEqual(['言', '吾']);
    expect(directKanjiComponents('聞', index['聞']!)).toEqual(['門', '耳']);
  });

  it('nhóm chữ cùng thành phần (gộp biến thể 亻 → 人) và cùng bố cục', () => {
    const data = buildKanjiGroupData(sample, index);
    const people = data.componentGroups.find((g) => g.component === '人')!;
    expect(people).toBeDefined();
    expect(people.forms).toEqual(['亻']);
    expect(people.chars).toEqual(['休', '働']);

    const layoutRight = data.layoutGroups.find((g) => g.symbol === '⿰')!;
    expect(layoutRight.chars).toEqual(['語', '休', '明', '働']);
    expect(data.layoutByChar.get('聞')).toBe('⿴');
    expect(data.layoutGroups.some((g) => g.symbol === '⿴')).toBe(false);
    expect(data.componentsByChar.get('休')).toEqual(['人', '木']);
  });

  it('lấy từ vựng mẫu trong DB theo nhóm, không trùng', () => {
    const data = buildKanjiGroupData(sample, index);
    const words = collectGroupSampleWords(data.entriesByChar, ['休', '働'], 4);
    expect(words.map((w) => w.word)).toEqual(['休む', '休日', '休み', '働く']);
    expect(words[0]).toMatchObject({ character: '休', reading: 'やすむ', meaningVi: 'nghỉ' });
  });

  it('lọc theo chữ, Hán Việt, nghĩa, JLPT, bài và từ vựng', () => {
    const data = buildKanjiGroupData(sample, index);
    const text = kanjiEntrySearchText(data.entriesByChar.get('休')!);
    expect(text).toContain('hưu');
    expect(text).toContain('nghỉ');
    expect(text).toContain('bài 3');
    expect(text).toContain('休日');
    expect(text).toContain('きゅうじつ');
  });
});
