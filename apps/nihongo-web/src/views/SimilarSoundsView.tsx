'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import PronunciationHint from '../components/PronunciationHint';
import {
  SIMILAR_SOUND_CATEGORIES,
  SIMILAR_SOUND_CATEGORY_MAP,
  SIMILAR_SOUND_PAIRS,
  type SimilarSoundCategoryId,
  type SimilarSoundPair,
  type SimilarSoundWord,
} from '../data/similarSoundPairs';
import { kanaToRomaji, pronunciationHint } from '../utils/kanaToRomaji';
import { playAudio } from '../utils/speech';
import './SimilarSoundsView.css';

type CategoryFilter = 'all' | SimilarSoundCategoryId;
type Mode = 'study' | 'practice';
type QuizSide = 'a' | 'b';

interface QuizState {
  pair: SimilarSoundPair;
  side: QuizSide;
}

const SLOW_PLAYBACK_RATE = 0.55;

function playJapanese(kana: string, slow = false): void {
  if (slow) playAudio(kana, 'ja-JP', { rate: SLOW_PLAYBACK_RATE });
  else playAudio(kana, 'ja-JP');
}

function pickQuestion(pool: SimilarSoundPair[], excludeId?: string): QuizState | null {
  if (pool.length === 0) return null;
  const candidates =
    pool.length > 1 && excludeId ? pool.filter((pair) => pair.id !== excludeId) : pool;
  const pair = candidates[Math.floor(Math.random() * candidates.length)];
  const side: QuizSide = Math.random() < 0.5 ? 'a' : 'b';
  return { pair, side };
}

function formatWord(word: SimilarSoundWord): string {
  const head = word.kanji ? `${word.kanji} (${word.kana})` : word.kana;
  return `${head} — ${word.meaning}`;
}

