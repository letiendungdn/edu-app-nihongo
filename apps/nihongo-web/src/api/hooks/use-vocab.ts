import { useQuery } from '@tanstack/react-query';
import { fetchVocabularies, fetchVocabulariesForLessons } from '../index';
import { queryKeys } from '../query-keys';
import { STALE_5M } from './constants';
import { apiRequest } from '../../lib/api-client';
import type { Lesson, VocabAnalysisToken } from '../../types/api';
import { groupLessonsForVocabGroup, parseVocabGroupKey } from '../../utils/vocabGroups';

export function useVocab(lessonNumber: number, enabled = true) {
  return useQuery({
    queryKey: queryKeys.vocab.byLesson(lessonNumber),
    queryFn: () => fetchVocabularies(lessonNumber),
    enabled: enabled && lessonNumber > 0,
    staleTime: STALE_5M,
  });
}

/** Tải và gộp từ vựng của mọi bài trong một nhóm tổng hợp (vd. Sou Matome N5). */
export function useVocabGroup(
  groupKey: string | null | undefined,
  lessons: Lesson[],
  enabled = true,
) {
  const key = parseVocabGroupKey(groupKey);
  const lessonNumbers = groupLessonsForVocabGroup(key, lessons).map(
    (lesson) => lesson.lessonNumber,
  );
  return useQuery({
    queryKey: queryKeys.vocab.group(key ?? 'invalid', lessonNumbers),
    queryFn: () => fetchVocabulariesForLessons(lessonNumbers),
    enabled: enabled && Boolean(key && lessonNumbers.length > 0),
    staleTime: STALE_5M,
  });
}

export function useVocabAnalysisMeta() {
  return useQuery({
    queryKey: queryKeys.vocab.analysisMeta,
    queryFn: () =>
      apiRequest<VocabAnalysisToken[]>('/vocabularies/analysis-meta'),
    staleTime: STALE_5M,
  });
}
