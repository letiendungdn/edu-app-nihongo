import { SYNONYM_GROUPS, type SynonymGroup } from './synonyms';
import type { HomophoneGroup } from './homophones';

export type VocabRelationEntry = {
  word: string;
  reading: string;
  meaning: string;
};

export type VocabHomophoneEntry = {
  kanji: string;
  meaning: string;
  meaningEn?: string | null;
  hanViet?: string | null;
  jlptLevel?: string | null;
};

export type VocabRelations = {
  homophones: VocabHomophoneEntry[];
  synonyms: VocabRelationEntry[];
};

type VocabLike = {
  kana: string;
  kanji?: string | null;
};

export function normalizeKana(kana: string): string {
  return (kana ?? '').replace(/[\s　]/g, '');
}

export function vocabWordCandidates(vocab: VocabLike): string[] {
  return [
    ...new Set(
      [(vocab.kanji ?? '').trim(), (vocab.kana ?? '').trim()].filter(Boolean),
    ),
  ];
}

export function vocabHomophoneKey(kana: string, kanji?: string | null): string {
  return `${normalizeKana(kana)}::${(kanji ?? '').trim()}`;
}

/** word → các từ đồng nghĩa liên quan (gồm cả chiều prompt ↔ answer). */
export function buildSynonymIndex(groups: SynonymGroup[] = SYNONYM_GROUPS) {
  const index = new Map<string, Map<string, VocabRelationEntry>>();

  const add = (from: string, entry: VocabRelationEntry) => {
    if (!from || !entry.word || from === entry.word) return;
    let related = index.get(from);
    if (!related) {
      related = new Map();
      index.set(from, related);
    }
    if (!related.has(entry.word)) related.set(entry.word, entry);
  };

  for (const group of groups) {
    const answerOption = group.options.find((option) => option.word === group.answer);
    if (!answerOption) continue;

    add(group.prompt, {
      word: group.answer,
      reading: answerOption.reading,
      meaning: answerOption.meaning,
    });
    add(group.answer, {
      word: group.prompt,
      reading: group.reading,
      meaning: group.meaning,
    });
  }

  return index;
}

const SYNONYM_INDEX = buildSynonymIndex();
const SYNONYM_WORDS = new Set(SYNONYM_INDEX.keys());

export function findVocabRelations(
  vocab: VocabLike,
  homophoneGroups: HomophoneGroup[],
): VocabRelations {
  const synonyms = new Map<string, VocabRelationEntry>();
  for (const candidate of vocabWordCandidates(vocab)) {
    for (const entry of SYNONYM_INDEX.get(candidate)?.values() ?? []) {
      synonyms.set(entry.word, entry);
    }
  }

  const homophones: VocabHomophoneEntry[] = [];
  const kana = normalizeKana(vocab.kana);
  const writing = (vocab.kanji ?? '').trim();
  if (writing) {
    const group = homophoneGroups.find(
      (g) => g.kana === kana && g.items.some((item) => (item.kanji ?? '').trim() === writing),
    );
    for (const item of group?.items ?? []) {
      if ((item.kanji ?? '').trim() === writing) continue;
      homophones.push({
        kanji: item.kanji ?? '',
        meaning: item.meaning,
        meaningEn: item.meaningEn,
        hanViet: item.hanViet,
        jlptLevel: item.jlptLevel,
      });
    }
  }

  return { homophones, synonyms: [...synonyms.values()] };
}

export type VocabRelationFlags = {
  synonymWords: ReadonlySet<string>;
  homophoneKeys: ReadonlySet<string>;
};

/** Tập khóa để đánh dấu nhanh trong danh sách từ của trang từ vựng. */
export function buildVocabRelationFlags(homophoneGroups: HomophoneGroup[]): VocabRelationFlags {
  const homophoneKeys = new Set<string>();
  for (const group of homophoneGroups) {
    for (const item of group.items) {
      if (item.kanji) homophoneKeys.add(vocabHomophoneKey(group.kana, item.kanji));
    }
  }
  return { synonymWords: SYNONYM_WORDS, homophoneKeys };
}

export function hasVocabSynonym(
  vocab: VocabLike,
  synonymWords: ReadonlySet<string>,
): boolean {
  return vocabWordCandidates(vocab).some((word) => synonymWords.has(word));
}

export function hasVocabHomophone(
  vocab: VocabLike,
  homophoneKeys: ReadonlySet<string>,
): boolean {
  const writing = (vocab.kanji ?? '').trim();
  if (!writing) return false;
  return homophoneKeys.has(vocabHomophoneKey(vocab.kana, writing));
}
