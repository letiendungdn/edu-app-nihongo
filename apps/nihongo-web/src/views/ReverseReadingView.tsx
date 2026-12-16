'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { playAudio } from '../utils/speech';
import { REVERSE_READING_PAIRS, type ReverseReadingSide } from '../utils/reverseReadingPairs';
import './ReverseReadingView.css';

const MAX_MEANINGS = 3;

export default function ReverseReadingView() {
  const [query, setQuery] = useState('');
  const pairs = REVERSE_READING_PAIRS;

  const filteredPairs = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    if (!search) return pairs;
    return pairs.filter((pair) => {
      const entries = [...pair.forward.entries, ...pair.backward.entries];
      return [pair.forward.kana, pair.backward.kana, ...entries.flatMap((entry) => [
        entry.kanji ?? '',
        entry.meaning,
      ])]
        .join(' ')
        .toLocaleLowerCase()
        .includes(search);
    });
  }, [pairs, query]);

  return (
    <div className="container reverse-reading-view">
      <header className="reverse-reading-header">
        <p className="reverse-reading-eyebrow">語彙 · Chơi với cách đọc</p>
        <h1 className="view-title">Từ vựng đọc xuôi, đọc ngược</h1>
        <p>
          Một cách đọc tiếng Nhật, khi đảo thứ tự các nhịp mora, lại thành cách đọc của một từ
          khác. Hai chiều đều có nghĩa riêng.
        </p>
      </header>

      <section className="reverse-reading-note glass-panel" aria-labelledby="reverse-reading-note-title">
        <div className="reverse-reading-note-mark" aria-hidden="true">↔</div>
        <div>
          <h2 id="reverse-reading-note-title">Đảo theo nhịp đọc, không đảo từng ký tự</h2>
          <p>
            Kana nhỏ đi cùng kana đứng trước để tạo thành một nhịp: <span className="japanese-text">きょう</span>
            {' '}gồm <span className="japanese-text">きょ・う</span>. Ví dụ{' '}
            <span className="japanese-text">いか</span> (mực) đảo thành{' '}
            <span className="japanese-text">かい</span> (sò, ốc). Một số cặp còn đổi cả từ loại.
            {' '}Mục có trong app mở thẳng bài học; mục chưa có sẽ mở tra cứu Jisho.
          </p>
        </div>
      </section>

      <section className="reverse-reading-catalog glass-panel" aria-labelledby="reverse-reading-catalog-title">
        <div className="reverse-reading-toolbar">
          <div>
            <h2 id="reverse-reading-catalog-title">Các cặp từ đảo cách đọc</h2>
            <p aria-live="polite">
              {`${filteredPairs.length} cặp${query.trim() ? ` / ${pairs.length}` : ''}`}
            </p>
          </div>
          <input
            className="reverse-reading-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm kana, kanji hoặc nghĩa…"
            aria-label="Tìm cặp từ đọc xuôi ngược"
          />
        </div>

        {filteredPairs.length === 0 ? (
          <p className="reverse-reading-state">Không tìm thấy cặp từ phù hợp.</p>
        ) : (
          <div className="reverse-reading-grid">
            {filteredPairs.map((pair) => (
              <article className="reverse-reading-card" key={pair.id}>
                <ReverseReadingSideView side={pair.forward} />
                <div className="reverse-reading-arrow" aria-label="đọc ngược thành">↔</div>
                <ReverseReadingSideView side={pair.backward} />
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ReverseReadingSideView({
  side,
}: {
  side: ReverseReadingSide;
}) {
  const meanings = [...new Set(side.entries.map((entry) => entry.meaning.trim()).filter(Boolean))];
  const shownMeanings = meanings.slice(0, MAX_MEANINGS);
  const entry = side.entries[0];
  const hasAppVocabulary = entry?.vocabId != null && entry.lessonNumber != null;
  const vocabularyHref = hasAppVocabulary
    ? `/vocab?lesson=${entry.lessonNumber}&word=${entry.vocabId}`
    : `https://jisho.org/search/${encodeURIComponent(`${side.kana} #words`)}`;

  return (
    <div className="reverse-reading-side">
      <p className="reverse-reading-kana japanese-text">{side.kana}</p>
      {side.entries[0]?.romaji ? <p className="reverse-reading-romaji">{side.entries[0].romaji}</p> : null}
      <ul className="reverse-reading-meanings">
        {shownMeanings.map((meaning) => {
          const entry = side.entries.find((candidate) => candidate.meaning.trim() === meaning);
          return (
            <li key={`${entry?.kanji ?? ''}-${meaning}`}>
              {entry?.kanji ? <span className="japanese-text">{entry.kanji} · </span> : null}
              {meaning}
            </li>
          );
        })}
      </ul>
      {meanings.length > MAX_MEANINGS ? (
        <p className="reverse-reading-extra">và {meanings.length - MAX_MEANINGS} nghĩa khác</p>
      ) : null}
      <Link
        className="reverse-reading-vocab-link"
        href={vocabularyHref}
        aria-label={
          hasAppVocabulary
            ? `Mở ${entry.kanji} trong Từ vựng`
            : `Tra ${side.kana} trong Jisho`
        }
        title={hasAppVocabulary ? 'Mở mục từ trong ứng dụng' : 'Tra mục từ trong Jisho'}
        target={hasAppVocabulary ? undefined : '_blank'}
        rel={hasAppVocabulary ? undefined : 'noopener noreferrer'}
      >
        {hasAppVocabulary ? 'Mở từ vựng' : 'Tra Jisho'} ↗
      </Link>
      <button
        type="button"
        className="reverse-reading-listen"
        aria-label={`Nghe ${side.kana}`}
        title={`Nghe ${side.kana}`}
        onClick={() => playAudio(side.kana, 'ja-JP')}
      >
        🔊 Nghe
      </button>
    </div>
  );
}
