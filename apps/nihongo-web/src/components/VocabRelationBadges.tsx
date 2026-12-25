import type { Vocabulary } from '../types/api';
import { hasVocabHomophone, hasVocabSynonym, type VocabRelationFlags } from '../utils/vocabRelations';
import './VocabRelationBadges.css';

type Props = {
  vocab: Pick<Vocabulary, 'kanji' | 'kana'>;
  flags: VocabRelationFlags;
  className?: string;
};

/** Huy hiệu 同 (đồng âm) / 類 (đồng nghĩa) cho từ vựng ở mọi danh sách. */
export default function VocabRelationBadges({ vocab, flags, className }: Props) {
  const homophone = hasVocabHomophone(vocab, flags.homophoneKeys);
  const synonym = hasVocabSynonym(vocab, flags.synonymWords);
  if (!homophone && !synonym) return null;

  return (
    <span className={`vocab-rel-badges${className ? ` ${className}` : ''}`}>
      {homophone ? (
        <span
          className="vocab-rel-badge vocab-rel-badge--homophone"
          title="Có từ đồng âm"
          aria-label="Có từ đồng âm"
        >
          同
        </span>
      ) : null}
      {synonym ? (
        <span
          className="vocab-rel-badge vocab-rel-badge--synonym"
          title="Có từ đồng nghĩa"
          aria-label="Có từ đồng nghĩa"
        >
          類
        </span>
      ) : null}
    </span>
  );
}
