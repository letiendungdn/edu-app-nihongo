'use client';

import { useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { ExampleEnglish } from './VocabReading';
import SpeakerIcon from './SpeakerIcon';
import StrokeOrder from './StrokeOrder';
import VocabPicture from './VocabPicture';
import PronunciationAssessmentControl from './PronunciationAssessmentControl';
import { highlightKeys } from '../utils/grammarHighlight';
import { getStrokeText } from '../utils/japanese';
import { useGrammarSearch } from '../api/hooks/use-grammar';
import {
  buildExampleAnalysis,
  exampleFuriganaSegments,
  type ExampleAnalysisPart,
} from '../utils/vocabExampleAnalysis';
import { useVocabAnalysisMeta } from '../api/hooks/use-vocab';
import {
  grammarLessonHref,
  matchGrammarsInExample,
  type GrammarExampleMatch,
  type GrammarMatchInput,
} from '../utils/matchGrammarsInExample';
import type { VocabPatternExample } from '../utils/vocabPatternExample';
import type { FuriganaSegment } from '../utils/toFurigana';
import './VocabExampleLine.css';

const DEFAULT_KEYS = ['から', 'まで', 'より', 'は', 'が', 'を', 'に', 'で', 'と', 'も', 'へ'];

function renderHighlighted(text: string, keys: string[], keyPrefix: string): ReactNode[] {
  return highlightKeys(text, keys).map((seg, i) =>
    seg.kind === 'key' ? (
      <mark key={`${keyPrefix}-${i}`} className="vocab-example__hl">
        {seg.text}
      </mark>
    ) : (
      <span key={`${keyPrefix}-${i}`}>{seg.text}</span>
    ),
  );
}

function renderFurigana(
  ja: string,
  segments: FuriganaSegment[] | null,
  keys: string[],
): ReactNode {
  if (!segments) return <>{renderHighlighted(ja, keys, 'j')}</>;
  return (
    <>
      {segments.map(([text, ruby], i) =>
        ruby ? (
          <ruby key={i}>
            {renderHighlighted(text, keys, `r${i}`)}
            <rt>{ruby}</rt>
          </ruby>
        ) : (
          <span key={i}>{renderHighlighted(text, keys, `p${i}`)}</span>
        ),
      )}
    </>
  );
}

/**
 * Nghĩa thường mở đầu bằng đúng nhãn từ loại ("Trợ từ chủ đề (wa), …"). Vẽ cả hai thì lặp chữ,
 * nên: cắt phần trùng khi phần còn lại bắt đầu bằng dấu (ngoặc đọc, dấu phẩy…), còn nếu phần
 * còn lại là câu chữ bình thường thì giữ nguyên nghĩa và ẩn nhãn từ loại.
 */
function splitGloss(gloss: string, pos: string): { pos: string | null; text: string } {
  const g = gloss.trim();
  const p = pos.trim();
  if (!p || !g.toLowerCase().startsWith(p.toLowerCase())) {
    return { pos: p || null, text: g };
  }
  const rest = g.slice(p.length).trimStart();
  if (!rest) return { pos: p, text: '' };
  // Chỉ cắt khi phần còn lại bắt đầu bằng dấu — nghĩa là chú thích chứ không phải câu mới.
  if (!['(', '（', '[', '·', ':', '：', ',', '，', ';', '；', '-', '–', '—'].some((ch) => rest.startsWith(ch))) {
    return { pos: null, text: g };
  }
  const text = rest
    .replace(/^[（(][^）)]*[）)]/, '')
    .replace(/^[\s·:：,，;；\-–—]+/, '')
    .trim();
  return { pos: p, text };
}

