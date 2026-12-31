'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import LessonSelector from '../components/LessonSelector';
import TextbookFrameworkNote from '../components/TextbookFrameworkNote';
import PlayAllButton from '../components/PlayAllButton';
import StrokeOrder from '../components/StrokeOrder';
import VocabPicture from '../components/VocabPicture';
import { kanjiCharsOf, useKanjiStructure } from '../contexts/KanjiStructureContext';
import { useVocabRelationFlags } from '../hooks/useVocabRelationFlags';
import { usePlayAll } from '../hooks/usePlayAll';
import { useLessons, useVocab, useVocabGroup } from '../hooks/queries';
import { resolveVocabImage } from '@edu/vocab-images';
import { getStrokeText } from '../utils/japanese';
import { isKanji } from '../utils/kanji-structure';
import { meaningForSpeech, playAudio, speakJapaneseThenMeaning } from '../utils/speech';
import { lessonHeading, lessonShortLabel, splitLessonHeading } from '../utils/lessonHeading';
import {
  groupLessonsForVocabGroup,
  parseVocabGroupKey,
  vocabGroupLabel,
  type VocabGroupKey,
} from '../utils/vocabGroups';
import { getVocabExamples } from '../utils/vocabPatternExample';
import KanjiStructureButton from '../components/KanjiStructureButton';
import SpeakerIcon from '../components/SpeakerIcon';
import VocabRelationBadges from '../components/VocabRelationBadges';
import PronunciationHint from '../components/PronunciationHint';
import { ExampleEnglish, JmdictAttribution, SpeakEnglishButton, VocabExtraMeanings } from '../components/VocabReading';
import type { Vocabulary } from '../types/api';
import './VocabLessonListView.css';

function speakWord(vocab: Vocabulary) {
  speakJapaneseThenMeaning(vocab.kana, vocab.meaning);
}

function strokeBoxSize(text: string, withPicture: boolean): number {
  const count = Math.max(1, [...getStrokeText(text)].length);
  const available = withPicture ? 600 : 860;
  const size = Math.floor((available - (count - 1) * 12) / count);
  const cap = withPicture ? (count === 1 ? 240 : 168) : count === 1 ? 300 : 220;
  return Math.max(88, Math.min(cap, size));
}

type StrokeField = 'kanji' | 'kana';

type StrokeFocus = {
  vocabId: number;
  field: StrokeField;
};

function WritingWord({
  text,
  emphasize,
  onOpen,
}: {
  text: string;
  emphasize?: boolean;
  onOpen: () => void;
}) {
  if (!getStrokeText(text)) {
    return <span className="japanese-text">{text || '—'}</span>;
  }

  return (
    <button
      type="button"
      className={`vocab-lesson-list__word japanese-text${emphasize ? ' vocab-lesson-list__word--strong' : ''}`}
      aria-label={`Xem cách viết ${text}`}
      onClick={onOpen}
    >
      {text}
    </button>
  );
}

