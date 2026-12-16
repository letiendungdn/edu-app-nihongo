import { splitKanaIntoMora } from './kana';

export type ReverseReadingEntry = {
  kanji: string;
  romaji: string;
  meaning: string;
  vocabId?: number;
  lessonNumber?: number;
};

export type ReverseReadingSide = {
  kana: string;
  entries: ReverseReadingEntry[];
};

export type ReverseReadingPair = {
  id: string;
  forward: ReverseReadingSide;
  backward: ReverseReadingSide;
};

function normalizeKana(kana: string): string | null {
  const compact = kana.normalize('NFKC').replace(/[\s　]/g, '');
  if (!compact || !/^[\u3041-\u3096\u309D-\u309F\u30A1-\u30F6\u30FD-\u30FEー]+$/u.test(compact)) {
    return null;
  }

  return Array.from(compact, (character) => {
    const code = character.codePointAt(0);
    if (code != null && ((code >= 0x30a1 && code <= 0x30f6) || (code >= 0x30fd && code <= 0x30fe))) {
      return String.fromCodePoint(code - 0x60);
    }
    return character;
  }).join('');
}

export function reverseKanaMora(kana: string): string | null {
  const normalized = normalizeKana(kana);
  if (!normalized) return null;

  return splitKanaIntoMora(normalized)
    .map((mora) => mora.text)
    .reverse()
    .join('');
}

function word(
  kana: string,
  kanji: string,
  romaji: string,
  meaning: string,
  vocab?: { id: number; lessonNumber: number },
): ReverseReadingSide {
  return {
    kana,
    entries: [
      {
        kanji,
        romaji,
        meaning,
        vocabId: vocab?.id,
        lessonNumber: vocab?.lessonNumber,
      },
    ],
  };
}

function pair(forward: ReverseReadingSide, backward: ReverseReadingSide): ReverseReadingPair {
  return { id: `${forward.kana}-${backward.kana}`, forward, backward };
}

export const REVERSE_READING_PAIRS: ReverseReadingPair[] = [
  pair(word('いか', '烏賊', 'ika', 'mực'), word('かい', '貝', 'kai', 'sò, ốc')),
  pair(word('いえ', '家', 'ie', 'nhà'), word('えい', 'エイ', 'ei', 'cá đuối')),
  pair(word('いる', '居る', 'iru', 'có mặt, tồn tại (người/động vật)'), word('るい', '類', 'rui', 'loại, chủng loại')),
  pair(word('かお', '顔', 'kao', 'khuôn mặt'), word('おか', '丘', 'oka', 'đồi')),
  pair(word('かさ', '傘', 'kasa', 'ô, dù', { id: 27034, lessonNumber: 2 }), word('さか', '坂', 'saka', 'con dốc')),
  pair(word('かし', '菓子', 'kashi', 'bánh kẹo'), word('しか', '鹿', 'shika', 'con nai')),
  pair(word('かた', '肩', 'kata', 'vai'), word('たか', '鷹', 'taka', 'chim ưng')),
  pair(word('きく', '聞く', 'kiku', 'nghe, hỏi'), word('くき', '茎', 'kuki', 'thân cây')),
  pair(word('くつ', '靴', 'kutsu', 'giày', { id: 27091, lessonNumber: 3 }), word('つく', '付く', 'tsuku', 'dính, gắn vào')),
  pair(word('くま', '熊', 'kuma', 'con gấu'), word('まく', '巻く', 'maku', 'quấn, cuộn')),
  pair(word('さけ', '鮭', 'sake', 'cá hồi'), word('けさ', '今朝', 'kesa', 'sáng nay', { id: 27146, lessonNumber: 4 })),
  pair(word('すき', '好き', 'suki', 'thích; điều yêu thích'), word('きす', 'キス', 'kisu', 'nụ hôn')),
  pair(word('ちか', '地下', 'chika', 'dưới mặt đất; tầng hầm', { id: 27095, lessonNumber: 3 }), word('かち', '価値', 'kachi', 'giá trị')),
  pair(word('なす', '茄子', 'nasu', 'cà tím'), word('すな', '砂', 'suna', 'cát')),
  pair(word('なみ', '波', 'nami', 'sóng'), word('みな', '皆', 'mina', 'mọi người; tất cả')),
  pair(word('にく', '肉', 'niku', 'thịt', { id: 27267, lessonNumber: 6 }), word('くに', '国', 'kuni', 'đất nước')),
  pair(word('にわ', '庭', 'niwa', 'khu vườn', { id: 27284, lessonNumber: 6 }), word('わに', '鰐', 'wani', 'cá sấu')),
  pair(word('みせ', '店', 'mise', 'cửa hàng', { id: 27283, lessonNumber: 6 }), word('せみ', '蝉', 'semi', 've sầu')),
];
