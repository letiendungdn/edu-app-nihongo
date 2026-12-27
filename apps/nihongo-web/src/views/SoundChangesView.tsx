'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  JLPT_LEVELS,
  SOUND_CHANGE_ENTRIES,
  SOUND_CHANGE_KIND_MAP,
  SOUND_CHANGE_KINDS,
  type JlptLevel,
  type SoundChangeEntry,
  type SoundChangeKind,
} from '../data/japaneseSoundChanges';
import { kanaToRomaji, pronunciationHint } from '../utils/kanaToRomaji';
import PronunciationHint from '../components/PronunciationHint';
import {
  loadSpeechVoices,
  playAudio,
  SPEECH_LANG,
  speechTextFromJapanese,
} from '../utils/speech';
import './SoundChangesView.css';

type LevelFilter = 'ALL' | JlptLevel;
type KindFilter = 'ALL' | SoundChangeKind;

function audioTextFor(entry: SoundChangeEntry): string {
  const parts = entry.word.split('→');
  return parts[parts.length - 1].trim();
}

function speakJapanese(text: string) {
  const speech = speechTextFromJapanese(text);
  if (speech) void playAudio(speech, SPEECH_LANG.ja);
}

function romajiFor(entry: SoundChangeEntry): string {
  return kanaToRomaji(entry.reading);
}

function changeRomajiFor(entry: SoundChangeEntry): string {
  return kanaToRomaji(entry.change);
}

