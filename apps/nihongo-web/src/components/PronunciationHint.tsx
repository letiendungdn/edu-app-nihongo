'use client';

import { pronunciationHint, pronunciationReasons } from '../utils/kanaToRomaji';
import { playAudio } from '../utils/speech';
import './PronunciationHint.css';

/** Tốc độ đọc chậm để nghe rõ khoảng ngắt của っ và ん biến âm. */
const SLOW_PLAYBACK_RATE = 0.55;

interface PronunciationHintProps {
  kana?: string | null;
  /** Dạng gọn (≈ sam-byaku) cho thẻ nhỏ. */
  compact?: boolean;
  /** Hiện nút 🐢 nghe chậm ngay trong pill (mặc định bật). */
  showPlay?: boolean;
  /** Hiện giải thích lý do biến âm bên dưới pill. */
  showReason?: boolean;
  className?: string;
}

/**
 * Gợi ý đọc gần đúng cho từ có biến âm, đặc biệt ん trước b/p/m đọc thành [m]
 * và っ làm ngắt nhịp: さんびゃく → sam-byaku.
 * Có nút nghe chậm để thấy rõ khoảng nín hơi trước phụ âm sau của っ.
 */
export default function PronunciationHint({
  kana,
  compact = false,
  showPlay = true,
  showReason = false,
  className = '',
}: PronunciationHintProps) {
  const hint = pronunciationHint(kana);
  if (!hint) return null;

  const reading = (kana ?? '').trim().split('→').pop()?.trim() ?? '';
  const reasons = showReason ? pronunciationReasons(kana) : [];

  const classes = [
    'pronunciation-hint',
    compact ? 'pronunciation-hint--compact' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const pill = (
    <span
      className={classes}
      title="Cách đọc gần đúng: ん trước b/p/m nghe như m; っ ngắt nhịp trước phụ âm sau. Bấm 🐢 để nghe chậm."
    >
      <span className="pronunciation-hint__label" aria-hidden="true">
        {compact ? '≈' : 'Đọc nghe như'}
      </span>
      <span className="pronunciation-hint__value">{hint}</span>
      {showPlay && reading ? (
        <button
          type="button"
          className="pronunciation-hint__play"
          onClick={(e) => {
            e.stopPropagation();
            playAudio(reading, 'ja-JP', { rate: SLOW_PLAYBACK_RATE });
          }}
          onKeyDown={(e) => e.stopPropagation()}
          title="Nghe chậm để rõ khoảng ngắt"
          aria-label={`Nghe chậm ${reading}`}
        >
          <span aria-hidden="true">🐢</span>
        </button>
      ) : null}
    </span>
  );

  if (!reasons.length) return pill;

  return (
    <span className="pronunciation-hint-stack">
      {pill}
      <span className="pronunciation-hint__reasons" role="note">
        {reasons.map((reason, index) => (
          <span
            key={`${reason.kind}-${index}`}
            className="pronunciation-hint__reason"
          >
            {reason.text}
          </span>
        ))}
      </span>
    </span>
  );
}
