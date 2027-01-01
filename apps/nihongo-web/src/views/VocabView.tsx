'use client';

import { useState, useEffect, useMemo, useRef, useId, useCallback, type CSSProperties } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { speakJapaneseThenMeaning, meaningForSpeech, playAudio } from '../utils/speech';
import { VocabExtraMeanings } from '../components/VocabReading';
import VocabMnemonics from '../components/VocabMnemonics';
import LessonSelector from '../components/LessonSelector';
import TextbookFrameworkNote from '../components/TextbookFrameworkNote';
import PlayAllButton from '../components/PlayAllButton';
import VocabWordList from '../components/VocabWordList';
import VocabExampleLine from '../components/VocabExampleLine';
import ContentAccessNotice from '../components/ContentAccessNotice';
import PronunciationAssessmentControl from '../components/PronunciationAssessmentControl';
import VocabRelationBadges from '../components/VocabRelationBadges';
import PronunciationHint from '../components/PronunciationHint';
import { usePlayAll } from '../hooks/usePlayAll';
import { useAuth } from '../hooks/useAuth';
import { useFeatureFlag, useGrammar, useHomophonesQuery, useLessons, useVocab, useVocabGroup, useVocabSearchQuery } from '../hooks/queries';
import { buildVocabRelationFlags, findVocabRelations } from '../utils/vocabRelations';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import StrokeOrder from '../components/StrokeOrder';
import {
  parseReadingVariants,
  flashcardStrokeText,
  findStrokePlaceholder,
  getStrokePlaceholderIndex,
  getStrokeText,
} from '../utils/japanese';
import FlashcardJapaneseText from '../components/FlashcardJapaneseText';
import KanjiStructureButton from '../components/KanjiStructureButton';
import AlsoInBooks from '../components/AlsoInBooks';
import { getVocabExamples } from '../utils/vocabPatternExample';
import { logActivity } from '../api';
import SpeakerIcon from '../components/SpeakerIcon';
import './VocabView.css';
import { lessonHeading, lessonShortLabel } from '../utils/lessonHeading';
import {
  parseVocabGroupKey,
  vocabGroupLabel,
  type VocabGroupKey,
} from '../utils/vocabGroups';
import { ApiError, type VocabularySearchHit } from '../types/api';