function matchesQuery(entry: SoundChangeEntry, query: string): boolean {
  if (!query) return true;
  const haystack = [
    entry.word,
    entry.reading,
    romajiFor(entry),
    pronunciationHint(entry.reading) ?? '',
    changeRomajiFor(entry),
    entry.meaning,
    entry.base,
    entry.change,
    entry.note,
    entry.subtype ?? '',
    SOUND_CHANGE_KIND_MAP[entry.kind].label,
    SOUND_CHANGE_KIND_MAP[entry.kind].ja,
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
}

export default function SoundChangesView() {
  const [level, setLevel] = useState<LevelFilter>('ALL');
  const [kind, setKind] = useState<KindFilter>('ALL');
  const [query, setQuery] = useState('');

  useEffect(() => {
    void loadSpeechVoices();
  }, []);

  const levelCounts = useMemo(
    () =>
      Object.fromEntries(
        JLPT_LEVELS.map((item) => [
          item,
          SOUND_CHANGE_ENTRIES.filter((entry) => entry.level === item).length,
        ]),
      ) as Record<JlptLevel, number>,
    [],
  );

  const kindCounts = useMemo(
    () =>
      Object.fromEntries(
        SOUND_CHANGE_KINDS.map((item) => [
          item.id,
          SOUND_CHANGE_ENTRIES.filter((entry) => entry.kind === item.id).length,
        ]),
      ) as Record<SoundChangeKind, number>,
    [],
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredEntries = useMemo(
    () =>
      SOUND_CHANGE_ENTRIES.filter(
        (entry) =>
          (level === 'ALL' || entry.level === level) &&
          (kind === 'ALL' || entry.kind === kind) &&
          matchesQuery(entry, normalizedQuery),
      ),
    [level, kind, normalizedQuery],
  );

  const groupedEntries = useMemo(
    () =>
      JLPT_LEVELS.map((item) => ({
        level: item,
        entries: filteredEntries.filter((entry) => entry.level === item),
      })).filter((group) => group.entries.length > 0),
    [filteredEntries],
  );

  const hasActiveFilter =
    level !== 'ALL' || kind !== 'ALL' || normalizedQuery.length > 0;

  const resetFilters = () => {
    setLevel('ALL');
    setKind('ALL');
    setQuery('');
  };

  return (
    <div className="container sound-changes-view">
      <header className="sound-changes-header">
        <p className="sound-changes-kicker">音変化 · Biến âm</p>
        <h2 className="view-title">Biến âm trong tiếng Nhật</h2>
        <p className="sound-changes-subtitle">
          Tuyển chọn từ vựng bị biến âm khi ghép từ hoặc chia động từ, xếp theo JLPT từ N5
          đến N1 (phân loại mang tính tham khảo). Bấm loa để nghe phát âm, chọn thẻ kiểu biến
          âm để lọc nhanh.
        </p>
        <p className="sound-changes-pronunciation-note">
          <strong>Mẹo đọc:</strong> ん trước b/p/m nghe gần như <em>m</em> (さんびゃく →
          sam-byaku); っ làm ngắt nhịp trước phụ âm sau (がっこう → gak-kou), với ぴゃ/ぱ/ば
          thì môi khép im một nhịp rồi bật nhẹ ra. Mục nào có gợi ý{' '}
          <span className="japanese-text">Đọc nghe như</span> thì đọc theo gợi ý đó; bấm 🐢
          cạnh gợi ý để nghe chậm cho rõ khoảng ngắt.
        </p>
        <p className="sound-changes-related">
          <Link href="/similar-sounds">🎧 Luyện nghe các cặp từ phát âm gần giống nhau →</Link>
        </p>
      </header>

      <section className="sound-changes-guide" aria-label="Các kiểu biến âm">
        {SOUND_CHANGE_KINDS.map((item) => {
          const active = kind === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`sound-changes-guide-card${active ? ' is-active' : ''}`}
              onClick={() => setKind(active ? 'ALL' : item.id)}
              aria-pressed={active}
            >
              <span className="sound-changes-guide-card__top">
                <span className="sound-changes-guide-card__ja japanese-text">{item.ja}</span>
                <span className="sound-changes-guide-card__count">{kindCounts[item.id]} mục</span>
              </span>
              <strong>{item.label}</strong>
              <span className="sound-changes-guide-card__desc">{item.description}</span>
            </button>
          );
        })}
      </section>

      <section className="sound-changes-controls" aria-label="Bộ lọc biến âm">
        <div className="sound-changes-filter-row">
          <span className="sound-changes-filter-label">JLPT</span>
          <div className="sound-changes-pills">
            <button
              type="button"
              className={`sound-changes-pill${level === 'ALL' ? ' is-active' : ''}`}
              onClick={() => setLevel('ALL')}
              aria-pressed={level === 'ALL'}
            >
              Tất cả <span>{SOUND_CHANGE_ENTRIES.length}</span>
            </button>
            {JLPT_LEVELS.map((item) => (
              <button
                key={item}
                type="button"
                className={`sound-changes-pill sound-changes-pill--level${level === item ? ' is-active' : ''}`}
                onClick={() => setLevel(item)}
                aria-pressed={level === item}
                aria-label={`Lọc ${item} (${levelCounts[item]} mục)`}
              >
                {item} <span>{levelCounts[item]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="sound-changes-filter-row">
          <span className="sound-changes-filter-label">Kiểu</span>
          <div className="sound-changes-pills">
            <button
              type="button"
              className={`sound-changes-pill${kind === 'ALL' ? ' is-active' : ''}`}
              onClick={() => setKind('ALL')}
              aria-pressed={kind === 'ALL'}
              aria-label="Lọc tất cả kiểu biến âm"
            >
              Tất cả
            </button>
            {SOUND_CHANGE_KINDS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`sound-changes-pill${kind === item.id ? ' is-active' : ''}`}
                onClick={() => setKind(item.id)}
                aria-pressed={kind === item.id}
                aria-label={`Lọc kiểu ${item.label} (${kindCounts[item.id]} mục)`}
              >
                {item.label} <span>{kindCounts[item.id]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="sound-changes-search-row">
          <label className="sound-changes-search">
            <span className="sound-changes-search__icon" aria-hidden="true">
              検
            </span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm từ, cách đọc, nghĩa hoặc thành phần…"
              aria-label="Tìm từ bị biến âm"
            />
          </label>
          {hasActiveFilter ? (
            <button type="button" className="sound-changes-reset" onClick={resetFilters}>
              Xóa lọc
            </button>
          ) : null}
        </div>
      </section>

      <div className="sound-changes-summary" role="status">
        Hiển thị <strong>{filteredEntries.length}</strong> / {SOUND_CHANGE_ENTRIES.length} mục
        {hasActiveFilter ? ' theo bộ lọc hiện tại' : ' — N5 → N1'}
      </div>

      {groupedEntries.length === 0 ? (
        <div className="empty-state sound-changes-empty">
          <p>Không tìm thấy mục biến âm phù hợp.</p>
          <button type="button" className="btn btn-outline" onClick={resetFilters}>
            Xóa bộ lọc
          </button>
        </div>
      ) : (
        groupedEntries.map((group) => (
          <section
            key={group.level}
            className="sound-changes-level"
            aria-labelledby={`sound-changes-level-${group.level}`}
          >
            <div className="sound-changes-level__head">
              <h3 id={`sound-changes-level-${group.level}`} className="sound-changes-level__title">
                {group.level}
              </h3>
              <span className="sound-changes-level__count">{group.entries.length} mục</span>
            </div>

            <ul className="sound-changes-list">
              {group.entries.map((entry) => {
                const kindMeta = SOUND_CHANGE_KIND_MAP[entry.kind];
                return (
                  <li
                    key={entry.id}
                    className={`sound-change-card sound-change-card--${entry.kind}`}
                    data-kind={entry.kind}
                    data-level={entry.level}
                  >
                    <div className="sound-change-card__top">
                      <div className="sound-change-card__word-line">
                        <span className="sound-change-card__word japanese-text">{entry.word}</span>
                        <button
                          type="button"
                          className="sound-change-card__audio"
                          onClick={() => speakJapanese(audioTextFor(entry))}
                          title="Nghe phát âm"
                          aria-label={`Nghe phát âm ${audioTextFor(entry)}`}
                        >
                          🔊
                        </button>
                      </div>
                      <div className="sound-change-card__badges">
                        <span className="sound-change-card__level">{entry.level}</span>
                        <span className="sound-change-card__kind">{kindMeta.label}</span>
                        {entry.subtype ? (
                          <span className="sound-change-card__subtype japanese-text">
                            {entry.subtype}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <p className="sound-change-card__reading">
                      <span className="japanese-text">{entry.reading}</span>
                      <span className="sound-change-card__romaji">{romajiFor(entry)}</span>
                      <span className="sound-change-card__meaning">· {entry.meaning}</span>
                    </p>
                    <PronunciationHint
                      kana={entry.reading}
                      className="sound-change-card__pronunciation"
                    />

                    <p className="sound-change-card__base">
                      <span className="sound-change-card__field-label">Gốc</span>
                      <span className="japanese-text">{entry.base}</span>
                    </p>

                    <div className="sound-change-card__change">
                      <span className="sound-change-card__field-label">Biến âm</span>
                      <span className="japanese-text">{entry.change}</span>
                      <span className="sound-change-card__romaji">{changeRomajiFor(entry)}</span>
                    </div>

                    <p className="sound-change-card__note">{entry.note}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
