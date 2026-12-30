'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useUniqueVocabQuery } from '../hooks/queries';
import type { UniqueVocabulary } from '../types/api';
import { JmdictAttribution, SpeakEnglishButton } from '../components/VocabReading';
import './VocabLessonListView.css';
import './UniqueVocabView.css';

type SortKey = 'lesson' | 'word' | 'jlpt';
type SortDir = 'asc' | 'desc';

const JLPT_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const;
const JLPT_RANK: Record<string, number> = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 };
const BOOK_ORDER = ['MINNA', 'KLL', 'JLPT', 'SOUMATOME', 'SHINKANZEN', 'TRY'];
const BOOK_LABELS: Record<string, string> = {
  MINNA: 'Minna',
  KLL: 'Look and Learn',
  JLPT: 'Kho JLPT',
  SOUMATOME: 'Sou Matome',
  SHINKANZEN: 'Shinkanzen',
  TRY: 'TRY!',
};
const PAGE_SIZE = 100;

function bookCode(textbook: string | null | undefined): string {
  return textbook || 'JLPT';
}

function bookName(code: string): string {
  return BOOK_LABELS[code] ?? code;
}

function bookRank(code: string): number {
  const index = BOOK_ORDER.indexOf(code);
  return index === -1 ? 99 : index;
}

function jlptRank(level: string | null): number {
  return level ? (JLPT_RANK[level] ?? 99) : 99;
}

function writtenForm(word: UniqueVocabulary): string {
  return word.kanji?.trim() || word.kana;
}

