'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import StrokeOrder from '../components/StrokeOrder';
import { useIrregularReadingsQuery, useLessons } from '../hooks/queries';
import { getStrokeText } from '../utils/japanese';
import { kanaToRomaji } from '../utils/kanaToRomaji';
import {
  IRREGULAR_READING_CATEGORIES,
  IRREGULAR_READING_CATEGORY_MAP,
  type IrregularReadingCategoryId,
  type IrregularReadingEntry,
} from '../utils/irregularReadings';
import { playAudio } from '../utils/speech';
import './IrregularReadingsView.css';

type CategoryFilter = 'all' | IrregularReadingCategoryId;
type LevelFilter = 'all' | 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

const LEVELS: LevelFilter[] = ['all', 'N5', 'N4', 'N3', 'N2', 'N1'];
const SLOW_PLAYBACK_RATE = 0.55;

function matchesQuery(entry: IrregularReadingEntry, query: string): boolean {
  if (!query) return true;
  const category = IRREGULAR_READING_CATEGORY_MAP[entry.category];
  const haystack = [
    entry.kanji,
    entry.kana,
    entry.romaji,
    kanaToRomaji(entry.kana),
    entry.meaning,
    entry.note,
    entry.jlptLevel ?? '',
    category.label,
    category.ja,
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
}

function IrregularWritingModal({
  entry,
  hideMeaning,
  onClose,
  onStep,
}: {
  entry: IrregularReadingEntry;
  hideMeaning: boolean;
  onClose: () => void;
  onStep: (direction: -1 | 1) => void;
}) {
  const category = IRREGULAR_READING_CATEGORY_MAP[entry.category];

  useEffect(() => {
    playAudio(entry.kana, 'ja-JP');
  }, [entry.kana]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault();
        playAudio(entry.kana, 'ja-JP');
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onStep(-1);
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onStep(1);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [entry.kana, onClose, onStep]);

  const strokeText = getStrokeText(entry.kanji);
  const charCount = Math.max([...strokeText].length, 1);
  const strokeSize = Math.min(140, Math.max(48, Math.floor(320 / charCount)));

  return (
    <div
      className="irregular-writing-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`Cách viết ${entry.kanji}`}
      onClick={onClose}
    >
      <div className="irregular-writing-modal__card" onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          className="irregular-writing-modal__close"
          onClick={onClose}
          aria-label="Đóng"
        >
          ✕
        </button>
        <p className="irregular-writing-modal__kicker">
          <span>
            <span className="japanese-text">{category.ja}</span> · Cách viết
          </span>
          {entry.jlptLevel ? (
            <span className="irregular-writing-modal__level">{entry.jlptLevel}</span>
          ) : null}
        </p>
        <div className="irregular-writing-modal__nav">
          <button
            type="button"
            className="irregular-writing-modal__step"
            onClick={() => onStep(-1)}
            aria-label="Từ trước"
            title="Từ trước (←)"
          >
            ←
          </button>
          <div className="irregular-writing-modal__head">
            <h2 className="irregular-writing-modal__word japanese-text">{entry.kanji}</h2>
            <p className="irregular-writing-modal__reading japanese-text">{entry.kana}</p>
            <p className="irregular-writing-modal__romaji">{entry.romaji}</p>
          </div>
          <button
            type="button"
            className="irregular-writing-modal__step"
            onClick={() => onStep(1)}
            aria-label="Từ sau"
            title="Từ sau (→)"
          >
            →
          </button>
        </div>
        <p className="irregular-writing-modal__key-hint">
          ← → đổi từ · phím cách nghe · Esc đóng
        </p>
        <p
          className={`irregular-writing-modal__meaning${
            hideMeaning ? ' irregular-writing-modal__meaning--hidden' : ''
          }`}
        >
          {hideMeaning ? 'Nghĩa đang ẩn' : entry.meaning}
        </p>
        <div className="irregular-writing-modal__canvas">
          <StrokeOrder
            key={`${entry.kanji}-${entry.kana}`}
            text={entry.kanji}
            width={strokeSize}
            height={strokeSize}
            compact
          />
          <p className="irregular-writing-modal__hint">
            Nhấn vào từng chữ để xem lại nét viết.
          </p>
        </div>
        <div className="irregular-writing-modal__actions">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => playAudio(entry.kana, 'ja-JP')}
          >
            🔊 Nghe đọc
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => playAudio(entry.kana, 'ja-JP', { rate: SLOW_PLAYBACK_RATE })}
          >
            🐢 Nghe chậm
          </button>
        </div>
      </div>
    </div>
  );
}

