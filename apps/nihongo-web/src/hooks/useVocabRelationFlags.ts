import { useMemo } from 'react';
import { useHomophonesQuery } from './queries';
import { buildVocabRelationFlags } from '../utils/vocabRelations';

/**
 * Cờ đánh dấu từ có đồng âm / đồng nghĩa trên toàn bộ từ vựng (không phụ thuộc bài học).
 * Dùng chung query cache với trang từ đồng âm.
 */
export function useVocabRelationFlags(enabled = true) {
  const { data: homophoneGroups = [] } = useHomophonesQuery(enabled);
  return useMemo(() => buildVocabRelationFlags(homophoneGroups), [homophoneGroups]);
}
