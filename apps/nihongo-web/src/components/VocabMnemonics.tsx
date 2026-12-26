'use client';

import type { Vocabulary } from '@/types/api';
import './VocabMnemonics.css';

type MnemonicVocab = Pick<
  Vocabulary,
  'mnemonicSound' | 'mnemonicSimilar' | 'mnemonicHanViet'
>;

const MNEMONIC_ROWS = [
  { key: 'mnemonicSound', label: 'Âm thanh', variant: 'sound' },
  { key: 'mnemonicSimilar', label: 'Từ giống nhau', variant: 'similar' },
  { key: 'mnemonicHanViet', label: 'Hán Việt', variant: 'hanviet' },
] as const;

/** Ba mẹo nhớ tự soạn (âm thanh tương tự, từ giống nhau, Hán Việt). Không có mẹo nào thì không vẽ. */
export default function VocabMnemonics({ vocab }: { vocab: MnemonicVocab }) {
  const rows = MNEMONIC_ROWS.map((row) => ({
    ...row,
    text: vocab[row.key]?.trim() ?? '',
  })).filter((row) => row.text);

  if (rows.length === 0) return null;

  return (
    <section className="vocab-mnemonics" aria-label="Mẹo nhớ từ vựng">
      <div className="vocab-mnemonics__head">
        <span className="vocab-mnemonics__title">Mẹo nhớ</span>
        <span className="vocab-mnemonics__hint">Tự soạn · liên tưởng để nhớ lâu</span>
      </div>
      <dl className="vocab-mnemonics__list">
        {rows.map((row) => (
          <div
            key={row.key}
            className={`vocab-mnemonics__row vocab-mnemonics__row--${row.variant}`}
          >
            <dt className="vocab-mnemonics__label">{row.label}</dt>
            <dd className="vocab-mnemonics__text">{row.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