function matchesQuery(pair: SimilarSoundPair, query: string): boolean {
  if (!query) return true;
  const category = SIMILAR_SOUND_CATEGORY_MAP[pair.category];
  const haystack = [
    pair.contrast,
    pair.tip,
    category.label,
    category.ja,
    ...[pair.a, pair.b].flatMap((word) => [
      word.kana,
      word.kanji ?? '',
      kanaToRomaji(word.kana),
      pronunciationHint(word.kana) ?? '',
      word.meaning,
      word.level,
    ]),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
}

function WordSide({ word, hideMeaning }: { word: SimilarSoundWord; hideMeaning: boolean }) {
  return (
    <div className="similar-word">
      <div className="similar-word__head">
        <span className="similar-word__level">{word.level}</span>
        <div className="similar-word__actions">
          <button
            type="button"
            className="similar-word__audio"
            onClick={() => playJapanese(word.kana)}
            title="Nghe phát âm"
            aria-label={`Nghe ${word.kana}`}
          >
            🔊
          </button>
          <button
            type="button"
            className="similar-word__audio"
            onClick={() => playJapanese(word.kana, true)}
            title="Nghe chậm (0.55x)"
            aria-label={`Nghe chậm ${word.kana}`}
          >
            🐢
          </button>
        </div>
      </div>
      {word.kanji ? <p className="similar-word__kanji japanese-text">{word.kanji}</p> : null}
      <p
        className={`similar-word__kana japanese-text${word.kanji ? '' : ' similar-word__kana--solo'}`}
      >
        {word.kana}
      </p>
      <p className="similar-word__romaji">{kanaToRomaji(word.kana)}</p>
      <PronunciationHint kana={word.kana} compact showPlay={false} />
      {hideMeaning ? (
        <p className="similar-word__meaning similar-word__meaning--hidden">Nghĩa đang ẩn</p>
      ) : (
        <p className="similar-word__meaning">
          {word.emoji ? <span aria-hidden="true">{word.emoji} </span> : null}
          {word.meaning}
        </p>
      )}
    </div>
  );
}

function PairCard({ pair, hideMeaning }: { pair: SimilarSoundPair; hideMeaning: boolean }) {
  return (
    <article className={`similar-card similar-card--${pair.category}`} data-category={pair.category}>
      <div className="similar-card__head">
        <span className="similar-card__contrast">{pair.contrast}</span>
        <span className="similar-card__category">
          {SIMILAR_SOUND_CATEGORY_MAP[pair.category].label}
        </span>
      </div>
      <div className="similar-card__words">
        <WordSide word={pair.a} hideMeaning={hideMeaning} />
        <span className="similar-card__vs" aria-hidden="true">
          vs
        </span>
        <WordSide word={pair.b} hideMeaning={hideMeaning} />
      </div>
      <p className="similar-card__tip">{pair.tip}</p>
    </article>
  );
}

export default function SimilarSoundsView() {
  const [mode, setMode] = useState<Mode>('study');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [hideMeaning, setHideMeaning] = useState(false);
  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const [choice, setChoice] = useState<QuizSide | null>(null);
  const [lastCorrect, setLastCorrect] = useState<boolean | null>(null);
  const [score, setScore] = useState({ correct: 0, answered: 0 });

  const categoryCounts = useMemo(() => {
    const counts: Record<SimilarSoundCategoryId, number> = {
      voicing: 0,
      handakuon: 0,
      sokuon: 0,
      'long-vowel': 0,
      yoon: 0,
    };
    for (const pair of SIMILAR_SOUND_PAIRS) counts[pair.category] += 1;
    return counts;
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredPairs = useMemo(
    () =>
      SIMILAR_SOUND_PAIRS.filter(
        (pair) =>
          (category === 'all' || pair.category === category) && matchesQuery(pair, normalizedQuery),
      ),
    [category, normalizedQuery],
  );

  const practicePool = useMemo(
    () =>
      SIMILAR_SOUND_PAIRS.filter((pair) => category === 'all' || pair.category === category),
    [category],
  );

  const selectCategory = (next: CategoryFilter) => {
    setCategory(next);
    setQuiz(null);
    setChoice(null);
    setLastCorrect(null);
    setScore({ correct: 0, answered: 0 });
  };

  const resetFilters = () => {
    selectCategory('all');
    setQuery('');
    setHideMeaning(false);
  };

  const startPractice = () => {
    const question = pickQuestion(practicePool);
    setQuiz(question);
    setChoice(null);
    setLastCorrect(null);
    setScore({ correct: 0, answered: 0 });
    if (question) playJapanese(question.pair[question.side].kana);
  };

  const answer = (side: QuizSide) => {
    if (!quiz || choice !== null) return;
    const correct = side === quiz.side;
    setChoice(side);
    setLastCorrect(correct);
    setScore((prev) => ({
      correct: prev.correct + (correct ? 1 : 0),
      answered: prev.answered + 1,
    }));
  };

  const nextQuestion = () => {
    const question = pickQuestion(practicePool, quiz?.pair.id);
    setQuiz(question);
    setChoice(null);
    setLastCorrect(null);
    if (question) playJapanese(question.pair[question.side].kana);
  };

  const hasActiveFilter = category !== 'all' || query.trim() !== '';

  return (
    <div className="container similar-sounds-view">
      <header className="similar-sounds-header">
        <p className="similar-sounds-kicker">音の聞き分け · Luyện tai</p>
        <h1 className="view-title">Từ phát âm gần giống nhau</h1>
        <p className="similar-sounds-subtitle">
          Những cặp từ chỉ khác nhau một nét âm nhỏ: hữu thanh ↔ vô thanh, b ↔ p, âm ngắt っ,
          trường âm hay âm ghép ゃ/ゅ/ょ. Bấm 🔊 để nghe, 🐢 để nghe chậm, rồi chuyển sang{' '}
          <strong>Luyện nghe</strong> để chọn đúng từ vừa nghe. Xem thêm{' '}
          <Link href="/sound-changes">Biến âm</Link>,{' '}
          <Link href="/pronunciation-rules">Quy tắc phát âm</Link> và{' '}
          <Link href="/irregular-readings">Từ đọc đặc biệt</Link>.
        </p>
        <p className="similar-sounds-note">
          <strong>Mẹo nghe:</strong> ん trước b/p/m nghe gần như <em>m</em> (さんびゃく →
          sam-byaku); っ làm ngắt hơi trước phụ âm sau (ろっぴゃく → rop-pyaku). Các nút 🐢 đọc
          chậm 0.55x để nghe rõ khoảng ngắt và độ dài nhịp.
        </p>
      </header>

      <section className="similar-sounds-guide" aria-label="Nhóm cặp từ gần âm">
        <button
          type="button"
          className={`similar-sounds-guide-card${category === 'all' ? ' is-active' : ''}`}
          onClick={() => selectCategory('all')}
          aria-pressed={category === 'all'}
        >
          <span className="similar-sounds-guide-card__top">
            <span className="similar-sounds-guide-card__ja japanese-text">すべて</span>
            <span className="similar-sounds-guide-card__count">{SIMILAR_SOUND_PAIRS.length} cặp</span>
          </span>
          <strong>Tất cả nhóm</strong>
          <span className="similar-sounds-guide-card__desc">
            Trộn đều các kiểu dễ nhầm để luyện tai.
          </span>
        </button>
        {SIMILAR_SOUND_CATEGORIES.map((item) => {
          const active = category === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`similar-sounds-guide-card${active ? ' is-active' : ''}`}
              onClick={() => selectCategory(active ? 'all' : item.id)}
              aria-pressed={active}
            >
              <span className="similar-sounds-guide-card__top">
                <span className="similar-sounds-guide-card__ja japanese-text">{item.ja}</span>
                <span className="similar-sounds-guide-card__count">
                  {categoryCounts[item.id]} cặp
                </span>
              </span>
              <strong>{item.label}</strong>
              <span className="similar-sounds-guide-card__desc">{item.description}</span>
            </button>
          );
        })}
      </section>

      <div className="similar-sounds-mode-row">
        <div className="similar-sounds-mode" role="group" aria-label="Chế độ học">
          <button
            type="button"
            className={mode === 'study' ? 'is-active' : ''}
            onClick={() => setMode('study')}
            aria-pressed={mode === 'study'}
          >
            📚 Học &amp; nghe
          </button>
          <button
            type="button"
            className={mode === 'practice' ? 'is-active' : ''}
            onClick={() => setMode('practice')}
            aria-pressed={mode === 'practice'}
          >
            🎧 Luyện nghe
          </button>
        </div>
        <span className="similar-sounds-mode-info">
          {category === 'all'
            ? `Tất cả ${SIMILAR_SOUND_PAIRS.length} cặp`
            : `Nhóm ${SIMILAR_SOUND_CATEGORY_MAP[category].label}`}
        </span>
      </div>

      {mode === 'study' ? (
        <>
          <section className="similar-sounds-controls" aria-label="Bộ lọc cặp từ gần âm">
            <div className="similar-sounds-search-row">
              <label className="similar-sounds-search">
                <span className="similar-sounds-search__icon" aria-hidden="true">
                  検
                </span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Tìm kana, kanji, romaji hoặc nghĩa…"
                  aria-label="Tìm cặp từ gần âm"
                />
              </label>
              <button
                type="button"
                className={`similar-sounds-toggle${hideMeaning ? ' is-active' : ''}`}
                onClick={() => setHideMeaning((value) => !value)}
                aria-pressed={hideMeaning}
              >
                ◉ {hideMeaning ? 'Hiện nghĩa' : 'Ẩn nghĩa'}
              </button>
              {hasActiveFilter ? (
                <button type="button" className="similar-sounds-reset" onClick={resetFilters}>
                  Xóa lọc
                </button>
              ) : null}
            </div>
          </section>

          <div className="similar-sounds-summary" role="status">
            Hiển thị <strong>{filteredPairs.length}</strong> / {SIMILAR_SOUND_PAIRS.length} cặp
            {category !== 'all'
              ? ` · ${SIMILAR_SOUND_CATEGORY_MAP[category].label}`
              : ' · N5 → N1'}
          </div>

          {filteredPairs.length === 0 ? (
            <div className="empty-state similar-sounds-empty">
              <p>Không tìm thấy cặp từ phù hợp.</p>
              <button type="button" className="btn btn-outline" onClick={resetFilters}>
                Xóa bộ lọc
              </button>
            </div>
          ) : (
            <div className="similar-sounds-grid">
              {filteredPairs.map((pair) => (
                <PairCard key={pair.id} pair={pair} hideMeaning={hideMeaning} />
              ))}
            </div>
          )}
        </>
      ) : (
        <section className="similar-practice" aria-labelledby="similar-practice-title">
          <div className="similar-practice__head">
            <div>
              <h2 id="similar-practice-title">Luyện nghe phân biệt</h2>
              <p>
                Máy sẽ đọc một trong hai từ. Nghe kỹ rồi chọn từ đúng; có thể nghe lại hoặc nghe
                chậm.
              </p>
            </div>
            {quiz ? (
              <div className="similar-practice__score" role="status">
                Đúng {score.correct}/{score.answered}
              </div>
            ) : null}
          </div>

          {practicePool.length === 0 ? (
            <p>Chưa có cặp từ nào trong nhóm này.</p>
          ) : !quiz ? (
            <div className="similar-practice__intro">
              <p>
                Nhóm hiện tại có <strong>{practicePool.length}</strong> cặp. Mỗi câu hỏi chọn ngẫu
                nhiên một cặp và một trong hai từ — mỗi câu chỉ có một đáp án đúng.
              </p>
              <button type="button" className="btn btn-primary" onClick={startPractice}>
                🎧 Bắt đầu luyện nghe
              </button>
            </div>
          ) : (
            <>
              <div className="similar-practice__player">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => playJapanese(quiz.pair[quiz.side].kana)}
                >
                  🔊 Nghe lại
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => playJapanese(quiz.pair[quiz.side].kana, true)}
                >
                  🐢 Nghe chậm
                </button>
                <span className="similar-practice__prompt">
                  Nghe rồi chọn 1 trong 2 từ bên dưới.
                </span>
              </div>

              <div className="similar-practice__choices">
                {(['a', 'b'] as const).map((side) => {
                  const word = quiz.pair[side];
                  const revealed = choice !== null;
                  const isAnswer = side === quiz.side;
                  const isPicked = choice === side;
                  const stateClass = revealed
                    ? isAnswer
                      ? ' is-correct'
                      : isPicked
                        ? ' is-wrong'
                        : ''
                    : '';
                  return (
                    <div className="similar-choice-card" key={side}>
                      <button
                        type="button"
                        className={`similar-choice${stateClass}`}
                        onClick={() => answer(side)}
                        disabled={revealed}
                        aria-label={`Chọn ${word.kana}`}
                      >
                        {word.kanji ? (
                          <span className="similar-choice__kanji japanese-text">{word.kanji}</span>
                        ) : null}
                        <span className="similar-choice__kana japanese-text">{word.kana}</span>
                        {revealed ? (
                          <span className="similar-choice__meaning">{word.meaning}</span>
                        ) : null}
                      </button>
                      {revealed ? (
                        <div className="similar-choice__audios">
                          <button
                            type="button"
                            className="similar-choice__audio"
                            onClick={() => playJapanese(word.kana)}
                            title="Nghe phát âm"
                            aria-label={`Nghe ${word.kana}`}
                          >
                            🔊
                          </button>
                          <button
                            type="button"
                            className="similar-choice__audio"
                            onClick={() => playJapanese(word.kana, true)}
                            title="Nghe chậm (0.55x)"
                            aria-label={`Nghe chậm ${word.kana}`}
                          >
                            🐢
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {choice !== null ? (
                <div
                  className={`similar-practice__feedback${lastCorrect ? ' is-correct' : ' is-wrong'}`}
                  role="status"
                >
                  <strong>{lastCorrect ? 'Chính xác!' : 'Chưa đúng.'}</strong>{' '}
                  {lastCorrect
                    ? `Bạn nghe đúng ${formatWord(quiz.pair[quiz.side])}.`
                    : `Đáp án là ${formatWord(quiz.pair[quiz.side])}.`}{' '}
                  {quiz.pair.tip}
                </div>
              ) : null}

              {choice !== null ? (
                <div className="similar-practice__actions">
                  <button type="button" className="btn btn-primary" onClick={nextQuestion}>
                    Câu tiếp theo →
                  </button>
                </div>
              ) : null}
            </>
          )}
        </section>
      )}
    </div>
  );
}