function IrregularCard({
  entry,
  lessonNumber,
  hideMeaning,
  onShowWriting,
}: {
  entry: IrregularReadingEntry;
  lessonNumber?: number;
  hideMeaning: boolean;
  onShowWriting: (entry: IrregularReadingEntry) => void;
}) {
  const category = IRREGULAR_READING_CATEGORY_MAP[entry.category];

  return (
    <article className={`irregular-card irregular-card--${entry.category}`} data-category={entry.category}>
      <header className="irregular-card__head">
        <div className="irregular-card__badges">
          {entry.jlptLevel ? (
            <span className="irregular-card__level">{entry.jlptLevel}</span>
          ) : null}
          <span className="irregular-card__category">
            <span className="japanese-text">{category.ja}</span> · {category.label}
          </span>
        </div>
        <div className="irregular-card__actions">
          <button
            type="button"
            className="irregular-card__audio"
            onClick={() => playAudio(entry.kana, 'ja-JP')}
            title="Nghe phát âm"
            aria-label={`Nghe ${entry.kana}`}
          >
            🔊
          </button>
          <button
            type="button"
            className="irregular-card__audio"
            onClick={() => playAudio(entry.kana, 'ja-JP', { rate: SLOW_PLAYBACK_RATE })}
            title="Nghe chậm (0.55x)"
            aria-label={`Nghe chậm ${entry.kana}`}
          >
            🐢
          </button>
        </div>
      </header>

      <button
        type="button"
        className="irregular-card__main"
        onClick={() => onShowWriting(entry)}
        aria-label={`Xem cách viết ${entry.kanji}`}
      >
        <p className="irregular-card__kanji japanese-text">{entry.kanji}</p>
        <p className="irregular-card__kana japanese-text">{entry.kana}</p>
        <p className="irregular-card__romaji">{entry.romaji}</p>
        <span className="irregular-card__write-hint">✎ Xem cách viết</span>
      </button>

      {hideMeaning ? (
        <p className="irregular-card__meaning irregular-card__meaning--hidden">Nghĩa đang ẩn</p>
      ) : (
        <p className="irregular-card__meaning">{entry.meaning}</p>
      )}

      <p className="irregular-card__note">{entry.note}</p>

      <footer className="irregular-card__foot">
        {lessonNumber ? (
          <Link
            className="irregular-card__vocab-link"
            href={`/vocab?lesson=${lessonNumber}&word=${entry.id}`}
            aria-label={`Mở ${entry.kanji} trong Từ vựng`}
          >
            Bài {lessonNumber} · Mở từ vựng ↗
          </Link>
        ) : (
          <span className="irregular-card__source">Từ vựng trong CSDL</span>
        )}
      </footer>
    </article>
  );
}

