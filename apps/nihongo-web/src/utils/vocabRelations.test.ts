import { describe, expect, it } from 'vitest';
import type { HomophoneGroup } from './homophones';
import {
  buildSynonymIndex,
  buildVocabRelationFlags,
  findVocabRelations,
  hasVocabHomophone,
  hasVocabSynonym,
} from './vocabRelations';
import type { SynonymGroup } from './synonyms';

const synonymGroups: SynonymGroup[] = [
  {
    id: 1,
    prompt: '危ない',
    reading: 'あぶない',
    meaning: 'nguy hiểm',
    jlptLevel: 'N5',
    answer: '危険',
    options: [
      { word: '危険', reading: 'きけん', meaning: 'nguy hiểm' },
      { word: '安全', reading: 'あんぜん', meaning: 'an toàn' },
      { word: '大変', reading: 'たいへん', meaning: 'vất vả' },
    ],
  },
];

const homophoneGroups: HomophoneGroup[] = [
  {
    kana: 'あつい',
    items: [
      { id: 1, kanji: '暑い', meaning: 'nóng (thời tiết)', jlptLevel: 'N5' },
      { id: 2, kanji: '厚い', meaning: 'dày', jlptLevel: 'N4' },
    ],
  },
];

describe('vocabRelations', () => {
  it('tìm cả chiều prompt và answer của từ đồng nghĩa', () => {
    const index = buildSynonymIndex(synonymGroups);
    expect(index.get('危ない')?.get('危険')).toEqual({
      word: '危険',
      reading: 'きけん',
      meaning: 'nguy hiểm',
    });
    expect(index.get('危険')?.get('危ない')).toEqual({
      word: '危ない',
      reading: 'あぶない',
      meaning: 'nguy hiểm',
    });
  });

  it('tìm từ đồng âm khác cách viết cho từ đang học', () => {
    const relations = findVocabRelations(
      { kana: 'あつい', kanji: '厚い' },
      homophoneGroups,
    );
    expect(relations.homophones).toHaveLength(1);
    expect(relations.homophones[0].kanji).toBe('暑い');
    expect(relations.homophones[0].jlptLevel).toBe('N5');
  });

  it('đánh dấu đúng từ trong danh sách từ', () => {
    const flags = buildVocabRelationFlags(homophoneGroups);
    expect(hasVocabHomophone({ kana: 'あつい', kanji: '暑い' }, flags.homophoneKeys)).toBe(true);
    expect(hasVocabHomophone({ kana: 'あつい', kanji: '熱い' }, flags.homophoneKeys)).toBe(false);
    expect(
      hasVocabSynonym({ kana: 'あぶない', kanji: '危ない' }, new Set(['危ない', '危険'])),
    ).toBe(true);
  });
});
