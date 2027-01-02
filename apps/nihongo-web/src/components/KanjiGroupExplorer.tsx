'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useKanjiAllJlptQuery } from '../hooks/queries';
import type { KanjiComponent } from '../types/api';
import {
  buildKanjiGroupData,
  collectGroupSampleWords,
  entryJlptLevel,
  kanjiEntrySearchText,
  KANJI_GROUP_LEVELS,
  type KanjiComponentGroup,
  type KanjiGroupData,
  type KanjiGroupLevel,
  type KanjiLayoutGroup,
} from '../utils/kanjiGroups';
import type { KanjiComponentIndex } from '../utils/kanji-structure';
import {
  loadComponentIndex,
  loadComponentInfo,
  type ComponentInfoMap,
} from '../utils/kanji-structure-fetch';
import KanjiLayoutIcon from './KanjiLayoutIcon';
import './KanjiGroupExplorer.css';

const PAGE_SIZE = 24;
const PREVIEW_CHARS = 12;

type GroupMode = 'component' | 'layout';

interface KanjiGroupExplorerProps {
  /** Chữ đang phân tích ở tab bên cạnh — dùng để gợi ý nhóm của chữ này. */
  currentChar?: string | null;
  /** Bấm một chữ trong nhóm → mở phân tích chữ đó. */
  onPickChar: (char: string) => void;
}

function normalizeQuery(value: string): string {
  return value.trim().toLowerCase();
}

function matchesTexts(query: string, values: Array<string | null | undefined>): boolean {
  if (!query) return true;
  return values.some((value) => value?.toLowerCase().includes(query));
}

function entryMatchesQuery(data: KanjiGroupData, char: string, query: string): boolean {
  const entry = data.entriesByChar.get(char);
  return entry ? kanjiEntrySearchText(entry).includes(query) : false;
}

function componentInfoFor(
  group: KanjiComponentGroup,
  parts: ComponentInfoMap,
): KanjiComponent | undefined {
  return parts[group.component] ?? group.forms.map((form) => parts[form]).find(Boolean);
}

function componentHeading(info: KanjiComponent | undefined, fallback: string): string {
  if (!info) return fallback;
  return info.isRadical ? `Bộ ${info.hanViet}` : info.hanViet;
}

function groupTitle(
  group: KanjiComponentGroup | KanjiLayoutGroup,
  parts: ComponentInfoMap,
): { title: string; subtitle: string; variants: string[] } {
  if ('component' in group) {
    const info = componentInfoFor(group, parts);
    const variants = group.forms.filter((form) => form && form !== group.component);
    const bits = [
      info?.nameJp ? `(${info.nameJp})` : '',
      info?.meaningVi ?? '',
      variants.length > 0 ? `biến thể ${variants.join(' ')}` : '',
    ].filter(Boolean);
    return {
      title: componentHeading(info, group.component),
      subtitle: bits.join(' · '),
      variants,
    };
  }
  return {
    title: group.label,
    subtitle: `${group.chars.length} chữ trong CSDL có cùng kiểu bố cục`,
    variants: [],
  };
}