function matchesWord(word: UniqueVocabulary, query: string): boolean {
  const haystack = [
    word.kanji,
    word.kana,
    word.romaji,
    word.meaning,
    word.meaningEn,
    jlptRank(word.jlptLevel) === 99 ? '' : word.jlptLevel,
    ...word.placements.flatMap((place) => [
      place.book,
      bookName(place.book),
      String(place.lessonNumber),
      place.title,
    ]),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
}

function compareWords(
  a: UniqueVocabulary,
  b: UniqueVocabulary,
  key: SortKey,
  dir: SortDir,
): number {
  if (key === 'jlpt') {
    const unsetA = jlptRank(a.jlptLevel) === 99;
    const unsetB = jlptRank(b.jlptLevel) === 99;
    if (unsetA !== unsetB) return unsetA ? 1 : -1;
  }
  const delta =
    key === 'lesson'
      ? bookRank(bookCode(a.lesson.textbook)) -
          bookRank(bookCode(b.lesson.textbook)) ||
        a.lesson.lessonNumber - b.lesson.lessonNumber
      : key === 'word'
        ? writtenForm(a).localeCompare(writtenForm(b), 'ja')
        : jlptRank(a.jlptLevel) - jlptRank(b.jlptLevel);
  if (delta !== 0) return dir === 'asc' ? delta : -delta;
  return (
    writtenForm(a).localeCompare(writtenForm(b), 'ja') ||
    bookRank(bookCode(a.lesson.textbook)) -
      bookRank(bookCode(b.lesson.textbook)) ||
    a.lesson.lessonNumber - b.lesson.lessonNumber ||
    a.id - b.id
  );
}

export default function UniqueVocabView() {
  const { data, isLoading, isError } = useUniqueVocabQuery();
  const words = data?.data ?? [];
  const [query, setQuery] = useState('');
  const [jlpt, setJlpt] = useState<'all' | (typeof JLPT_LEVELS)[number]>('all');
  const [book, setBook] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('lesson');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [page, setPage] = useState(1);

  const bookOptions = useMemo(() => {
    const present = new Set<string>();
    for (const word of words) {
      for (const place of word.placements) present.add(place.book);
    }
    const ordered = BOOK_ORDER.filter((code) => present.has(code));
    for (const code of present) {
      if (!ordered.includes(code)) ordered.push(code);
    }
    return ordered;
  }, [words]);

  const bookScoped = useMemo(
    () =>
      book === 'all'
        ? words
        : words.filter((word) => word.placements.some((place) => place.book === book)),
    [words, book],
  );

  const levelCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const word of bookScoped) {
      if (!word.jlptLevel) continue;
      counts.set(word.jlptLevel, (counts.get(word.jlptLevel) ?? 0) + 1);
    }
    return counts;
  }, [bookScoped]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = bookScoped.filter((word) => {
      if (jlpt !== 'all' && word.jlptLevel !== jlpt) return false;
      if (q && !matchesWord(word, q)) return false;
      return true;
    });
    return [...filtered].sort((a, b) => compareWords(a, b, sortKey, sortDir));
  }, [bookScoped, jlpt, query, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [query, jlpt, book, sortKey, sortDir]);

  const start = (safePage - 1) * PAGE_SIZE;
  const pageRows = visible.slice(start, start + PAGE_SIZE);
  const end = start + pageRows.length;

  function onSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    setSortDir('asc');
  }

  const sortMark = (key: SortKey) =>
    sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  return (
    <div className="container vocab-lesson-list">
      <header className="vocab-lesson-list__header">
        <div className="vocab-lesson-list__title-row">
          <div>
            <h1 className="view-title">Tất cả từ vựng</h1>
            <p className="vocab-lesson-list__meta">
              {words.length > 0 ? (
                <>
                  <strong>{`${visible.length} từ`}</strong>
                  {visible.length !== words.length ? <span>{` trong ${words.length}`}</span> : null}
                  {' · đã gộp trùng giữa các sách'}
                </>
              ) : (
                'Danh sách tổng hợp từ vựng, đã gộp trùng giữa các sách'
              )}
            </p>
          </div>
          <nav className="vocab-lesson-list__links" aria-label="Học từ vựng">
            <Link href="/vocab/list" className="btn btn-outline btn-sm vocab-lesson-list__chip">
              <span aria-hidden="true">←</span> Chọn bài
            </Link>
            <Link href="/vocab/katakana" className="btn btn-outline btn-sm vocab-lesson-list__chip">
              <span className="vocab-lesson-list__chip-icon japanese-text" aria-hidden="true">片</span> Từ katakana
            </Link>
          </nav>
        </div>
        <div className="vocab-lesson-list__toolbar">
          <input
            type="search"
            className="vocab-lesson-list__search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Lọc từ, cách đọc, nghĩa, sách, bài"
            aria-label="Lọc từ vựng tổng hợp"
          />
          <label className="vocab-unique-book-filter">
            <span className="sr-only">Lọc theo sách</span>
            <select
              className="select-input"
              value={book}
              onChange={(event) => setBook(event.target.value)}
              aria-label="Lọc theo sách"
            >
              <option value="all">Mọi sách</option>
              {bookOptions.map((code) => (
                <option key={code} value={code}>
                  {bookName(code)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="vocab-lesson-list__levels" role="group" aria-label="Lọc theo cấp JLPT">
          <button
            type="button"
            className="vocab-lesson-list__level"
            aria-pressed={jlpt === 'all'}
            onClick={() => setJlpt('all')}
          >
            {`Tất cả · ${bookScoped.length}`}
          </button>
          {JLPT_LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              className="vocab-lesson-list__level"
              aria-pressed={jlpt === level}
              onClick={() => setJlpt(level)}
            >
              {`${level} · ${levelCounts.get(level) ?? 0}`}
            </button>
          ))}
        </div>
      </header>

      {isLoading && <p className="vocab-lesson-list__status">Đang tải danh sách từ vựng...</p>}
      {isError && <p className="vocab-lesson-list__status">Không tải được danh sách từ vựng.</p>}

      {!isLoading && !isError && visible.length === 0 && (
        <p className="vocab-lesson-list__status">Không có từ khớp bộ lọc.</p>
      )}

      {!isLoading && !isError && visible.length > 0 && (
        <>
          <div className="vocab-lesson-list__table-wrap">
            <table className="vocab-lesson-list__table vocab-unique-table">
              <thead>
                <tr>
                  <th
                    aria-sort={
                      sortKey === 'lesson' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'
                    }
                  >
                    <button
                      type="button"
                      className="vocab-lesson-list__sort"
                      aria-pressed={sortKey === 'lesson'}
                      onClick={() => onSort('lesson')}
                    >
                      {`Sách / Bài${sortMark('lesson')}`}
                    </button>
                  </th>
                  <th
                    aria-sort={
                      sortKey === 'word' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'
                    }
                  >
                    <button
                      type="button"
                      className="vocab-lesson-list__sort"
                      aria-pressed={sortKey === 'word'}
                      onClick={() => onSort('word')}
                    >
                      {`Từ${sortMark('word')}`}
                    </button>
                  </th>
                  <th>Romaji</th>
                  <th>Nghĩa</th>
                  <th lang="en">Tiếng Anh</th>
                  <th
                    aria-sort={
                      sortKey === 'jlpt' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'
                    }
                  >
                    <button
                      type="button"
                      className="vocab-lesson-list__sort"
                      aria-pressed={sortKey === 'jlpt'}
                      onClick={() => onSort('jlpt')}
                    >
                      {`JLPT${sortMark('jlpt')}`}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((word, index) => (
                  <tr key={word.id}>
                    <td>
                      <div className="vocab-unique-sources">
                        {word.placements.map((place) => (
                          <Link
                            key={`${place.book}-${place.lessonNumber}`}
                            href={`/vocab/list?lesson=${place.lessonNumber}`}
                            className="vocab-unique-source"
                            title={
                              place.title?.trim() ||
                              `${bookName(place.book)} · Bài ${place.lessonNumber}`
                            }
                          >
                            {bookName(place.book)} · Bài {place.lessonNumber}
                          </Link>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className="vocab-lesson-list__word vocab-lesson-list__word--strong japanese-text">
                        {word.kanji || word.kana}
                      </span>
                      {word.kanji ? (
                        <span className="vocab-unique-sub japanese-text">{word.kana}</span>
                      ) : null}
                    </td>
                    <td>{word.romaji}</td>
                    <td>{word.meaning}</td>
                    <td lang="en">
                      {word.meaningEn ? <SpeakEnglishButton text={word.meaningEn} /> : '—'}
                      {word.meaningEn && word.meaningEnSource === 'ai' ? (
                        <span
                          className="vocab-extra__ai"
                          title="Nghĩa tiếng Anh do máy dịch, có thể chưa chính xác"
                        >
                          dịch máy
                        </span>
                      ) : null}
                    </td>
                    <td>{word.jlptLevel ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="vocab-unique-footer">
            <span className="vocab-unique-page-info">
              Hiển thị {start + 1}–{end} / {visible.length} từ
            </span>
            {totalPages > 1 ? (
              <div className="vocab-unique-pagination">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage(Math.max(1, safePage - 1))}
                >
                  ← Trước
                </button>
                <span className="vocab-unique-page-info">
                  Trang {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage(Math.min(totalPages, safePage + 1))}
                >
                  Sau →
                </button>
              </div>
            ) : null}
          </div>
          {pageRows.some((word) => word.meaningEnSource === 'jmdict') ? <JmdictAttribution /> : null}
        </>
      )}
    </div>
  );
}
