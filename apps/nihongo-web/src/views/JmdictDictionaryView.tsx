'use client';

import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { searchJmdict } from '../api';
import { JmdictAttribution } from '../components/VocabReading';
import type { JmdictEntryHit } from '../types/api';
import './JmdictDictionaryView.css';

const PAGE_SIZE = 20;

export default function JmdictDictionaryView({
  initialQuery = '',
}: {
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery.trim());
  const [page, setPage] = useState(1);
  const search = useQuery({
    queryKey: ['jmdict', activeQuery, page],
    queryFn: () => searchJmdict(activeQuery, page, PAGE_SIZE),
    enabled: activeQuery.length > 0,
  });

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActiveQuery(query.trim());
    setPage(1);
  }

  const entries = search.data?.data ?? [];
  const total = search.data?.total ?? 0;
  const pageCount = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="container jmdict-view">
      <header className="jmdict-header">
        <p className="jmdict-eyebrow">語彙 · JMdict</p>
        <h1 className="view-title">Từ điển tiếng Nhật</h1>
        <p>Tra cách viết, cách đọc và nghĩa tiếng Anh trong kho JMdict.</p>
      </header>

      <form className="jmdict-search-form" onSubmit={submitSearch}>
        <label className="sr-only" htmlFor="jmdict-search">Từ cần tra</label>
        <input
          id="jmdict-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nhập kanji, kana hoặc nghĩa tiếng Anh"
          autoComplete="off"
        />
        <button type="submit" disabled={search.isFetching}>
          Tra từ
        </button>
      </form>

      <section className="jmdict-results" aria-live="polite">
        {!activeQuery ? (
          <p className="jmdict-state">Nhập một từ để bắt đầu tra cứu.</p>
        ) : search.isPending ? (
          <p className="jmdict-state">Đang tra từ điển…</p>
        ) : search.isError ? (
          <p className="jmdict-state jmdict-state--error">
            Không thể tải từ điển: {search.error.message}
          </p>
        ) : entries.length === 0 ? (
          <p className="jmdict-state">Không tìm thấy mục từ phù hợp.</p>
        ) : (
          <>
            <p className="jmdict-count">{total.toLocaleString()} kết quả cho “{activeQuery}”</p>
            <div className="jmdict-entry-list">
              {entries.map((entry) => (
                <JmdictEntryCard entry={entry} key={entry.entSeq} />
              ))}
            </div>
            {pageCount > 1 ? (
              <nav className="jmdict-pagination" aria-label="Phân trang kết quả">
                <button
                  type="button"
                  disabled={page <= 1 || search.isFetching}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Trước
                </button>
                <span>Trang {page} / {pageCount}</span>
                <button
                  type="button"
                  disabled={page >= pageCount || search.isFetching}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Sau
                </button>
              </nav>
            ) : null}
          </>
        )}
      </section>

      <JmdictAttribution />
      <p className="jmdict-translation-note">
        Nghĩa hiển thị bằng tiếng Anh theo dữ liệu gốc; chưa phải bản dịch tiếng Việt.
      </p>
    </div>
  );
}

function JmdictEntryCard({ entry }: { entry: JmdictEntryHit }) {
  return (
    <article className="jmdict-entry">
      <header className="jmdict-entry-header">
        <h2 className="japanese-text">
          {entry.writtenForms.length > 0
            ? entry.writtenForms.join('、')
            : entry.readingForms.join('、')}
        </h2>
        {entry.readingForms.length > 0 ? (
          <p className="jmdict-readings japanese-text">{entry.readingForms.join('、')}</p>
        ) : null}
      </header>
      <ol className="jmdict-senses">
        {entry.entryData.senses.map((sense, index) => (
          <li key={`${entry.entSeq}-${index}`}>
            {sense.partOfSpeech.length > 0 ? (
              <span className="jmdict-pos">{sense.partOfSpeech.join(' · ')}</span>
            ) : null}
            <ul>
              {sense.glosses.map((gloss, glossIndex) => (
                <li key={`${entry.entSeq}-${index}-${glossIndex}`}>{gloss.text}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </article>
  );
}