export default function VocabExampleLine({
  example,
  keys = DEFAULT_KEYS,
  focusKanji,
  focusMeaning,
  focusKana,
  focusRomaji,
  imageUrl,
  lessonNumber,
  audioDeviceId,
  onRecordingStarted,
  lessonGrammars = [],
  grammarLessonNumberById,
  onSpeakJa,
  onSpeakVi,
  onSpeakBoth,
}: {
  example: VocabPatternExample;
  keys?: string[];
  focusKanji?: string | null;
  focusMeaning?: string | null;
  focusKana?: string | null;
  focusRomaji?: string | null;
  imageUrl?: string | null;
  audioDeviceId?: string;
  onRecordingStarted?: () => void;
  /** Bài hiện tại — để link sang trang ngữ pháp cùng bài. */
  lessonNumber?: number;
  lessonGrammars?: GrammarMatchInput[];
  grammarLessonNumberById?: Record<number, number>;
  onSpeakJa: (e: MouseEvent, text: string) => void;
  onSpeakVi: (e: MouseEvent, text: string) => void;
  onSpeakBoth: (e: MouseEvent, speak: string, vi: string) => void;
}) {
  const [openStrokeIndex, setOpenStrokeIndex] = useState<number | null>(null);
  const [copiedExample, setCopiedExample] = useState(false);
  const { data: analysisMeta = [], isError: analysisMetaError } = useVocabAnalysisMeta();
  const grammarSearchQuery = example.ja.includes('へ') ? 'へ' : '';
  const { data: searchedGrammars = [] } = useGrammarSearch(grammarSearchQuery);
  const copyExample = async () => {
    try {
      await navigator.clipboard.writeText(example.ja);
      setCopiedExample(true);
      window.setTimeout(() => setCopiedExample(false), 1500);
    } catch {
      setCopiedExample(false);
    }
  };

  const segments = useMemo(
    () => exampleFuriganaSegments(example.ja, example.kana),
    [example.ja, example.kana],
  );
  const analysis = useMemo(
    () =>
      buildExampleAnalysis(example.ja, example.kana, example.vi, {
        kanji: focusKanji,
        meaning: focusMeaning,
        reading: focusKana,
        romaji: focusRomaji,
      }, analysisMeta),
    [example.ja, example.kana, example.vi, focusKanji, focusMeaning, analysisMeta],
  );
  const spokenExample = useMemo(() => {
    const reading = analysis.parts
      .map((part, index) => {
        if (part.kind === 'particle') {
          const particle = part.surface.replace(/[。！？、．，\s]+/g, '');
          if (particle === 'は') {
            const next = analysis.parts[index + 1];
            const nextReading = next?.reading || next?.surface;
            return `わ${nextReading?.startsWith('は') ? '、' : ''}`;
          }
          if (particle === 'へ') {
            const next = analysis.parts[index + 1];
            const nextReading = next?.reading || next?.surface;
            return `え${nextReading?.startsWith('い') ? '、' : ''}`;
          }
          if (particle === 'を') return 'お';
        }
        return part.reading || part.surface;
      })
      .join('');
    return reading || example.speak || example.ja;
  }, [analysis.parts, example.ja, example.speak]);
  const grammarLessonLinks = useMemo(
    () =>
      searchedGrammars.flatMap((grammar) => {
        const targetLesson = grammarLessonNumberById?.[grammar.lessonId];
        if (targetLesson == null) return [];
        return [
          {
            id: grammar.id,
            pattern: grammar.pattern,
            meaning: grammar.meaning,
            lessonNumber: targetLesson,
          },
        ];
      }),
    [searchedGrammars, grammarLessonNumberById],
  );
  const grammarHits = useMemo(
    () =>
      matchGrammarsInExample(
        example.ja,
        [...lessonGrammars, ...grammarLessonLinks],
        analysisMeta,
      ),
    [example.ja, lessonGrammars, grammarLessonLinks, analysisMeta],
  );
  const grammarHrefForHit = (hit?: GrammarExampleMatch) => {
    const targetLesson = hit?.lessonNumber ?? lessonNumber;
    return targetLesson == null ? '/grammar' : grammarLessonHref(targetLesson, hit?.id);
  };
  const openStrokePart: ExampleAnalysisPart | null =
    openStrokeIndex == null ? null : analysis.cards[openStrokeIndex] ?? null;
  const openStrokeSize = openStrokePart
    ? Math.max(48, Math.min(128, Math.floor(200 / Math.max([...getStrokeText(openStrokePart.surface)].length, 1))))
    : 96;

  const picture = (
    <VocabPicture
      word={focusRomaji || undefined}
      meaning={focusMeaning || undefined}
      kana={focusKana || undefined}
      kanji={focusKanji || undefined}
      imageUrl={imageUrl}
      size="sm"
      className="vocab-example__picture"
      alt={focusKana || example.ja}
    />
  );

  return (
    <li className="vocab-example">
      <div className="vocab-example__head">
        <div className="vocab-example__copy">
          <button
            type="button"
            className="vocab-example__ja japanese-text"
            title="Bấm để nghe tiếng Nhật"
            aria-label={`Nghe tiếng Nhật: ${example.ja}`}
            onClick={(e) => onSpeakJa(e, spokenExample)}
          >
            {renderFurigana(example.ja, segments, keys)}
          </button>
          {example.kana && example.kana !== example.ja && !segments ? (
            <span className="vocab-example__kana japanese-text" title="Cách đọc hiragana">
              {example.kana}
            </span>
          ) : null}
          <div className="vocab-example__translation">
            {example.vi ? (
              <button
                type="button"
                className="vocab-example__vi"
                title="Bấm để nghe tiếng Việt"
                aria-label={`Nghe tiếng Việt: ${example.vi}`}
                onClick={(e) => onSpeakVi(e, example.vi)}
              >
                {example.vi}
              </button>
            ) : null}
            <ExampleEnglish text={example.en} className="vocab-example__en" />
          </div>
        </div>
        <div className="vocab-example__head-side">
          {picture}
          <div className="vocab-example__tools">
            <PronunciationAssessmentControl
              key={`example-pronunciation-${example.ja}`}
              target={example.ja}
              ariaLabel={`Ghi âm và chấm câu: ${example.ja}`}
              buttonClassName="vocab-round-btn vocab-round-btn--sm"
              audioDeviceId={audioDeviceId}
              onRecordingStarted={onRecordingStarted}
            />
            <button
              type="button"
              className="vocab-round-btn vocab-round-btn--sm"
              title="Nghe ví dụ (Nhật rồi Việt)"
              aria-label="Nghe ví dụ (Nhật rồi Việt)"
              onClick={(e) => onSpeakBoth(e, spokenExample, example.vi)}
            >
              <SpeakerIcon className="vocab-speaker-icon" size={16} />
            </button>
            <button
              type="button"
              className={`vocab-example__copy-btn${copiedExample ? ' is-copied' : ''}`}
              title={copiedExample ? 'Đã sao chép' : 'Sao chép câu ví dụ'}
              aria-label={copiedExample ? 'Đã sao chép câu ví dụ' : 'Sao chép câu ví dụ'}
              onClick={() => void copyExample()}
            >
              {copiedExample ? '✓' : '⧉'}
            </button>
          </div>
        </div>
      </div>

      {analysis.cards.length ? (
        <ul className="vocab-example__words">
          {analysis.cards.map((part, i) => {
            const strokeText = getStrokeText(part.surface);
            const strokeCount = [...strokeText].length;
            const assessmentTarget = part.surface.replace(/[。！？、．，\s]+/g, '');
            const isStrokeOpen = openStrokeIndex === i;
            const isHeParticle = part.kind === 'particle' && part.surface === 'へ';
            const speakText = isHeParticle ? 'え' : part.reading || part.surface;
            const grammarHit =
              part.kind === 'particle'
                ? grammarHits.find((hit) => hit.skeleton.includes(part.surface))
                : undefined;
            const gloss = splitGloss(part.gloss, part.pos);

            return (
              <li
                key={`${part.surface}-${i}`}
                className={`vocab-example__word${isStrokeOpen ? ' is-open' : ''}`}
              >
                <button
                  type="button"
                  className="vocab-example__word-ja japanese-text"
                  title={`Bấm để nghe ${speakText}`}
                  aria-label={`Nghe cách đọc ${part.surface}: ${speakText}`}
                  onClick={(e) => onSpeakJa(e, speakText)}
                >
                  {part.surface}
                </button>
                <span className="vocab-example__word-reading">
                  {part.reading ? (
                    <span className="japanese-text">{part.reading}</span>
                  ) : null}
                  {isHeParticle ? (
                    <span className="vocab-example__word-note"> (he; khi là trợ từ đọc là e)</span>
                  ) : part.romaji ? (
                    <span className="vocab-example__word-romaji" lang="en">
                      {' '}
                      ({part.romaji})
                    </span>
                  ) : null}
                </span>
                <span className="vocab-example__word-gloss">
                  {gloss.pos ? (
                    <span className="vocab-example__word-pos">{gloss.pos}</span>
                  ) : null}
                  {gloss.text ? (
                    <span className="vocab-example__word-meaning">{gloss.text}</span>
                  ) : null}
                </span>
                <div className="vocab-example__word-actions">
                  <PronunciationAssessmentControl
                    key={`word-pronunciation-${example.ja}-${i}`}
                    target={assessmentTarget}
                    ariaLabel={`Ghi âm và chấm phát âm ${assessmentTarget}`}
                    buttonClassName="vocab-example__word-action"
                    audioDeviceId={audioDeviceId}
                    onRecordingStarted={onRecordingStarted}
                  />
                  <button
                    type="button"
                    className="vocab-example__word-action"
                    title={isHeParticle ? 'Nghe e (cách đọc trợ từ へ)' : `Nghe ${speakText}`}
                    aria-label={
                      isHeParticle
                        ? 'Nghe phát âm trợ từ へ: e'
                        : `Nghe phát âm: ${speakText}`
                    }
                    onClick={(e) => onSpeakJa(e, speakText)}
                  >
                    <SpeakerIcon size={14} />
                  </button>
                  {grammarHit ? (
                    <Link
                      href={grammarHrefForHit(grammarHit)}
                      className="vocab-example__word-action"
                      title={`Mở ngữ pháp: ${grammarHit.pattern}`}
                      aria-label={`Mở ngữ pháp: ${grammarHit.pattern}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      文
                    </Link>
                  ) : null}
                  {strokeCount > 0 ? (
                    <button
                      type="button"
                      className="vocab-example__word-action"
                      title={isStrokeOpen ? 'Ẩn cách viết' : `Xem cách viết ${part.surface}`}
                      aria-label={
                        isStrokeOpen ? 'Ẩn cách viết' : `Xem cách viết ${part.surface}`
                      }
                      aria-expanded={isStrokeOpen}
                      onClick={() => setOpenStrokeIndex(isStrokeOpen ? null : i)}
                    >
                      筆
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {openStrokePart ? (
        <div className="vocab-example__stroke">
          <p className="vocab-example__stroke-label">
            Cách viết · <span className="japanese-text">{openStrokePart.surface}</span>
          </p>
          <StrokeOrder
            key={`${openStrokePart.surface}-${openStrokePart.reading ?? ''}`}
            text={getStrokeText(openStrokePart.surface)}
            width={openStrokeSize}
            height={openStrokeSize}
            compact
          />
        </div>
      ) : null}

      {analysisMetaError ? (
        <p className="vocab-example__meta-error" role="alert">
          Không tải được dữ liệu phân tích từ máy chủ.
        </p>
      ) : null}

      {lessonNumber != null ? (
        <div className="vocab-example__grammar">
          <span className="vocab-example__grammar-label">Ngữ pháp</span>
          {grammarHits.length ? (
            grammarHits.map((hit) => (
              <Link
                key={hit.id}
                href={grammarHrefForHit(hit)}
                className="vocab-example__grammar-chip"
                aria-label={`${hit.pattern} ${hit.meaning}`}
                title={hit.meaning}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="vocab-example__grammar-pattern japanese-text">{hit.pattern}</span>
                <span className="vocab-example__grammar-meaning">{hit.meaning}</span>
              </Link>
            ))
          ) : (
            <span className="vocab-example__grammar-empty">chưa khớp mẫu cụ thể</span>
          )}
          <span className="vocab-example__grammar-more">
            <Link
              href={grammarHrefForHit(grammarHits[0])}
              target="_blank"
              rel="noopener noreferrer"
            >
              Bài {grammarHits[0]?.lessonNumber ?? lessonNumber} →
            </Link>
            <Link href={`/particles?lesson=${lessonNumber}`} target="_blank" rel="noopener noreferrer">
              Trợ từ →
            </Link>
          </span>
        </div>
      ) : null}
    </li>
  );
}