function StrokeModal({
  vocab,
  field,
  order,
  onClose,
  onStep,
}: {
  vocab: Vocabulary;
  field: StrokeField;
  order: number;
  onClose: () => void;
  onStep: (direction: -1 | 1) => void;
}) {
  const { openKanjiStructure } = useKanjiStructure();
  const kanji = vocab.kanji?.trim() ?? '';
  const kana = vocab.kana.trim();
  const kanjiStroke = getStrokeText(kanji);
  const kanaStroke = getStrokeText(kana);
  // Cột nào vừa bấm thì vẽ cột đó. Từ chỉ có kana thì cột Kanji cũng rơi về kana.
  const script: StrokeField = field === 'kana' || !kanjiStroke ? 'kana' : 'kanji';
  const headline = script === 'kanji' ? kanji : kana;
  const counterpart =
    script === 'kanji'
      ? kanaStroke && kanaStroke !== kanjiStroke
        ? kana
        : ''
      : kanjiStroke && kanjiStroke !== kanaStroke
        ? kanji
        : '';
  const analyzable = script === 'kanji' && kanjiCharsOf(headline).length > 0;
  const illustration = resolveVocabImage({
    word: vocab.romaji,
    meaning: vocab.meaning,
    kana: vocab.kana,
    kanji: vocab.kanji,
    imageUrl: vocab.imageUrl,
  });
  const size = strokeBoxSize(headline, Boolean(illustration));
  const speak = () => speakWord(vocab);
  const examples = getVocabExamples(vocab);

  const openStructure = (char?: string) => {
    if (!analyzable) {
      speak();
      return;
    }
    openKanjiStructure(headline, char);
  };

  useEffect(() => {
    speakWord(vocab);
  }, [vocab.id, vocab.kana, vocab.meaning]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault();
        speakWord(vocab);
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        onStep(1);
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        onStep(-1);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, onStep, vocab]);

  return createPortal(
    <div
      className="vocab-stroke-modal__backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="vocab-stroke-modal" role="dialog" aria-modal="true" aria-label={`Cách viết ${headline}`}>
        <button type="button" className="vocab-stroke-modal__close" onClick={onClose} aria-label="Đóng">
          ×
        </button>
        <div className="vocab-stroke-modal__nav">
          <button type="button" className="vocab-stroke-modal__step" onClick={() => onStep(-1)} aria-label="Từ trước">
            ←
          </button>
          <div className="vocab-stroke-modal__heading">
            <span className="vocab-stroke-modal__order">{order}</span>
            <button
              type="button"
              className="vocab-stroke-modal__char japanese-text"
              onClick={() => openStructure()}
              title={analyzable ? 'Phân tích từng chữ kanji' : `Nghe ${vocab.kana}`}
              aria-label={analyzable ? `Phân tích cấu tạo kanji của ${headline}` : `Nghe ${vocab.kana}`}
            >
              {headline}
            </button>
          </div>
          <button
            type="button"
            className="vocab-stroke-modal__speak"
            onClick={speak}
            aria-label={`Nghe ${vocab.kana}`}
            title={`Nghe ${vocab.kana}`}
          >
            <SpeakerIcon size={22} />
          </button>
          <button type="button" className="vocab-stroke-modal__step" onClick={() => onStep(1)} aria-label="Từ sau">
            →
          </button>
        </div>
        {counterpart || kanjiStroke ? (
          <div className="vocab-stroke-modal__sub">
            {counterpart ? (
              <span className="vocab-stroke-modal__sub-reading japanese-text">{counterpart}</span>
            ) : null}
            <KanjiStructureButton text={vocab.kanji} />
          </div>
        ) : null}
        <p className="vocab-stroke-modal__sub-meta">
          {vocab.romaji} · {vocab.meaning}
        </p>
        <PronunciationHint kana={vocab.kana} compact />
        <p className="vocab-stroke-modal__label">
          {script === 'kana'
            ? 'Cách viết hiragana · 🔊 / phím cách nghe · ← → sang từ kế'
            : analyzable
              ? 'Cách viết kanji · nhấn chữ để phân tích · 🔊 / phím cách nghe · ← → sang từ kế'
              : 'Tự đọc tiếng Nhật rồi nghĩa tiếng Việt · phím cách nghe lại · ← → sang từ kế'}
        </p>
        <div className={`vocab-stroke-modal__canvas${illustration ? ' vocab-stroke-modal__canvas--split' : ''}`}>
          {illustration ? (
            <VocabPicture
              word={vocab.romaji}
              meaning={vocab.meaning}
              kana={vocab.kana}
              kanji={vocab.kanji}
              imageUrl={vocab.imageUrl}
              size="lg"
              className="vocab-stroke-modal__picture"
              alt={`Ảnh minh hoạ ${vocab.meaning}`}
            />
          ) : null}
          <div className="vocab-stroke-modal__strokes">
            <StrokeOrder
              key={`${vocab.id}-${script}-${headline}`}
              text={headline}
              width={size}
              height={size}
              onCharClick={(char) => {
                if (isKanji(char)) openStructure(char);
                else speak();
              }}
            />
          </div>
        </div>
        <p className="vocab-stroke-modal__meta">
          <span>{vocab.romaji}</span>
          <span className="vocab-stroke-modal__meta-sep" aria-hidden="true">|</span>
          <span className="vocab-stroke-modal__meta-meaning">{vocab.meaning}</span>
        </p>
        <VocabExtraMeanings vocab={vocab} />
        {examples.map((example) => (
          <div key={example.ja} className="vocab-stroke-modal__example">
            <div className="vocab-stroke-modal__example-text">
              <span className="vocab-stroke-modal__example-label">Ví dụ</span>
              {example.kana && example.kana !== example.ja ? (
                <span className="vocab-stroke-modal__example-kana japanese-text">{example.kana}</span>
              ) : null}
              <button
                type="button"
                className="vocab-stroke-modal__example-ja japanese-text"
                title="Bấm để nghe tiếng Nhật"
                aria-label={`Nghe tiếng Nhật: ${example.ja}`}
                onClick={() => playAudio(example.speak || example.ja, 'ja-JP')}
              >
                {example.ja}
              </button>
              {example.vi ? (
                <button
                  type="button"
                  className="vocab-stroke-modal__example-vi"
                  title="Bấm để nghe tiếng Việt"
                  aria-label={`Nghe tiếng Việt: ${example.vi}`}
                  onClick={() => {
                    const text = meaningForSpeech(example.vi) || example.vi.trim();
                    if (text) playAudio(text, 'vi-VN');
                  }}
                >
                  {example.vi}
                </button>
              ) : null}
              <ExampleEnglish text={example.en} />
            </div>
            <button
              type="button"
              className="vocab-list-audio vocab-list-audio--lg"
              aria-label="Nghe ví dụ (Nhật rồi Việt)"
              title="Nghe ví dụ (Nhật rồi Việt)"
              onClick={() => speakJapaneseThenMeaning(example.speak, example.vi)}
            >
              <SpeakerIcon size={22} />
            </button>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}

const LAZY_PAGE_SIZE = 100;

function matches(vocab: Vocabulary, query: string): boolean {
  return [vocab.kanji, vocab.kana, vocab.romaji, vocab.meaning, vocab.meaningEn]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(query);
}

export default function VocabLessonListView({
  initialLessonNumber,
  initialGroupKey,
}: {
  initialLessonNumber?: number;
  initialGroupKey?: string;
}) {
  const router = useRouter();
  const [lessonNumber, setLessonNumber] = useState(initialLessonNumber ?? 1);
  const [groupKey, setGroupKey] = useState<VocabGroupKey | null>(
    parseVocabGroupKey(initialGroupKey) ?? null,
  );
  const [filter, setFilter] = useState('');
  const [lessonFilterId, setLessonFilterId] = useState<number | null>(null);
  const [visibleCount, setVisibleCount] = useState(LAZY_PAGE_SIZE);
  const [stroke, setStroke] = useState<StrokeFocus | null>(null);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const { isPlayingAll, startPlayAll, stopPlayAll } = usePlayAll();
  const { data: lessons = [], isLoading: lessonsLoading } = useLessons();
  const isGroup = groupKey != null;
  const {
    data: lessonWords = [],
    isLoading: loadingLesson,
    isError: lessonError,
  } = useVocab(lessonNumber, !isGroup);
  const {
    data: groupWords = [],
    isLoading: loadingGroup,
    isError: groupError,
  } = useVocabGroup(groupKey, lessons, isGroup);
  const words = isGroup ? groupWords : lessonWords;
  const isLoading = isGroup ? loadingGroup || lessonsLoading : loadingLesson;
  const isError = isGroup ? groupError : lessonError;
  const relationFlags = useVocabRelationFlags(words.length > 0);

  useEffect(() => {
    if (initialLessonNumber != null && initialLessonNumber > 0) {
      setLessonNumber(initialLessonNumber);
    }
  }, [initialLessonNumber]);

  useEffect(() => {
    setGroupKey(parseVocabGroupKey(initialGroupKey) ?? null);
  }, [initialGroupKey]);

  const lesson = isGroup
    ? undefined
    : lessons.find((item) => item.lessonNumber === lessonNumber);
  const groupLabel = vocabGroupLabel(groupKey, lessons) ?? 'Từ vựng tổng hợp';
  const groupMembers = useMemo(
    () => (isGroup ? groupLessonsForVocabGroup(groupKey, lessons) : []),
    [isGroup, groupKey, lessons],
  );
  const groupLessonsById = useMemo(
    () => new Map(groupMembers.map((item) => [item.id, item])),
    [groupMembers],
  );
  const titleParts = isGroup
    ? { lead: 'Tổng hợp', rest: groupLabel }
    : splitLessonHeading(lessonHeading('vocab', lesson));
  const lessonFilter = lessonFilterId != null ? groupLessonsById.get(lessonFilterId) : undefined;
  const query = filter.trim().toLowerCase();
  const rows = useMemo(
    () =>
      words
        .map((vocab, index) => ({ vocab, index }))
        .filter(
          ({ vocab }) =>
            (lessonFilterId == null || vocab.lessonId === lessonFilterId) &&
            (!query || matches(vocab, query)),
        ),
    [words, query, lessonFilterId],
  );

  const strokeRow = stroke ? rows.findIndex((row) => row.vocab.id === stroke.vocabId) : -1;
  const strokeVocab = strokeRow >= 0 ? rows[strokeRow].vocab : null;
  const hasMoreRows = visibleCount < rows.length;
  const visibleRows = rows.slice(0, visibleCount);

  useEffect(() => {
    setLessonFilterId(null);
  }, [lessonNumber, groupKey]);

  useEffect(() => {
    setVisibleCount(LAZY_PAGE_SIZE);
  }, [lessonNumber, groupKey, query, lessonFilterId, words]);

  useEffect(() => {
    if (hasMoreRows && strokeRow >= visibleCount) {
      setVisibleCount(Math.min(rows.length, strokeRow + 1));
    }
  }, [hasMoreRows, strokeRow, visibleCount, rows.length]);

  useEffect(() => {
    if (speakingId == null) return;
    const index = rows.findIndex((row) => row.vocab.id === speakingId);
    if (index >= visibleCount) {
      setVisibleCount(Math.min(rows.length, index + 1));
    }
  }, [speakingId, rows, visibleCount]);

  useEffect(() => {
    if (!hasMoreRows) return;
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((count) => Math.min(rows.length, count + LAZY_PAGE_SIZE));
        }
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreRows, rows.length, visibleCount]);

  const stepStroke = (direction: -1 | 1) => {
    if (!stroke || rows.length === 0 || strokeRow < 0) return;
    const next = (strokeRow + direction + rows.length) % rows.length;
    setStroke({ vocabId: rows[next].vocab.id, field: stroke.field });
  };

  const selectLesson = (next: number) => {
    setGroupKey(null);
    setLessonNumber(next);
    setFilter('');
    setLessonFilterId(null);
    router.replace(`/vocab/list?lesson=${next}`, { scroll: false });
  };

  useEffect(() => {
    stopPlayAll();
    setSpeakingId(null);
  }, [lessonNumber, groupKey, query, stopPlayAll]);

  useEffect(() => {
    if (!isPlayingAll) setSpeakingId(null);
  }, [isPlayingAll]);

  useEffect(() => {
    if (speakingId == null) return;
    document.querySelector(`[data-vocab-id="${speakingId}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [speakingId]);

  const handlePlayAll = () => {
    startPlayAll(
      rows.flatMap(({ vocab }) => {
        const clips: { text: string; lang: string; cue?: number }[] = [
          { text: vocab.kana, lang: 'ja-JP', cue: vocab.id },
        ];
        const meaning = meaningForSpeech(vocab.meaning);
        if (meaning) clips.push({ text: meaning, lang: 'vi-VN' });
        return clips;
      }),
      {
        onItemIndex: (id) => setSpeakingId(id),
      },
    );
  };

  const handleStopAll = () => {
    stopPlayAll();
    setSpeakingId(null);
  };

  return (
    <div className="container vocab-lesson-list">
      <header className="vocab-lesson-list__header">
        <div className="vocab-lesson-list__title-row">
          <div>
            <h1 className="view-title">
              {titleParts.lead}
              {titleParts.rest ? (
                <>
                  {' '}
                  <span className="vocab-lesson-list__title-accent">{titleParts.rest}</span>
                </>
              ) : null}
            </h1>
            {isGroup ? null : <TextbookFrameworkNote textbook={lesson?.textbook} />}
            <p className="vocab-lesson-list__meta">
              {isGroup
                ? `Tổng hợp từ ${groupMembers.length} bài`
                : lesson
                  ? lessonShortLabel(lesson)
                  : `Bài ${lessonNumber}`}
              {words.length > 0 ? ` · ${words.length} từ` : ''}
              <span className="vocab-lesson-list__legend" aria-label="Ký hiệu">
                <span className="vocab-rel-badge vocab-rel-badge--homophone">同</span> đồng âm
                <span className="vocab-rel-badge vocab-rel-badge--synonym">類</span> đồng nghĩa
              </span>
            </p>
          </div>
          <nav className="vocab-lesson-list__links" aria-label="Học từ vựng">
            <Link href="/vocab/list" className="btn btn-outline btn-sm vocab-lesson-list__chip">
              <span aria-hidden="true">←</span> Chọn bài
            </Link>
            <Link
              href={
                groupKey
                  ? `/vocab?group=${encodeURIComponent(groupKey)}`
                  : `/vocab?lesson=${lessonNumber}`
              }
              className="btn btn-primary btn-sm vocab-lesson-list__chip"
            >
              <span aria-hidden="true">▭</span> Học thẻ
            </Link>
            <Link
              href={
                groupKey
                  ? `/vocab/picture?group=${encodeURIComponent(groupKey)}`
                  : `/vocab/picture?lesson=${lessonNumber}`
              }
              className="btn btn-outline btn-sm vocab-lesson-list__chip"
            >
              <span className="vocab-lesson-list__chip-icon" aria-hidden="true">▣</span> Từ điển tranh
            </Link>
            <Link href="/vocab/quiz" className="btn btn-outline btn-sm vocab-lesson-list__chip">
              <span className="vocab-lesson-list__chip-icon" aria-hidden="true">✎</span> Trắc nghiệm
            </Link>
            <Link href="/vocab/katakana" className="btn btn-outline btn-sm vocab-lesson-list__chip">
              <span className="vocab-lesson-list__chip-icon japanese-text" aria-hidden="true">片</span> Từ katakana
            </Link>
          </nav>
        </div>
        <div className="vocab-lesson-list__toolbar">
          <LessonSelector
            value={lessonNumber}
            onChange={selectLesson}
            id="vocab-list-lesson"
            emptyLabel={groupKey ? `Tổng hợp: ${groupLabel}` : undefined}
          />
          {lessonFilter ? (
            <span className="vocab-lesson-list__lesson-filter">
              Lọc bài: <strong>{lessonShortLabel(lessonFilter)}</strong>
              <button
                type="button"
                onClick={() => setLessonFilterId(null)}
                aria-label="Bỏ lọc theo bài"
                title="Bỏ lọc theo bài"
              >
                ×
              </button>
            </span>
          ) : null}
          <div className="vocab-lesson-list__search-wrap">
            <input
              type="search"
              className="vocab-lesson-list__search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Lọc trong bài: kanji, kana, romaji, nghĩa (Việt hoặc Anh)"
              aria-label="Lọc từ trong bài"
            />
            <svg className="vocab-lesson-list__search-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <PlayAllButton
            isPlaying={isPlayingAll}
            onPlay={handlePlayAll}
            onStop={handleStopAll}
            disabled={rows.length === 0}
          />
        </div>
      </header>

      {isLoading ? (
        <p className="vocab-lesson-list__status">Đang tải từ vựng...</p>
      ) : isError ? (
        <p className="vocab-lesson-list__status">Không tải được danh sách. Kiểm tra API rồi tải lại trang.</p>
      ) : rows.length === 0 ? (
        <p className="vocab-lesson-list__status">
          {words.length === 0
            ? isGroup
              ? 'Nhóm tổng hợp này chưa có từ.'
              : 'Bài này chưa có từ.'
            : 'Không có từ khớp bộ lọc.'}
        </p>
      ) : (
        <div className="vocab-lesson-list__table-wrap">
          <table className="vocab-lesson-list__table">
            <caption className="sr-only">
              {isGroup
                ? `Từ vựng tổng hợp ${groupLabel}`
                : `Từ vựng ${lesson ? lessonShortLabel(lesson) : `bài ${lessonNumber}`}`}
            </caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                {isGroup ? <th scope="col">Bài</th> : null}
                <th scope="col">Kanji</th>
                <th scope="col">Kana</th>
                <th scope="col">Romaji</th>
                <th scope="col">Nghĩa</th>
                <th scope="col" lang="en">Tiếng Anh</th>
                <th scope="col" className="vocab-lesson-list__listen-col">Nghe</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map(({ vocab, index }) => (
                <tr
                  key={vocab.id}
                  data-vocab-id={vocab.id}
                  className={
                    speakingId === vocab.id || stroke?.vocabId === vocab.id ? 'is-speaking' : undefined
                  }
                >
                  <td className="vocab-lesson-list__num">{index + 1}</td>
                  {isGroup ? (
                    <td className="vocab-lesson-list__lesson">
                      {(() => {
                        const source = groupLessonsById.get(vocab.lessonId);
                        if (!source) return '—';
                        const active = lessonFilterId === source.id;
                        return (
                          <button
                            type="button"
                            className={`vocab-lesson-list__lesson-btn${active ? ' is-active' : ''}`}
                            aria-pressed={active}
                            title={
                              active
                                ? 'Bỏ lọc theo bài này'
                                : `Lọc chỉ hiện từ của ${lessonShortLabel(source)}`
                            }
                            onClick={() =>
                              setLessonFilterId((current) =>
                                current === source.id ? null : source.id,
                              )
                            }
                          >
                            {lessonShortLabel(source)}
                          </button>
                        );
                      })()}
                    </td>
                  ) : null}
                  <td>
                    <div className="vocab-lesson-list__word-cell">
                      <WritingWord
                        text={vocab.kanji || ''}
                        emphasize
                        onOpen={() => setStroke({ vocabId: vocab.id, field: 'kanji' })}
                      />
                      {vocab.kanji ? (
                        <VocabRelationBadges vocab={vocab} flags={relationFlags} />
                      ) : null}
                    </div>
                  </td>
                  <td className="vocab-lesson-list__kana">
                    <div className="vocab-lesson-list__word-cell">
                      <WritingWord
                        text={vocab.kana}
                        onOpen={() => setStroke({ vocabId: vocab.id, field: 'kana' })}
                      />
                      {!vocab.kanji ? (
                        <VocabRelationBadges vocab={vocab} flags={relationFlags} />
                      ) : null}
                    </div>
                  </td>
                  <td className="vocab-lesson-list__romaji">
                    {vocab.romaji}
                    <PronunciationHint kana={vocab.kana} compact />
                  </td>
                  <td>
                    {vocab.meaning}
                    {vocab.hanViet ? <span className="vocab-lesson-list__hanviet">{vocab.hanViet}</span> : null}
                  </td>
                  <td lang="en">
                    {vocab.meaningEn ? <SpeakEnglishButton text={vocab.meaningEn} /> : '—'}
                    {vocab.meaningEn && vocab.meaningEnSource === 'ai' ? (
                      <span className="vocab-extra__ai" title="Nghĩa tiếng Anh do máy dịch, có thể chưa chính xác">
                        dịch máy
                      </span>
                    ) : null}
                  </td>
                  <td className="vocab-lesson-list__listen-col">
                    <button
                      type="button"
                      className="vocab-list-audio"
                      title={`Nghe ${vocab.kana}`}
                      aria-label={`Nghe ${vocab.kana}`}
                      onClick={() => speakWord(vocab)}
                    >
                      <SpeakerIcon size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.some(({ vocab }) => vocab.meaningEnSource === 'jmdict') ? <JmdictAttribution /> : null}
          {hasMoreRows ? (
            <div ref={sentinelRef} className="vocab-lesson-list__more">
              <span>
                Đang hiển thị {visibleRows.length.toLocaleString('vi-VN')} /{' '}
                {rows.length.toLocaleString('vi-VN')} từ
              </span>
              <button
                type="button"
                className="vocab-lesson-list__more-btn"
                onClick={() =>
                  setVisibleCount((count) => Math.min(rows.length, count + LAZY_PAGE_SIZE))
                }
              >
                Tải thêm {Math.min(LAZY_PAGE_SIZE, rows.length - visibleCount)} từ
              </button>
            </div>
          ) : null}
        </div>
      )}
      {stroke && strokeVocab && (
        <StrokeModal
          vocab={strokeVocab}
          field={stroke.field}
          order={rows[strokeRow].index + 1}
          onClose={() => setStroke(null)}
          onStep={stepStroke}
        />
      )}
    </div>
  );
}
