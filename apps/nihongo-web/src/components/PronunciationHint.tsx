'use client';

import { pronunciationHint } from '../utils/kanaToRomaji';
import './PronunciationHint.css';

interface PronunciationHintProps {
  kana?: string | null;
  /** Dạng gọn (≈ sam-byaku) cho thẻ nhỏ. */
  compact?: boolean;
  className?: string;
}

/**
 * Gợi ý đọc gần đúng cho từ có biến âm, đặc biệt ん trước b/p/m đọc thành [m]
 * và っ làm ngắt nhịp: さんびゃく → sam-byaku.
 */
export default function PronunciationHint({
  kana,
  compact = false,
  className = '',
}: PronunciationHintProps) {
  const hint = pronunciationHint(kana);
  if (!hint) return null;

  const classes = [
    'pronunciation-hint',
    compact ? 'pronunciation-hint--compact' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span
      className={classes}
      title="Cách đọc gần đúng: ん trước b/p/m nghe như m; っ ngắt nhịp trước phụ âm sau."
      aria-label={`Cách đọc gần đúng: ${hint}`}
    >
      <span className="pronunciation-hint__label" aria-hidden="true">
        {compact ? '≈' : 'Đọc nghe như'}
      </span>
      <span className="pronunciation-hint__value">{hint}</span>
    </span>
  );
}