function useCopyText() {
  const [copied, setCopied] = useState(false);
  const copy = (text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return { copied, copy };
}

function VocabStrokeSequence({
  text,
  placeholder,
  placeholderIndex,
  width,
  onCharClick,
}: {
  text: string;
  placeholder: string;
  placeholderIndex: number;
  width: number;
  onCharClick?: (char: string, index: number) => void;
}) {
  const placeholderGradientId = `vocab-placeholder-${useId().replace(/:/g, '')}`;
  const renderStrokeOrder = (strokeText: string, indexOffset: number) =>
    strokeText ? (
      <StrokeOrder
        text={strokeText}
        width={width}
        height={width}
        compact
        rainbow
        onCharClick={(char, index) => onCharClick?.(char, index + indexOffset)}
      />
    ) : null;
  const renderStrokeCharacter = (char: string, index: number) => (
    <StrokeOrder
      key={`stroke-${index}`}
      text={char}
      width={width}
      height={width}
      compact
      rainbow
      onCharClick={(selectedChar) => onCharClick?.(selectedChar, index)}
    />
  );

  if (!placeholder) return renderStrokeOrder(text, 0);

  const characters = [...text];
  const splitIndex = Math.max(0, Math.min(placeholderIndex, characters.length));
  const placeholderGraphic = (
    <svg
      key="placeholder"
      className="vocab-card__stroke-placeholder"
      viewBox="0 0 100 100"
      role="img"
      aria-label={`Ký hiệu thay tên ${placeholder}`}
    >
      <defs>
        <linearGradient
          id={placeholderGradientId}
          gradientUnits="userSpaceOnUse"
          x1="8"
          y1="12"
          x2="92"
          y2="88"
        >
          <stop offset="0%" stopColor="#e23b4a" />
          <stop offset="38%" stopColor="#f08a32" />
          <stop offset="70%" stopColor="#7a4de0" />
          <stop offset="100%" stopColor="#4f6fe8" />
        </linearGradient>
      </defs>
      <path
        d="M10 64 C24 43 35 38 44 45 C53 52 58 64 68 62 C78 60 86 48 91 37"
        fill="none"
        stroke={`url(#${placeholderGradientId})`}
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  return (
    <div className="vocab-card__stroke-sequence">
      {characters.slice(0, splitIndex).map(renderStrokeCharacter)}
      {placeholderGraphic}
      {characters
        .slice(splitIndex)
        .map((char, index) => renderStrokeCharacter(char, index + splitIndex))}
    </div>
  );
}

/** Ngừng gõ bao lâu thì tự tra từ. Đủ ngắn để thấy như tức thì, đủ dài để không gọi API mỗi phím. */
const SEARCH_DEBOUNCE_MS = 300;

function updateVocabUrl(
  lessonNumber: number,
  vocabId: number,
  groupKey?: string | null,
) {
  const url = new URL(window.location.href);
  if (groupKey) {
    url.searchParams.set('group', groupKey);
    url.searchParams.delete('lesson');
  } else {
    url.searchParams.set('lesson', String(lessonNumber));
    url.searchParams.delete('group');
  }
  url.searchParams.set('word', String(vocabId));
  window.history.replaceState(null, '', url);
}

export default function VocabView({
  initialLessonNumber,
  initialVocabId,
  initialGroupKey,
}: {
  initialLessonNumber?: number;
  initialVocabId?: number;
  initialGroupKey?: string;
} = {}) {
  const router = useRouter();
  const [currentLesson, setCurrentLesson] = useState(initialLessonNumber ?? 1);
  const [groupKey, setGroupKey] = useState<VocabGroupKey | null>(
    parseVocabGroupKey(initialGroupKey) ?? null,
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [microphoneDeviceId, setMicrophoneDeviceId] = useState('');
  const [microphoneInputs, setMicrophoneInputs] = useState<MediaDeviceInfo[]>([]);
  const [microphoneError, setMicrophoneError] = useState('');
  const [wordListVisible, setWordListVisible] = useState(true);
  const [relationPopup, setRelationPopup] = useState<{
    word: string;
    reading: string;
    meaning: string;
    meaningEn?: string | null;
    hanViet?: string | null;
    kanji: string;
    lesson: number;
    kind: 'homophone' | 'synonym';
    level?: string | null;
  } | null>(null);
  const relationPopupStrokeText = relationPopup
    ? getStrokeText(relationPopup.kanji || relationPopup.word)
    : '';
  const relationPopupStrokeSize = Math.min(
    120,
    260 / Math.max([...relationPopupStrokeText].length, 1),
  );
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  // Gõ tới đâu tìm tới đó: ngừng gõ SEARCH_DEBOUNCE_MS thì tự tìm, không cần bấm "Tìm" hay Enter
  const debouncedSearchInput = useDebouncedValue(searchInput.trim(), SEARCH_DEBOUNCE_MS);
  useEffect(() => {
    setSearchQuery(debouncedSearchInput);
  }, [debouncedSearchInput]);
  const [pendingVocabId, setPendingVocabId] = useState<number | null>(initialVocabId ?? null);
  const [strokeAvailableWidth, setStrokeAvailableWidth] = useState(0);
  const vocabLoggedRef = useRef(false);
  const strokesRef = useRef<HTMLDivElement>(null);
  const { copied: flashcardCopied, copy: copyFlashcard } = useCopyText();
  const { isAdmin } = useAuth();
  const { data: lessons = [], isLoading: lessonsLoading } = useLessons();
  const isGroup = groupKey != null;
  const {
    data: lessonVocabRaw = [],
    isLoading: loadingLesson,
    error: lessonVocabError,
  } = useVocab(currentLesson, !isGroup);
  const {
    data: groupVocab = [],
    isLoading: loadingGroup,
    error: groupVocabError,
  } = useVocabGroup(groupKey, lessons, isGroup);
  const lessonVocab = isGroup ? groupVocab : lessonVocabRaw;
  const loading = isGroup ? loadingGroup || lessonsLoading : loadingLesson;
  const vocabError = isGroup ? groupVocabError : lessonVocabError;
  const { data: lessonGrammar = [] } = useGrammar(isGroup ? 0 : currentLesson);
  const lessonGrammarLinks = useMemo(
    () =>
      lessonGrammar.map((g) => ({
        id: g.id,
        pattern: g.pattern,
        meaning: g.meaning,
        lessonNumber: currentLesson,
      })),
    [lessonGrammar, currentLesson],
  );
  const grammarLessonNumberById = useMemo(
    () => Object.fromEntries(lessons.map((lesson) => [lesson.id, lesson.lessonNumber])),
    [lessons],
  );
  // Ô tra từ trên mọi bài bật/tắt bằng feature flag (admin: PATCH /api/admin/feature-flags/vocab-search-all-lessons)
  const searchAllLessonsOn = useFeatureFlag('vocab-search-all-lessons');
  const { data: search, isFetching: searching } = useVocabSearchQuery(searchAllLessonsOn ? searchQuery : '');
  const { isPlayingAll, startPlayAll, stopPlayAll } = usePlayAll();

  const refreshMicrophoneInputs = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setMicrophoneError('Trình duyệt không hỗ trợ liệt kê micro.');
      return;
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMicrophoneInputs(devices.filter((device) => device.kind === 'audioinput'));
      setMicrophoneError('');
    } catch {
      setMicrophoneError('Không lấy được danh sách micro.');
    }
  }, []);

  useEffect(() => {
    const mediaDevices = navigator.mediaDevices;
    void refreshMicrophoneInputs();
    mediaDevices?.addEventListener('devicechange', refreshMicrophoneInputs);
    return () => mediaDevices?.removeEventListener('devicechange', refreshMicrophoneInputs);
  }, [refreshMicrophoneInputs]);

  const selectVocabIndex = (index: number) => {
    const vocab = lessonVocab[index];
    if (!vocab) return;
    setCurrentIndex(index);
    updateVocabUrl(currentLesson, vocab.id, groupKey);
  };

  // Mọi lần đổi bài đi qua đây để state và ?lesson= trên URL không lệch nhau (bản cũ: chọn kết quả
  // tra từ ở bài khác chỉ đổi state, tải lại trang / chia sẻ link thì về bài cũ). Việc reset thẻ,
  // dừng phát do effect theo `currentLesson` bên dưới lo.
  const goToLesson = (next: number) => {
    setGroupKey(null);
    setCurrentLesson(next);
    router.replace(`/vocab?lesson=${next}`, { scroll: false });
  };

  useEffect(() => {
    if (initialLessonNumber != null && initialLessonNumber > 0) {
      setCurrentLesson(initialLessonNumber);
    }
  }, [initialLessonNumber]);

  useEffect(() => {
    setGroupKey(parseVocabGroupKey(initialGroupKey) ?? null);
  }, [initialGroupKey]);

  useEffect(() => {
    if (initialVocabId != null && initialVocabId > 0) {
      setPendingVocabId(initialVocabId);
    }
  }, [initialVocabId]);

  const currentLessonMeta = isGroup
    ? undefined
    : lessons.find((l) => l.lessonNumber === currentLesson);
  const lessonId = currentLessonMeta?.id ?? null;
  const expectedCount = isGroup ? null : (currentLessonMeta?._count?.vocabularies ?? null);
  const vocabTitle = groupKey
    ? `Tổng hợp ${vocabGroupLabel(groupKey, lessons) ?? 'từ vựng'}`
    : lessonHeading('vocab', currentLessonMeta);

  const previousViewRef = useRef(`${groupKey ?? ''}:${currentLesson}`);
  useEffect(() => {
    const key = `${groupKey ?? ''}:${currentLesson}`;
    if (previousViewRef.current === key) return;
    previousViewRef.current = key;
    stopPlayAll();
    setCurrentIndex(0);
  }, [currentLesson, groupKey, stopPlayAll]);

  // Mở từ vừa chọn trong kết quả tra từ khi danh sách của bài đó đã tải xong
  useEffect(() => {
    if (pendingVocabId == null || loading) return;
    if (!lessonVocab.length) {
      setPendingVocabId(null);
      return;
    }
    const idx = lessonVocab.findIndex((v) => v.id === pendingVocabId);
    if (idx >= 0) {
      setCurrentIndex(idx);
      updateVocabUrl(currentLesson, pendingVocabId, groupKey);
    }
    setPendingVocabId(null);
  }, [pendingVocabId, lessonVocab, loading, currentLesson, groupKey]);

  useEffect(() => {
    if (lessonVocab.length === 0) {
      setCurrentIndex(0);
      return;
    }
    if (currentIndex >= lessonVocab.length) {
      setCurrentIndex(lessonVocab.length - 1);
    }
  }, [lessonVocab.length, currentIndex]);

  const currentVocab = lessonVocab[currentIndex];
  const patternExamples = currentVocab ? getVocabExamples(currentVocab) : [];
  const defaultMicrophoneLabel = microphoneInputs
    .find((device) => device.deviceId === 'default')
    ?.label.replace(/^Default - /i, '');
  const microphoneSelector = (
    <div className="vocab-microphone">
      <label>
        <span>Micro</span>
        <select
          aria-label="Micro thu âm"
          value={microphoneDeviceId}
          onChange={(event) => setMicrophoneDeviceId(event.target.value)}
        >
          <option value="">
            Mặc định hệ thống
            {defaultMicrophoneLabel ? ` (${defaultMicrophoneLabel})` : ''}
          </option>
          {microphoneInputs
            .filter((device) => device.deviceId && device.deviceId !== 'default')
            .map((device, index) => (
              <option key={device.deviceId} value={device.deviceId}>
                {device.label || `Micro ${index + 1}`}
              </option>
            ))}
        </select>
      </label>
      {microphoneError ? (
        <span className="vocab-microphone__error" role="alert">
          {microphoneError}
        </span>
      ) : null}
    </div>
  );
  // Giữ cả kana trong cách viết có kanji; nếu chỉ có kana thì dùng cách đọc.
  const strokeText = currentVocab
    ? flashcardStrokeText(currentVocab.kanji, currentVocab.kana)
    : '';
  const strokeChars = [...strokeText];
  const kanjiPlaceholder = findStrokePlaceholder(currentVocab?.kanji);
  const kanaPlaceholder = findStrokePlaceholder(currentVocab?.kana);
  const meaningPlaceholder = findStrokePlaceholder(currentVocab?.meaning);
  const strokePlaceholder = kanjiPlaceholder || kanaPlaceholder || meaningPlaceholder;
  const strokePlaceholderSource = kanjiPlaceholder
    ? currentVocab?.kanji
    : kanaPlaceholder
      ? currentVocab?.kana
      : currentVocab?.meaning;
  const strokePlaceholderIndex =
    meaningPlaceholder && !kanjiPlaceholder && !kanaPlaceholder
      ? strokeChars.length
      : getStrokePlaceholderIndex(strokePlaceholderSource);
  const hasMultipleReadings =
    currentVocab != null &&
    parseReadingVariants(currentVocab.kana, currentVocab.romaji).length > 1;

  const baseStrokeSize = strokePlaceholder
    ? 96
    : strokeChars.length <= 1
      ? 104
      : strokeChars.length === 2
        ? 96
        : strokeChars.length === 3
          ? 84
          : strokeChars.length <= 5
            ? 72
            : strokeChars.length <= 8
              ? 60
              : strokeChars.length <= 10
                ? 50
                : strokeChars.length <= 13
                  ? 42
                  : 34;
  const STROKE_PLACEHOLDER_WIDTH = 38.4;
  const STROKE_ITEM_GAP = 1.6;
  const strokeItemCount = strokeChars.length + (strokePlaceholder ? 1 : 0);
  const strokeGapTotal =
    strokePlaceholder && strokeItemCount > 1 ? (strokeItemCount - 1) * STROKE_ITEM_GAP : 0;
  const strokePlaceholderWidth = strokePlaceholder ? STROKE_PLACEHOLDER_WIDTH : 0;
  const baseOneRowWidth =
    strokeChars.length * baseStrokeSize + strokePlaceholderWidth + strokeGapTotal;

  let strokeSize = baseStrokeSize;
  let strokeColumns = Math.max(strokeItemCount, 1);
  let strokeSequenceWidth = Math.ceil(baseOneRowWidth);
  if (
    strokeAvailableWidth > 0 &&
    baseOneRowWidth > strokeAvailableWidth &&
    strokeChars.length > 0
  ) {
    // Co chữ vừa đủ một hàng nếu vẫn đọc được; nếu quá nhỏ thì chia 2 hàng cân đối.
    const fitSize = Math.floor(
      (strokeAvailableWidth - strokePlaceholderWidth - strokeGapTotal) / strokeChars.length,
    );
    if (fitSize >= 44) {
      strokeSize = Math.min(baseStrokeSize, fitSize);
      strokeColumns = Math.max(strokeItemCount, 1);
      strokeSequenceWidth = Math.ceil(
        strokeChars.length * strokeSize + strokePlaceholderWidth + strokeGapTotal,
      );
    } else {
      strokeSize = baseStrokeSize;
      const maxCols = Math.max(1, Math.floor(strokeAvailableWidth / strokeSize));
      const balancedCols =
        strokeChars.length <= 4
          ? Math.max(strokeChars.length, 1)
          : Math.ceil(strokeChars.length / 2);
      strokeColumns = Math.min(balancedCols, maxCols);
      strokeSequenceWidth = Math.ceil(strokeColumns * strokeSize + (strokePlaceholder ? 48 : 0));
    }
  }
  const strokeSequenceMaxWidth = `${strokeSequenceWidth}px`;

  useEffect(() => {
    const el = strokesRef.current;
    if (!el) return undefined;
    const update = () => setStrokeAvailableWidth(Math.floor(el.clientWidth));
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [currentVocab?.id]);

  useEffect(() => {
    if (!currentVocab || vocabLoggedRef.current) return;
    vocabLoggedRef.current = true;
    void logActivity('vocab');
  }, [currentVocab]);

  useEffect(() => {
    if (isPlayingAll || !currentVocab?.kana) return undefined;
    const timer = setTimeout(
      () => speakJapaneseThenMeaning(currentVocab.kana, currentVocab.meaning),
      200,
    );
    return () => clearTimeout(timer);
  }, [currentIndex, currentLesson, currentVocab?.kana, currentVocab?.meaning, isPlayingAll]);

  const handleNext = () => {
    if (loading || pendingVocabId != null || !lessonVocab.length) return;
    selectVocabIndex((currentIndex + 1) % lessonVocab.length);
  };

  const handlePrev = () => {
    if (loading || pendingVocabId != null || !lessonVocab.length) return;
    selectVocabIndex((currentIndex - 1 + lessonVocab.length) % lessonVocab.length);
  };

  const handlePrevRef = useRef(handlePrev);
  const handleNextRef = useRef(handleNext);
  const pronounceRef = useRef(() => {});
  handlePrevRef.current = handlePrev;
  handleNextRef.current = handleNext;
  pronounceRef.current = () => {
    if (currentVocab?.kana) speakJapaneseThenMeaning(currentVocab.kana, currentVocab.meaning);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        handlePrevRef.current();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        handleNextRef.current();
        return;
      }
      // Space / Enter: bỏ qua khi đang focus nút/link (để Enter vẫn bấm được nút)
      if (target?.closest('button, a, [role="button"]')) return;
      if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        pronounceRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const handlePronounce = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentVocab) speakJapaneseThenMeaning(currentVocab.kana, currentVocab.meaning);
  };

  const handleExamplePronounce = (e: React.MouseEvent, speak: string, meaning: string) => {
    e.stopPropagation();
    speakJapaneseThenMeaning(speak, meaning);
  };

  const handleExampleJapanese = (e: React.MouseEvent, speak: string) => {
    e.stopPropagation();
    if (speak.trim()) playAudio(speak, 'ja-JP');
  };

  const handleExampleVietnamese = (e: React.MouseEvent, meaning: string) => {
    e.stopPropagation();
    const text = meaningForSpeech(meaning) || meaning.trim();
    if (text) playAudio(text, 'vi-VN');
  };

  const handleStrokeCharClick = () => {
    if (currentVocab) speakJapaneseThenMeaning(currentVocab.kana, currentVocab.meaning);
  };

  const handleCopyVocab = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentVocab) return;
    copyFlashcard(currentVocab.kanji || currentVocab.kana);
  };

  const handlePlayAll = () => {
    if (loading || pendingVocabId != null) return;
    startPlayAll(
      lessonVocab.flatMap((vocab, index) => {
        const clips: { text: string; lang: string; cue?: number }[] = [
          { text: vocab.kana, lang: 'ja-JP', cue: index },
        ];
        const meaning = meaningForSpeech(vocab.meaning);
        if (meaning) clips.push({ text: meaning, lang: 'vi-VN' });
        return clips;
      }),
      {
        onItemIndex: (index) => {
          selectVocabIndex(index);
        },
      },
    );
  };

  const isSearchActive = searchQuery.trim().length > 0;
  const searchHits = search?.hits ?? [];
  const { data: homophoneGroups = [] } = useHomophonesQuery(Boolean(currentVocab));
  const relationFlags = useMemo(
    () => buildVocabRelationFlags(homophoneGroups),
    [homophoneGroups],
  );
  const currentRelations = useMemo(
    () => (currentVocab ? findVocabRelations(currentVocab, homophoneGroups) : null),
    [currentVocab, homophoneGroups],
  );
  const currentHomophones = currentRelations?.homophones ?? [];
  const currentSynonyms = currentRelations?.synonyms ?? [];
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setSearchQuery('');
  };

  const handleSelectSearchHit = (hit: VocabularySearchHit) => {
    const lessonNumber = hit.lesson?.lessonNumber;
    if (!lessonNumber) return;
    stopPlayAll();
    setPendingVocabId(hit.id);
    goToLesson(lessonNumber);
    handleClearSearch();
  };

  const handleSelectWord = (index: number) => {
    if (loading || pendingVocabId != null || index === currentIndex) return;
    stopPlayAll();
    selectVocabIndex(index);
  };

  const vocabHeader = (
    <div className="vocab-header vocab-header--compact">
      <div className="vocab-topbar">
        <h2 className="view-title vocab-topbar__title">{vocabTitle}</h2>
        <TextbookFrameworkNote textbook={currentLessonMeta?.textbook} />
      </div>

      <div className="vocab-header__tools">
        <nav className="vocab-topbar__links" aria-label="Công cụ từ vựng">
          <Link href="/vocab" className="btn btn-outline btn-sm vocab-chip">
            <span className="vocab-chip__icon" aria-hidden="true">←</span>
            Chọn bài
          </Link>
          <Link
            href={
              groupKey
                ? `/vocab/list?group=${encodeURIComponent(groupKey)}`
                : `/vocab/list?lesson=${currentLesson}`
            }
            className="btn btn-outline btn-sm vocab-chip vocab-chip--accent"
          >
            <span className="vocab-chip__icon" aria-hidden="true">☰</span>
            Danh sách từ
          </Link>
          <Link href="/vocab/quiz" className="btn btn-outline btn-sm vocab-chip">
            <span className="vocab-chip__icon vocab-chip__icon--tile" aria-hidden="true">✓</span>
            Trắc nghiệm JP ↔ VI
          </Link>
          <Link href="/kanji/quiz?source=minna" className="btn btn-outline btn-sm vocab-chip">
            <span className="vocab-chip__icon vocab-chip__icon--text" aria-hidden="true">TN</span>
            TN Kanji (Minna)
          </Link>
          <Link
            href={
              groupKey
                ? `/vocab/picture?group=${encodeURIComponent(groupKey)}`
                : `/vocab/picture?lesson=${currentLesson}`
            }
            className="btn btn-outline btn-sm vocab-chip"
          >
            <span className="vocab-chip__icon vocab-chip__icon--tile" aria-hidden="true">▣</span>
            Từ điển tranh
          </Link>
          <Link href="/vocab/mindmap" className="btn btn-outline btn-sm vocab-chip">
            <span className="vocab-chip__icon" aria-hidden="true">✳</span>
            Sơ đồ tư duy
          </Link>
        </nav>

        <div className="vocab-lesson-row">
        <label className="vocab-lesson-row__label" htmlFor="lesson-select">
          Chọn bài học:
        </label>
        <LessonSelector
          id="lesson-select"
          value={currentLesson}
          onChange={goToLesson}
          showLabel={false}
          emptyLabel={
            groupKey
              ? `Tổng hợp: ${vocabGroupLabel(groupKey, lessons) ?? 'từ vựng'}`
              : undefined
          }
        />
        <div className="vocab-toolbar">
        {searchAllLessonsOn ? (
        <div className="vocab-search">
          <form className="vocab-search__form" onSubmit={handleSearchSubmit} role="search">
            <input
              type="search"
              className="vocab-word-list-search vocab-search__input"
              placeholder="Tra từ trên mọi bài: kanji, kana, romaji, nghĩa..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') handleClearSearch();
              }}
              aria-label="Tra từ vựng"
            />
            <button type="submit" className="btn btn-primary btn-sm vocab-search__submit" disabled={searching}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
                <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
              {searching ? 'Đang tìm...' : 'Tìm'}
            </button>
            {isSearchActive && (
              <button type="button" className="btn btn-nav btn-sm" onClick={handleClearSearch}>
                Xóa
              </button>
            )}
          </form>

          {isSearchActive && (
            <div className="vocab-search__panel glass-panel" role="region" aria-label="Kết quả tra từ vựng">
              {searching && !search ? (
                <p className="kanji-search-status">Đang tìm...</p>
              ) : searchHits.length === 0 ? (
                <p className="kanji-search-status">Không tìm thấy từ phù hợp.</p>
              ) : (
                <>
                  <p className="kanji-search-status">
                    {search && search.total > searchHits.length
                      ? `Hiện ${searchHits.length} / ${search.total} kết quả — gõ cụ thể hơn để thu hẹp`
                      : `${searchHits.length} kết quả`}
                  </p>
                  <ul className="kanji-search-list vocab-search__list">
                    {searchHits.map((hit) => (
                      <li key={hit.id} className="vocab-search-row">
                        <button
                          type="button"
                          className="kanji-search-item"
                          onClick={() => handleSelectSearchHit(hit)}
                        >
                          <span className="kanji-search-char japanese-text">{hit.kanji || hit.kana}</span>
                          <VocabRelationBadges vocab={hit} flags={relationFlags} />
                          <span className="kanji-search-meta">
                            {hit.kanji ? <span className="japanese-text">{hit.kana} · </span> : null}
                            {hit.romaji ? `${hit.romaji} · ` : ''}
                            {hit.meaning}
                            {hit.meaningEn ? <span className="vocab-search__en" lang="en"> · {hit.meaningEn}</span> : null}
                          </span>
                          {hit.lesson ? (
                            <span className="kanji-search-lesson">{lessonShortLabel(hit.lesson)}</span>
                          ) : null}
                        </button>
                        <button
                          type="button"
                          className="btn-audio-small"
                          title="Nghe phát âm"
                          aria-label={`Nghe ${hit.kana}`}
                          onClick={() => speakJapaneseThenMeaning(hit.kana, hit.meaning)}
                        >
                          🔊
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </div>
        ) : null}

        </div>

        {lessonVocab.length > 0 && (
          <div className="vocab-playbar">
            <span className="vocab-progress__text">
              {currentIndex + 1}/{lessonVocab.length}
            </span>
            <div className="vocab-playbar__play">
              <PlayAllButton
                isPlaying={isPlayingAll}
                onPlay={handlePlayAll}
                onStop={stopPlayAll}
              />
            </div>
            <div className="vocab-playbar__controls">
              <button
                type="button"
                className="btn btn-nav btn-sm"
                onClick={handlePrev}
                disabled={loading || pendingVocabId != null}
                aria-keyshortcuts="ArrowLeft"
                title="Từ trước (phím ←)"
              >
                ◂ Trước
              </button>
              <button
                type="button"
                className="btn btn-nav btn-sm"
                onClick={handleNext}
                disabled={loading || pendingVocabId != null}
                aria-keyshortcuts="ArrowRight"
                title="Từ sau (phím →)"
              >
                Sau ▸
              </button>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );

  const showBody = Boolean(currentVocab) || isAdmin;
  const accessDenied = vocabError instanceof ApiError && vocabError.status === 403;

  return (
    <div className="container vocab-view vocab-view--study">
      {loading ? (
        <>
          {vocabHeader}
          <div className="empty-state">
            <p>Đang tải dữ liệu...</p>
          </div>
        </>
      ) : showBody ? (
        <>
        {vocabHeader}
        <div className={`vocab-body-layout${wordListVisible ? '' : ' vocab-body-layout--list-hidden'}`}>
          {wordListVisible && (
            <VocabWordList
              key={groupKey ? `group:${groupKey}` : `lesson:${currentLesson}`}
              lessonNumber={currentLesson}
              lessonId={lessonId}
              vocabularies={lessonVocab}
              currentIndex={currentIndex}
              expectedCount={expectedCount}
              onSelectWord={handleSelectWord}
              onHide={() => setWordListVisible(false)}
              synonymWords={relationFlags.synonymWords}
              homophoneKeys={relationFlags.homophoneKeys}
              readOnly={isGroup}
            />
          )}

          <div className="vocab-main-layout">
          {!wordListVisible && (
            <button
              type="button"
              className="vocab-word-list-show"
              onClick={() => setWordListVisible(true)}
              aria-label="Hiện danh sách từ"
              title="Hiện danh sách từ"
            >
              ☰ Danh sách từ
            </button>
          )}
          {currentVocab ? (
          <>
          <div className="flashcard-container">
            <div
              className={`flashcard${hasMultipleReadings ? ' flashcard--multi-reading' : ''}`}
            >
              <div className="flashcard-face flashcard-front vocab-card vocab-card--hero">
                <span className="vocab-card__watermark" aria-hidden="true">
                  {String(currentIndex + 1).padStart(2, '0')}
                </span>
                <div className="flashcard-front-body">
                  <div className="vocab-card__hero">
                    <div
                      ref={strokesRef}
                      className="vocab-card__strokes vocab-card__strokes--hero"
                      style={{ '--vocab-stroke-size': `${strokeSize}px` } as CSSProperties}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div
                        className="vocab-card__strokes-inner"
                        style={{ maxWidth: strokeSequenceMaxWidth }}
                      >
                        <VocabStrokeSequence
                          key={`front-${currentVocab.id}`}
                          text={strokeText}
                          placeholder={strokePlaceholder}
                          placeholderIndex={strokePlaceholderIndex}
                          width={strokeSize}
                          onCharClick={handleStrokeCharClick}
                        />
                      </div>
                      <span className="sr-only">Nhấp vào chữ để tập viết</span>
                    </div>
                    <div className="vocab-card__word">
                      <div className="vocab-card__word-forms">
                        <p
                          className={`vocab-card__reading japanese-text${currentVocab.kana.length > 20 ? ' vocab-card__reading--long' : ''}`}
                          aria-label={`Cách đọc: ${currentVocab.kana}`}
                        >
                          <FlashcardJapaneseText text={currentVocab.kana} />
                        </p>
                        <PronunciationHint
                          kana={currentVocab.kana}
                          compact
                          showReason
                          className="vocab-card__pronunciation"
                        />
                        {isGroup && currentVocab.lessonNumber != null ? (
                          <p
                            className="vocab-card__lesson-tag"
                            title={`Thuộc Bài ${currentVocab.lessonNumber}`}
                          >
                            <span className="vocab-card__lesson-tag-kicker">Thuộc</span>
                            <span>Bài {currentVocab.lessonNumber}</span>
                          </p>
                        ) : null}
                      </div>
                      <div className="flashcard-front-meta vocab-card__meta">
                        <p className="vocab-card__headline">
                          <FlashcardJapaneseText text={currentVocab.romaji} className="vocab-romaji" />
                          <span className="vocab-card__sep" aria-hidden="true">
                            |
                          </span>
                          <span className="vocab-meaning">{currentVocab.meaning}</span>
                        </p>
                        <div className="vocab-card__tags">
                          <span className="vocab-card__type-tag">TỪ</span>
                          <VocabExtraMeanings vocab={currentVocab} />
                          {currentRelations && currentRelations.homophones.length > 0 ? (
                            <span
                              className="vocab-card__relation-tag vocab-card__relation-tag--homophone"
                              title="Từ này có từ đồng âm"
                            >
                              同音 · {currentRelations.homophones.length}
                            </span>
                          ) : null}
                          {currentRelations && currentRelations.synonyms.length > 0 ? (
                            <span
                              className="vocab-card__relation-tag vocab-card__relation-tag--synonym"
                              title="Từ này có từ đồng nghĩa"
                            >
                              類義 · {currentRelations.synonyms.length}
                            </span>
                          ) : null}
                        </div>
                        <AlsoInBooks books={currentVocab.alsoInTextbooks} />
                        {currentVocab.pitchAccent ? (
                          <span className="vocab-pitch">Cao điệu {currentVocab.pitchAccent}</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="vocab-card__hero-actions" onClick={(e) => e.stopPropagation()}>
                      <PronunciationAssessmentControl
                        key={`vocab-pronunciation-${currentVocab.id}`}
                        target={currentVocab.kanji || currentVocab.kana}
                        ariaLabel={`Ghi âm và chấm phát âm ${currentVocab.kanji || currentVocab.kana}`}
                        buttonClassName="vocab-round-btn vocab-round-btn--soft"
                        audioDeviceId={microphoneDeviceId}
                        onRecordingStarted={refreshMicrophoneInputs}
                      />
                      {!patternExamples.length ? microphoneSelector : null}
                      <KanjiStructureButton
                        text={currentVocab.kanji}
                        withLabel
                        className="ks-open-btn--sm"
                      />
                      <button
                        type="button"
                        className="vocab-round-btn vocab-round-btn--soft"
                        onClick={handlePronounce}
                        title="Nghe phát âm"
                        aria-label="Nghe phát âm"
                      >
                        <SpeakerIcon className="vocab-speaker-icon" size={18} />
                      </button>
                      <button
                        type="button"
                        className={`vocab-copy-btn${flashcardCopied ? ' vocab-copy-btn--copied' : ''}`}
                        onClick={handleCopyVocab}
                        title="Sao chép từ vựng"
                      >
                        {flashcardCopied ? '✓ Đã copy' : 'Copy ⧉'}
                      </button>
                    </div>
                  </div>
                </div>
                {(currentHomophones.length > 0 || currentSynonyms.length > 0) ? (
                <section className="vocab-relations vocab-relations--inside-card" aria-label="Từ đồng âm và đồng nghĩa">
                {currentHomophones.length > 0 ? (
                <div className="vocab-relations__row">
                  <span className="vocab-relations__label vocab-relations__label--homophone">
                    同音 · Đồng âm
                  </span>
                  <div className="vocab-relations__chips">
                    {currentHomophones.map((item) => (
                      <button
                        key={`${item.kanji}-${item.meaning}`}
                        type="button"
                        className="vocab-relations__chip vocab-relations__chip--button"
                        title={`Xem cách viết ${item.kanji || currentVocab.kana}`}
                        onClick={() => {
                          const match = lessonVocab.find(
                            (v) => (v.kanji ?? '').trim() === item.kanji.trim(),
                          );
                          setRelationPopup({
                            word: item.kanji || match?.kanji || currentVocab.kanji || '',
                            reading: match?.kana || currentVocab.kana,
                            meaning: item.meaning,
                            meaningEn: item.meaningEn || match?.meaningEn,
                            hanViet: item.hanViet || match?.hanViet,
                            kanji: item.kanji || match?.kanji || '',
                            lesson: match?.lessonNumber ?? currentLesson,
                            kind: 'homophone',
                            level: item.jlptLevel,
                          });
                        }}
                      >
                        <span className="japanese-text vocab-relations__word">{item.kanji}</span>
                        {item.jlptLevel ? (
                          <span className="vocab-relations__level">{item.jlptLevel}</span>
                        ) : null}
                        <span className="vocab-relations__meaning">{item.meaning}</span>
                      </button>
                    ))}
                  </div>
                  <Link href="/homophones" className="vocab-relations__link">
                    Luyện đồng âm →
                  </Link>
                </div>
                ) : null}
                {currentSynonyms.length > 0 ? (
                <div className="vocab-relations__row">
                  <span className="vocab-relations__label vocab-relations__label--synonym">
                    類義 · Đồng nghĩa
                  </span>
                  <div className="vocab-relations__chips">
                    {currentSynonyms.map((item) => (
                      <button key={item.word} type="button" className="vocab-relations__chip vocab-relations__chip--button" onClick={() => {
                        const match = lessonVocab.find((v) => v.kanji === item.word || v.kana === item.reading || v.kanji === item.reading);
                        setRelationPopup({
                          ...item,
                          meaningEn: match?.meaningEn,
                          hanViet: match?.hanViet,
                          kanji: match?.kanji || (/^[一-龯]/.test(item.word) ? item.word : ''),
                          lesson: match?.lessonNumber ?? currentLesson,
                          kind: 'synonym',
                        });
                      }}>
                        <span className="japanese-text vocab-relations__word">{item.word}</span>
                        <span className="vocab-relations__reading">{item.reading}</span>
                        <span className="vocab-relations__meaning">{item.meaning}</span>
                      </button>
                    ))}
                  </div>
                  <Link href="/synonyms" className="vocab-relations__link">
                    Luyện đồng nghĩa →
                  </Link>
                </div>
                ) : null}
                </section>
                ) : null}
              </div>
            </div>
          </div>
          <VocabMnemonics vocab={currentVocab} />
          {relationPopup ? (
            <div
              className="vocab-relation-modal"
              role="dialog"
              aria-modal="true"
              aria-label={
                relationPopup.kind === 'homophone'
                  ? 'Chi tiết từ đồng âm'
                  : 'Chi tiết từ đồng nghĩa'
              }
              onClick={() => setRelationPopup(null)}
            >
              <div className="vocab-relation-modal__card" onClick={(event) => event.stopPropagation()}>
                <button type="button" className="vocab-relation-modal__close" onClick={() => setRelationPopup(null)} aria-label="Đóng">×</button>
                <p className="drill-meta">
                  {relationPopup.kind === 'homophone' ? 'Từ đồng âm' : 'Từ đồng nghĩa'}
                  {relationPopup.level ? ` · ${relationPopup.level}` : ''}
                </p>
                <div
                  className="vocab-relation-modal__word"
                  role="img"
                  aria-label={`Cách viết ${relationPopup.kanji || relationPopup.word}`}
                >
                  <StrokeOrder
                    text={relationPopupStrokeText}
                    width={relationPopupStrokeSize}
                    height={relationPopupStrokeSize}
                    compact
                  />
                </div>
                <p className="vocab-relation-modal__reading japanese-text">{relationPopup.reading}{relationPopup.kanji && relationPopup.word !== relationPopup.kanji ? ` · ${relationPopup.word}` : ''}</p>
                {relationPopup.hanViet ? (
                  <p className="vocab-relation-modal__hanviet">Hán Việt: {relationPopup.hanViet}</p>
                ) : null}
                <p className="vocab-relation-modal__meaning">
                  <span className="vocab-relation-modal__meaning-label">Nghĩa tiếng Việt</span>
                  {relationPopup.meaning}
                </p>
                {relationPopup.meaningEn ? (
                  <p className="vocab-relation-modal__meaning vocab-relation-modal__meaning--en">
                    <span className="vocab-relation-modal__meaning-label">Nghĩa tiếng Anh</span>
                    {relationPopup.meaningEn}
                  </p>
                ) : null}
                <p className="vocab-relation-modal__lesson">Thuộc: Bài {relationPopup.lesson}</p>
                <div className="vocab-relation-modal__actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => playAudio(relationPopup.reading || relationPopup.word)}>
                    <SpeakerIcon size={16} /> Nghe phát âm
                  </button>
                  <KanjiStructureButton text={relationPopup.word} className="ks-open-btn--sm" />
                </div>
              </div>
            </div>
          ) : null}
          {patternExamples?.length ? (
            <section className="vocab-examples" aria-label="Ví dụ">
              <div className="vocab-examples__head">
                <span className="vocab-card__examples-label">Ví dụ</span>
                <div className="vocab-examples__head-actions">
                  {microphoneSelector}
                  <span className="vocab-examples__hint">
                    Chạm câu để nghe · 🎤 để tự chấm · 筆 để xem nét viết
                  </span>
                  <KanjiStructureButton text={patternExamples[0].ja} className="ks-open-btn--sm" />
                </div>
              </div>
              <ul className="vocab-examples__list">
                {patternExamples.map((example) => (
                  <VocabExampleLine
                    key={`ex-${example.ja}`}
                    example={example}
                    focusKanji={currentVocab.kanji}
                    focusMeaning={currentVocab.meaning}
                    focusKana={currentVocab.kana}
                    focusRomaji={currentVocab.romaji}
                    imageUrl={currentVocab.imageUrl}
                    lessonNumber={currentLesson}
                    audioDeviceId={microphoneDeviceId}
                    onRecordingStarted={refreshMicrophoneInputs}
                    lessonGrammars={lessonGrammarLinks}
                    grammarLessonNumberById={grammarLessonNumberById}
                    onSpeakJa={handleExampleJapanese}
                    onSpeakVi={handleExampleVietnamese}
                    onSpeakBoth={handleExamplePronounce}
                  />
                ))}
              </ul>
            </section>
          ) : null}
          </>
          ) : (
            <div className="empty-state">
              <p>Chưa có từ trong bài này. Bấm Sửa → + Thêm để tạo từ mới.</p>
            </div>
          )}
          </div>
        </div>
        </>
      ) : (
        <>
          {vocabHeader}
          {accessDenied && !isGroup ? (
            <ContentAccessNotice message={`Bài ${currentLesson} cần gói học phù hợp hoặc sách từ vựng tương ứng.`} />
          ) : (
            <div className="empty-state">
              <p>
                {isGroup
                  ? 'Chưa tải được từ vựng của nhóm tổng hợp này. Thử chọn bài khác hoặc tải lại trang.'
                  : `Dữ liệu từ vựng cho Bài ${currentLesson} chưa có sẵn. Hãy chọn bài khác nhé!`}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