export default function IrregularReadingsView() {
  const { data: entries = [], isLoading, isError, refetch } = useIrregularReadingsQuery();
  const { data: lessons = [] } = useLessons();
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [level, setLevel] = useState<LevelFilter>('all');
  const [query, setQuery] = useState('');
  const [hideMeaning, setHideMeaning] = useState(false);
  const [writingEntry, setWritingEntry] = useState<IrregularReadingEntry | null>(null);

  const lessonNumberById = useMemo(() => {
    const map = new Map<number, number>();
    for (const lesson of lessons) map.set(lesson.id, lesson.lessonNumber);
    return map;
  }, [lessons]);

  const categoryCounts = useMemo(() => {
    const counts: Record<IrregularReadingCategoryId, number> = { jukujikun: 0, ateji: 0 };
    for (const entry of entries) counts[entry.category] += 1;
    return counts;
  }, [entries]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredEntries = useMemo(
    () =>
      entries.filter(
        (entry) =>
          (category === 'all' || entry.category === category) &&
          (level === 'all' || entry.jlptLevel === level) &&
          matchesQuery(entry, normalizedQuery),
      ),
    [entries, category, level, normalizedQuery],
  );

  const hasActiveFilter =
    category !== 'all' || level !== 'all' || query.trim() !== '' || hideMeaning;

  const resetFilters = () => {
    setCategory('all');
    setLevel('all');
    setQuery('');
    setHideMeaning(false);
  };

  const closeWritingModal = useCallback(() => setWritingEntry(null), []);

  const stepWritingEntry = useCallback(
    (direction: -1 | 1) => {
      setWritingEntry((current) => {
        if (!current || filteredEntries.length === 0) return current;
        const index = filteredEntries.findIndex(
          (item) => item.kanji === current.kanji && item.kana === current.kana,
        );
        if (index < 0) return current;
        return filteredEntries[
          (index + direction + filteredEntries.length) % filteredEntries.length
        ];
      });
    },
    [filteredEntries],
  );

  return (
    <div className="container irregular-readings-view">
      <header className="irregular-readings-header">
        <p className="irregular-readings-kicker">熟字訓 · 当て字 · Viết một kiểu, đọc một kiểu</p>
        <h1 className="view-title">Từ có cách đọc đặc biệt</h1>
        <p className="irregular-readings-subtitle">
          <span className="japanese-text">二十歳</span> viết là “hai mươi tuổi” nhưng đọc{' '}
          <span className="japanese-text">はたち</span>, không đọc <span className="japanese-text">にじゅっさい</span>.
          Đây là những từ vựng trong CSDL của app có cách đọc không suy ra được từ chữ Hán. Bấm
          🔊 để nghe, 🐢 để nghe chậm. Xem thêm{' '}
          <Link href="/similar-sounds">Từ gần âm</Link> và{' '}
          <Link href="/pronunciation-rules">Quy tắc phát âm</Link>.
        </p>
        <p className="irregular-readings-note">
          <strong>Nguồn dữ liệu:</strong> chữ Hán, kana, romaji, nghĩa, cấp JLPT và bài học được
          lấy từ bảng từ vựng trong CSDL của app; phần phân loại 熟字訓/当て字 và chú thích cách
          đọc được biên soạn để luyện tập. Từ nào chưa có trong CSDL sẽ không hiện ở đây.
        </p>
      </header>

      <section className="irregular-readings-guide" aria-label="Nhóm cách đọc đặc biệt">
        <button
          type="button"
          className={`irregular-readings-guide-card${category === 'all' ? ' is-active' : ''}`}
          onClick={() => setCategory('all')}
          aria-pressed={category === 'all'}
        >
          <span className="irregular-readings-guide-card__top">
            <span className="irregular-readings-guide-card__ja japanese-text">すべて</span>
            <span className="irregular-readings-guide-card__count">
              {isLoading ? '…' : `${entries.length} từ`}
            </span>
          </span>
          <strong>Tất cả</strong>
          <span className="irregular-readings-guide-card__desc">
            Gồm cả 熟字訓 và 当て字 đang có trong CSDL.
          </span>
        </button>
        {IRREGULAR_READING_CATEGORIES.map((item) => {
          const active = category === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`irregular-readings-guide-card${active ? ' is-active' : ''}`}
              onClick={() => setCategory(active ? 'all' : item.id)}
              aria-pressed={active}
            >
              <span className="irregular-readings-guide-card__top">
                <span className="irregular-readings-guide-card__ja japanese-text">{item.ja}</span>
                <span className="irregular-readings-guide-card__count">
                  {isLoading ? '…' : `${categoryCounts[item.id]} từ`}
                </span>
              </span>
              <strong>{item.label}</strong>
              <span className="irregular-readings-guide-card__desc">{item.description}</span>
            </button>
          );
        })}
      </section>

      <section className="irregular-readings-toolbar" aria-label="Lọc từ đọc đặc biệt">
        <div className="irregular-readings-search-row">
          <label className="irregular-readings-search">
            <span className="irregular-readings-search__icon" aria-hidden="true">
              検
            </span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm kanji, kana, romaji, nghĩa hoặc chú thích…"
              aria-label="Tìm từ đọc đặc biệt"
            />
          </label>
          <div className="irregular-readings-levels" role="group" aria-label="Lọc theo JLPT">
            {LEVELS.map((item) => (
              <button
                key={item}
                type="button"
                className={level === item ? 'is-active' : ''}
                onClick={() => setLevel(item)}
                aria-pressed={level === item}
              >
                {item === 'all' ? 'Tất cả' : item}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`irregular-readings-toggle${hideMeaning ? ' is-active' : ''}`}
            onClick={() => setHideMeaning((value) => !value)}
            aria-pressed={hideMeaning}
          >
            ◉ {hideMeaning ? 'Hiện nghĩa' : 'Ẩn nghĩa'}
          </button>
          {hasActiveFilter ? (
            <button type="button" className="irregular-readings-reset" onClick={resetFilters}>
              Xóa lọc
            </button>
          ) : null}
        </div>
      </section>

      <div className="irregular-readings-summary" role="status">
        {isLoading
          ? 'Đang tải từ vựng từ CSDL…'
          : (
            <>
              Hiển thị <strong>{filteredEntries.length}</strong> / {entries.length} từ
              {category !== 'all'
                ? ` · ${IRREGULAR_READING_CATEGORY_MAP[category].ja} ${IRREGULAR_READING_CATEGORY_MAP[category].label}`
                : ''}
              {level !== 'all' ? ` · ${level}` : ''}
            </>
          )}
      </div>

      {isError ? (
        <div className="empty-state irregular-readings-empty">
          <p>Không tải được từ vựng từ CSDL.</p>
          <button type="button" className="btn btn-outline" onClick={() => void refetch()}>
            Thử lại
          </button>
        </div>
      ) : isLoading ? (
        <div className="empty-state irregular-readings-empty">
          <p>Đang tải từ vựng từ CSDL…</p>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="empty-state irregular-readings-empty">
          <p>Không tìm thấy từ phù hợp.</p>
          <button type="button" className="btn btn-outline" onClick={resetFilters}>
            Xóa bộ lọc
          </button>
        </div>
      ) : (
        <div className="irregular-readings-grid">
          {filteredEntries.map((entry) => (
            <IrregularCard
              key={`${entry.kanji}-${entry.kana}`}
              entry={entry}
              lessonNumber={lessonNumberById.get(entry.lessonId)}
              hideMeaning={hideMeaning}
              onShowWriting={setWritingEntry}
            />
          ))}
        </div>
      )}

      {writingEntry ? (
        <IrregularWritingModal
          entry={writingEntry}
          hideMeaning={hideMeaning}
          onClose={closeWritingModal}
          onStep={stepWritingEntry}
        />
      ) : null}
    </div>
  );
}
