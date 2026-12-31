import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyKanjiStructureOverrides,
  buildReverseIndex,
  componentLabel,
  componentParts,
  displayElement,
  exactKanjiVocabularyFallback,
  focusGroupIds,
  kanjiLayout,
  meaningfulChildren,
  parseKanjiVgTree,
  unlabeledStrokes,
  type KanjiComponentIndex,
} from '../utils/kanji-structure';

const svgDir = join(__dirname, '../../public/media/kanjivg');
const svg = (hex: string) => readFileSync(join(svgDir, `${hex}.svg`), 'utf8');

describe('kanji-structure', () => {
  it('đọc cây 語 = 言 (trái, bộ thủ) + 吾 (phải, gợi âm)', () => {
    const root = parseKanjiVgTree(svg('08a9e'))!;
    expect(root.e).toBe('語');
    expect(root.n).toBe(14);
    const [left, right] = meaningfulChildren(root);
    expect(left).toMatchObject({ e: '言', p: 'left', r: 'general', n: 7 });
    expect(right).toMatchObject({ e: '吾', p: 'right', ph: '吾', n: 7 });
    expect(kanjiLayout(root)?.symbol).toBe('⿰');
  });

  it('勧/観 là trái–phải (không tách thành phần con thành cột giữa), 黄/霊 vẫn trên–giữa–dưới', () => {
    expect(kanjiLayout(parseKanjiVgTree(svg('052e7'))!)).toEqual({
      symbol: '⿰',
      label: 'Trái – phải (偏・旁)',
    }); // 勧
    expect(kanjiLayout(parseKanjiVgTree(svg('089b3'))!)?.symbol).toBe('⿰'); // 観
    expect(kanjiLayout(parseKanjiVgTree(svg('09ec4'))!)?.symbol).toBe('⿳'); // 黄
    expect(kanjiLayout(parseKanjiVgTree(svg('0970a'))!)?.symbol).toBe('⿳'); // 霊
  });

  it('nhận diện bố cục bao quanh / che trên – trái / bao dưới – trái', () => {
    expect(kanjiLayout(parseKanjiVgTree(svg('0805e'))!)?.symbol).toBe('⿴'); // 聞
    expect(kanjiLayout(parseKanjiVgTree(svg('075c5'))!)?.symbol).toBe('⿸'); // 病
    expect(kanjiLayout(parseKanjiVgTree(svg('09053'))!)?.symbol).toBe('⿺'); // 道
  });

  it('tô sáng đủ các phần của thành phần bị tách (亠 trong 主)', () => {
    const root = parseKanjiVgTree(svg('04e3b'))!;
    const part1 = root.c!.find((c) => c.e === '亠')!;
    expect(focusGroupIds(root, part1)).toEqual(['g1', 'g4']);
  });

  it('mã CHISE trong 原 hiện thành 白 trên 小, không in CDP-8BC4', () => {
    const root = parseKanjiVgTree(svg('0539f'))!;
    const inner = meaningfulChildren(root).find((c) => c.e === 'CDP-8BC4')!;
    expect(componentParts(inner)).toEqual(['白', '小']);
    expect(componentLabel(inner)).toBe('白+小');
    expect(displayElement('CDP-8BC4')).toBe('白+小');
    expect(componentLabel(meaningfulChildren(root)[0]!)).toBe('厂');
  });

  it('chuẩn hóa 行 thành 彳 + 亍, không hiển thị nhầm 亻 bên trong 彳', () => {
    const source = {
      id: '',
      n: 6,
      e: '行',
      r: 'general',
      c: [
        {
          id: 'g1',
          n: 3,
          e: '彳',
          p: 'left',
          c: [{ id: 'g2', n: 2, e: '亻', o: '人' }],
        },
        { id: 'g3', n: 3, p: 'right' },
      ],
    };

    const root = applyKanjiStructureOverrides('行', source);
    const [left, right] = meaningfulChildren(root);
    expect(left).toMatchObject({ e: '彳', n: 3, p: 'left' });
    expect(meaningfulChildren(left!)).toEqual([]);
    expect(right).toMatchObject({ e: '亍', n: 3, p: 'right' });
    expect(unlabeledStrokes(root)).toEqual({ strokes: 0, groups: [] });
    expect(source.c[0]?.c).toHaveLength(1);
  });

  it('không xem 亻 là thành phần con của 隹 trong 誰', () => {
    const source = parseKanjiVgTree(svg('08ab0'))!;
    const root = applyKanjiStructureOverrides('誰', source);
    const bird = meaningfulChildren(root).find((node) => node.e === '隹')!;

    expect(meaningfulChildren(root).map((node) => node.e)).toEqual(['言', '隹']);
    expect(meaningfulChildren(bird)).toEqual([]);
    expect(source.c?.[1]?.c).toHaveLength(1);
    expect(
      buildReverseIndex({ '誰': source }).get('亻'),
    ).toBeUndefined();
  });

  it('dùng cách đọc và nghĩa từ từ vựng khớp chính xác khi thiếu mục Kanji', () => {
    expect(
      exactKanjiVocabularyFallback('誰', [
        { kanji: '誰か', kana: 'だれか', meaning: 'ai đó' },
        { kanji: '誰', kana: 'だれ', meaning: 'ai (hỏi người nào đó)' },
      ]),
    ).toEqual({ kana: 'だれ', meaning: 'ai (hỏi người nào đó)' });
    expect(
      exactKanjiVocabularyFallback('誰', [
        { kanji: '誰か', kana: 'だれか', meaning: 'ai đó' },
      ]),
    ).toBeNull();
  });

  it('tra ngược thành phần → các chữ chứa nó', () => {
    const index: KanjiComponentIndex = {
      '語': parseKanjiVgTree(svg('08a9e'))!,
      '主': parseKanjiVgTree(svg('04e3b'))!,
    };
    const rev = buildReverseIndex(index);
    expect(rev.get('言')).toEqual(['語']);
    expect(rev.get('口')).toEqual(['語']);
    expect(rev.get('玉')).toEqual(['主']); // dạng gốc của 王
  });
});
