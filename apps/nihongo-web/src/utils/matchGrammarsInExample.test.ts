import { describe, expect, it } from 'vitest';
import {
  grammarLessonHref,
  matchGrammarsInExample,
  patternSkeletons,
  skeletonInSentence,
} from './matchGrammarsInExample';

describe('matchGrammarsInExample', () => {
  it('rút skeleton từ mẫu Minna', () => {
    expect(patternSkeletons('N1 は N2 です')).toEqual(['はです']);
    expect(patternSkeletons('N も')).toEqual(['も']);
    expect(patternSkeletons('S ＋ か')).toEqual(['か']);
    expect(patternSkeletons('N1 は N2 じゃ（では） ありません')).toEqual([
      'はじゃありません',
      'ではありません',
    ]);
  });

  it('khớp khung trong câu theo thứ tự', () => {
    expect(skeletonInSentence('はです', '私は学生です。')).toBe(true);
    expect(skeletonInSentence('はじゃありません', 'わたしは先生じゃありません。')).toBe(true);
    expect(skeletonInSentence('ではありません', 'わたしは先生ではありません。')).toBe(true);
    expect(skeletonInSentence('も', '私は学生です。')).toBe(false);
  });

  it('chọn mẫu ngữ pháp dùng trong câu ví dụ', () => {
    const hits = matchGrammarsInExample('私は学生です。', [
      { id: 1, pattern: 'N1 は N2 です', meaning: 'N1 là N2' },
      { id: 2, pattern: 'N も', meaning: 'N cũng' },
      { id: 3, pattern: 'S ＋ か', meaning: 'câu hỏi' },
    ]);
    expect(hits.map((h) => h.id)).toEqual([1]);
    expect(grammarLessonHref(1, 1)).toBe('/grammar?lesson=1&g=1');
  });

  it('không gắn N1 の N2 vào câu chỉ có あの', () => {
    const hits = matchGrammarsInExample('あの方は木村さんです。', [
      { id: 1, pattern: 'N1 は N2 です', meaning: 'N1 là N2' },
      { id: 2, pattern: 'N1 の N2', meaning: 'N2 thuộc N1' },
      { id: 3, pattern: '～さん', meaning: 'anh/chị' },
    ]);
    expect(hits.map((h) => h.id).sort()).toEqual([1, 3]);
  });

  it('không khớp mẫu ～さん xuyên qua hậu tố ちゃん hoặc mẫu danh từ với tính từ i', () => {
    const metadata = [{ surface: 'かわいい', pos: 'tính từ i' }];
    const hits = matchGrammarsInExample(
      'さくらちゃんはかわいいです。',
      [
        { id: 1, pattern: 'N1 は N2 です', meaning: 'N1 là N2' },
        { id: 2, pattern: '～さん', meaning: 'anh / chị' },
      ],
      metadata,
    );

    expect(hits).toEqual([]);
  });

  it('vẫn khớp mẫu danh từ và hậu tố さん khi cấu trúc câu phù hợp', () => {
    const hits = matchGrammarsInExample('あの方は木村さんです。', [
      { id: 1, pattern: 'N1 は N2 です', meaning: 'N1 là N2' },
      { id: 2, pattern: '～さん', meaning: 'anh / chị' },
    ]);

    expect(hits.map((hit) => hit.id)).toEqual([1, 2]);
  });

  it('khớp mẫu động từ thể lịch sự trong câu ví dụ bài 4', () => {
    const hits = matchGrammarsInExample('毎朝六時に起きます。', [
      {
        id: 7642,
        pattern: 'V ます／V ません／V ました／V ませんでした',
        meaning: 'chia thì của động từ thể lịch sự',
      },
      {
        id: 7643,
        pattern: 'N（thời gian）に V',
        meaning: 'làm V vào lúc N',
      },
    ]);

    expect(hits.map((hit) => hit.id)).toEqual([7642, 7643]);
  });

  it('khớp mẫu thời gian khi câu dùng dạng khả năng/kính ngữ', () => {
    const hits = matchGrammarsInExample('先生は毎朝五時に起きられるそうです。', [
      {
        id: 7643,
        pattern: 'N（thời gian）に V',
        meaning: 'làm V vào lúc N',
      },
    ]);

    expect(hits.map((hit) => hit.id)).toEqual([7643]);
  });

  it('khớp mẫu giờ phút với cả số phút và chỉ có giờ', () => {
    expect(
      matchGrammarsInExample('ニューヨークは今午前4時です。', [
        { id: 7641, pattern: '今 ～時～分です', meaning: 'bây giờ là ~ giờ ~ phút' },
      ]),
    ).toHaveLength(1);
    expect(
      matchGrammarsInExample('今 何時ですか。…7時10分です。', [
        { id: 7641, pattern: '今 ～時～分です', meaning: 'bây giờ là ~ giờ ~ phút' },
      ]),
    ).toHaveLength(1);
  });
});