function charTitle(data: KanjiGroupData, char: string): string {
  const entry = data.entriesByChar.get(char);
  if (!entry) return `Phân tích ${char}`;
  const vocab = (entry.vocabularies ?? [])
    .slice(0, 2)
    .map((item) => `${item.word} (${item.reading}): ${item.meaningVi}`)
    .join(' · ');
  return [
    `${char}${entry.hanViet ? ` — ${entry.hanViet}` : ''}`,
    entry.meaningVi,
    entryJlptLevel(entry) ? `JLPT ${entryJlptLevel(entry)}` : '',
    entry.lesson?.lessonNumber ? `Bài ${entry.lesson.lessonNumber}` : '',
    vocab ? `Từ DB: ${vocab}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function GroupCard({
  group,
  data,
  parts,
  currentChar,
  onPickChar,
}: {
  group: KanjiComponentGroup | KanjiLayoutGroup;
  data: KanjiGroupData;
  parts: ComponentInfoMap;
  currentChar?: string | null;
  onPickChar: (char: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const heading = groupTitle(group, parts);
  const chars = expanded ? group.chars : group.chars.slice(0, PREVIEW_CHARS);
  const hiddenCount = group.chars.length - PREVIEW_CHARS;
  const samples = collectGroupSampleWords(data.entriesByChar, group.chars, 3);
  const isLayout = 'symbol' in group;

  return (
    <article className="ksg-card glass-panel">
      <header className="ksg-card-head">
        <div className="ksg-glyph japanese-text" aria-hidden="true">
          {isLayout ? <KanjiLayoutIcon symbol={group.symbol} className="ksg-layout-icon" /> : group.component}
        </div>
        <div className="ksg-card-heading">
          <h3 className="ksg-card-title">
            <span className={isLayout ? 'ksg-layout-title' : 'japanese-text'}>{heading.title}</span>
          </h3>
          {heading.subtitle && <p className="ksg-card-subtitle">{heading.subtitle}</p>}
        </div>
        <span className="ksg-card-count">{group.chars.length} chữ</span>
      </header>

      <div className="ksg-chars" role="list" aria-label={`Các chữ kanji trong nhóm ${heading.title}`}>
        {chars.map((char) => {
          const entry = data.entriesByChar.get(char);
          return (
            <button
              key={char}
              type="button"
              role="listitem"
              className={`ksg-char${char === currentChar ? ' is-active' : ''}`}
              title={charTitle(data, char)}
              aria-label={`Phân tích ${char}${entry?.meaningVi ? ` — ${entry.meaningVi}` : ''}`}
              onClick={() => onPickChar(char)}
            >
              <span className="ksg-char-glyph japanese-text">{char}</span>
              {entry?.hanViet && <span className="ksg-char-hv">{entry.hanViet}</span>}
            </button>
          );
        })}
      </div>

      {hiddenCount > 0 && (
        <button
          type="button"
          className="ksg-expand-btn"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? 'Thu gọn' : `Xem thêm ${hiddenCount} chữ`}
        </button>
      )}

      {samples.length > 0 && (
        <div className="ksg-words" aria-label="Từ vựng trong CSDL">
          <span className="ksg-words-label">Từ vựng DB</span>
          <div className="ksg-words-list">
            {samples.map((sample) => (
              <span
                key={`${sample.character}-${sample.word}-${sample.reading}`}
                className="ksg-word"
                title={`${sample.word} (${sample.reading}): ${sample.meaningVi}`}
              >
                <span className="japanese-text">{sample.word}</span>
                {sample.reading && sample.reading !== sample.word && (
                  <span className="ksg-word-reading japanese-text">{sample.reading}</span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

export default function KanjiGroupExplorer({
  currentChar,
  onPickChar,
}: KanjiGroupExplorerProps) {
  const { data: entries = [], isLoading: loadingEntries } = useKanjiAllJlptQuery(true);
  const [index, setIndex] = useState<KanjiComponentIndex | null>(null);
  const [parts, setParts] = useState<ComponentInfoMap>({});
  const [mode, setMode] = useState<GroupMode>('component');
  const [level, setLevel] = useState<KanjiGroupLevel>('ALL');
  const [query, setQuery] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadComponentIndex()
      .then((value) => {
        if (!cancelled) setIndex(value);
      })
      .catch(() => {
        if (!cancelled) setIndex({});
      });
    void loadComponentInfo()
      .then((value) => {
        if (!cancelled) setParts(value);
      })
      .catch(() => {
        if (!cancelled) setParts({});
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [mode, level, query]);

  const groupData = useMemo(
    () => (index ? buildKanjiGroupData(entries, index) : null),
    [entries, index],
  );

  const currentGroups = useMemo(() => {
    if (!groupData || !currentChar) return [];
    return groupData.componentGroups.filter((group) => group.chars.includes(currentChar));
  }, [groupData, currentChar]);

  const filteredComponentGroups = useMemo(() => {
    if (!groupData) return [];
    const q = normalizeQuery(query);
    return groupData.componentGroups
      .map((group) => ({
        ...group,
        chars:
          level === 'ALL'
            ? group.chars
            : group.chars.filter(
                (char) => entryJlptLevel(groupData.entriesByChar.get(char)) === level,
              ),
      }))
      .filter((group) => {
        if (group.chars.length < 2) return false;
        const info = componentInfoFor(group, parts);
        const metaMatch = matchesTexts(q, [
          group.component,
          ...group.forms,
          info?.hanViet,
          info?.meaningVi,
          info?.nameJp,
          info?.baseChar,
        ]);
        if (!q || metaMatch) return true;
        return group.chars.some((char) => entryMatchesQuery(groupData, char, q));
      })
      .sort(
        (a, b) =>
          b.chars.length - a.chars.length || a.component.localeCompare(b.component, 'ja'),
      );
  }, [groupData, level, parts, query]);

  const filteredLayoutGroups = useMemo(() => {
    if (!groupData) return [];
    const q = normalizeQuery(query);
    return groupData.layoutGroups
      .map((group) => ({
        ...group,
        chars:
          level === 'ALL'
            ? group.chars
            : group.chars.filter(
                (char) => entryJlptLevel(groupData.entriesByChar.get(char)) === level,
              ),
      }))
      .filter((group) => {
        if (group.chars.length < 2) return false;
        if (!q || matchesTexts(q, [group.symbol, group.label])) return true;
        return group.chars.some((char) => entryMatchesQuery(groupData, char, q));
      });
  }, [groupData, level, query]);

  const groups = mode === 'component' ? filteredComponentGroups : filteredLayoutGroups;
  const shownGroups = groups.slice(0, visible);
  const totalChars = groupData?.entriesByChar.size ?? 0;
  const loading = loadingEntries || index === null;

  const focusCurrentGroup = (component: string) => {
    setMode('component');
    setLevel('ALL');
    setQuery(component);
    requestAnimationFrame(() => {
      rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <div className="ksg-explorer" ref={rootRef}>
      <section className="ksg-intro glass-panel">
        <div>
          <h3 className="ksg-intro-title">Nhóm kanji cùng cấu tạo</h3>
          <p className="ksg-intro-text">
            Tự động nhóm các chữ kanji đang có trong CSDL của ứng dụng theo thành phần cấu tạo
            hoặc kiểu bố cục. Bấm vào một chữ để xem phân tích chi tiết và từ vựng đi kèm.
          </p>
        </div>
        {groupData && !loading && (
          <span className="ksg-dataset-stat">
            {totalChars.toLocaleString('vi-VN')} chữ trong CSDL
          </span>
        )}
      </section>

      {currentChar && currentGroups.length > 0 && (
        <section className="ksg-current glass-panel" aria-label={`Nhóm cấu tạo của chữ ${currentChar}`}>
          <span className="ksg-current-label">
            Chữ <strong className="japanese-text">{currentChar}</strong> thuộc nhóm:
          </span>
          <div className="ksg-current-list">
            {currentGroups.map((group) => {
              const info = componentInfoFor(group, parts);
              return (
                <button
                  key={group.component}
                  type="button"
                  className="ksg-current-chip"
                  onClick={() => focusCurrentGroup(group.component)}
                  title={`Lọc nhóm ${componentHeading(info, group.component)}`}
                >
                  <span className="japanese-text">{group.component}</span>
                  <span className="ksg-current-name">{componentHeading(info, group.component)}</span>
                  <span className="ksg-current-count">{group.chars.length}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="ksg-toolbar">
        <div className="ksg-tabs" role="tablist" aria-label="Cách nhóm kanji">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'component'}
            className={`ksg-tab${mode === 'component' ? ' is-active' : ''}`}
            onClick={() => setMode('component')}
          >
            Cùng thành phần
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'layout'}
            className={`ksg-tab${mode === 'layout' ? ' is-active' : ''}`}
            onClick={() => setMode('layout')}
          >
            Cùng bố cục
          </button>
        </div>
        <div className="ksg-search-wrap">
          <input
            type="search"
            className="ksg-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Lọc nhóm kanji"
            placeholder={
              mode === 'component'
                ? 'Lọc theo thành phần, chữ, Hán Việt, nghĩa hoặc từ vựng…'
                : 'Lọc theo bố cục, chữ, Hán Việt, nghĩa hoặc từ vựng…'
            }
          />
        </div>
      </div>

      <div className="ksg-levels" role="group" aria-label="Lọc theo cấp JLPT">
        <button
          type="button"
          className={`ksg-level${level === 'ALL' ? ' is-active' : ''}`}
          aria-pressed={level === 'ALL'}
          onClick={() => setLevel('ALL')}
        >
          Tất cả
        </button>
        {KANJI_GROUP_LEVELS.map((value) => (
          <button
            key={value}
            type="button"
            className={`ksg-level ksg-level--${value.toLowerCase()}${level === value ? ' is-active' : ''}`}
            aria-pressed={level === value}
            onClick={() => setLevel(value)}
          >
            {value}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="ksg-status glass-panel">Đang tải kanji và cấu tạo từ CSDL…</p>
      ) : !groupData || totalChars === 0 ? (
        <p className="ksg-status glass-panel">
          Chưa có dữ liệu kanji trong CSDL ở phạm vi tài khoản này.
        </p>
      ) : groups.length === 0 ? (
        <p className="ksg-status glass-panel">Không có nhóm kanji nào khớp bộ lọc.</p>
      ) : (
        <>
          <p className="ksg-result-meta">
            Hiển thị <strong>{shownGroups.length}</strong> / <strong>{groups.length}</strong> nhóm
            {level !== 'ALL' ? ` · JLPT ${level}` : ''} · dữ liệu kanji &amp; từ vựng trong CSDL
          </p>
          <div className="ksg-grid">
            {shownGroups.map((group) => (
              <GroupCard
                key={'symbol' in group ? `layout-${group.symbol}` : `component-${group.component}`}
                group={group}
                data={groupData}
                parts={parts}
                currentChar={currentChar}
                onPickChar={onPickChar}
              />
            ))}
          </div>
          {visible < groups.length && (
            <div className="ksg-more">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setVisible((value) => value + PAGE_SIZE)}
              >
                Xem thêm {Math.min(PAGE_SIZE, groups.length - visible)} nhóm
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
