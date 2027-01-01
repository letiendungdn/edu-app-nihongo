'use client';

import { useEffect, useId, useState } from 'react';
import type { Vocabulary } from '@/types/api';
import './VocabMnemonics.css';

type MnemonicVocab = Pick<
  Vocabulary,
  'mnemonicSound' | 'mnemonicSimilar' | 'mnemonicHanViet'
>;

const STORAGE_KEY = 'nihongo-vocab-mnemonics-open';

const MNEMONIC_ROWS = [
  { key: 'mnemonicSound', label: 'Âm thanh', variant: 'sound' },
  { key: 'mnemonicSimilar', label: 'Từ giống nhau', variant: 'similar' },
  { key: 'mnemonicHanViet', label: 'Hán Việt', variant: 'hanviet' },
] as const;

/** Ba mẹo nhớ tự soạn (âm thanh tương tự, từ giống nhau, Hán Việt). Không có mẹo nào thì không vẽ. */
export default function VocabMnemonics({ vocab }: { vocab: MnemonicVocab }) {
  const [open, setOpen] = useState(true);
  const listId = useId();
  const rows = MNEMONIC_ROWS.map((row) => ({
    ...row,
    text: vocab[row.key]?.trim() ?? '',
  })).filter((row) => row.text);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === '0') setOpen(false);
    } catch {
      /* localStorage không khả dụng thì giữ mặc định mở */
    }
  }, []);

  if (rows.length === 0) return null;

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        /* bỏ qua nếu không ghi được localStorage */
      }
      return next;
    });
  };

  return (
    <section
      className={`vocab-mnemonics${open ? '' : ' vocab-mnemonics--collapsed'}`}
      aria-label="Mẹo nhớ từ vựng"
    >
      <div className="vocab-mnemonics__head">
        <div className="vocab-mnemonics__heading">
          <span className="vocab-mnemonics__title">Mẹo nhớ</span>
          <span className="vocab-mnemonics__hint">Tự soạn · liên tưởng để nhớ lâu</span>
        </div>
        <button
          type="button"
          className="vocab-mnemonics__toggle"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={open ? 'Ẩn mẹo nhớ' : 'Mở mẹo nhớ'}
          title={open ? 'Ẩn mẹo nhớ' : 'Mở mẹo nhớ'}
          onClick={toggleOpen}
        >
          <span>{open ? 'Ẩn' : 'Mở'}</span>
          <span className="vocab-mnemonics__chevron" aria-hidden="true">
            {open ? '▴' : '▾'}
          </span>
        </button>
      </div>
      {open ? (
        <dl id={listId} className="vocab-mnemonics__list">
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
      ) : null}
    </section>
  );
}
