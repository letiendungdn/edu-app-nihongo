import { useEffect } from 'react';
import { keepPreviousData, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../api/query-keys';
import { STALE_5M } from '../api/hooks/constants';
import {
  fetchAdminInsights,
  fetchAdminPayments,
  fetchAdminSupportThread,
  fetchAdminSupportThreads,
  fetchAdminStats,
  fetchAdminUsers,
  fetchCommunityRoom,
  fetchCommunityRooms,
  fetchOnlineCommunityUsers,
  fetchSupportThread,
  fetchAuthMe,
  fetchExercises,
  fetchJlptDaNangSchedule,
  fetchDailyListeningConfig,
  fetchBookAudioFiles,
  fetchJapaneseCounters,
  fetchJapaneseCountryNames,
  fetchJapaneseVocabSuffixes,
  fetchHomePage,
  fetchJapaneseConversation,
  fetchJapaneseRoleplay,
  fetchJapanesePronunciationRules,
  fetchEnglishKatakana,
  fetchJlptRoadmap,
  fetchJlptDaNangScheduleStatic,
  fetchKanaCharts,
  fetchKanjiEntries,
  fetchKanjiEntriesRange,
  fetchKanjiLessons,
  fetchKanjiSearch,
  searchVocabularies,
  fetchFeatureFlags,
  fetchKanjiByJlpt,
  fetchGrammarCountByJlpt,
  fetchKatakanaVocabularies,
  fetchUniqueVocabularies,
  fetchVocabulariesRange,
  fetchVocabulariesPage,
  fetchAllVocabularies,
  fetchAllVocabulariesForMora,
  fetchIrregularReadingRows,
  fetchListeningPlaylist,
} from '../api';
import type { AdminPaymentsFilters } from '../api';
import { getStoredToken } from '../lib/api-client';
import { usePresence } from './usePresence';

export {
  useLessons,
  useVocab,
  useVocabGroup,
  useGrammar,
  useExamTemplates,
  useVocabReview,
  useVocabReviewBatch,
} from '../api/hooks';

export { queryKeys } from '../api/query-keys';



export function useExercisesQuery(lessonNumber: number) {
  return useQuery({
    queryKey: queryKeys.exercises(lessonNumber),
    queryFn: () => fetchExercises(lessonNumber),
    enabled: lessonNumber > 0,
    staleTime: STALE_5M,
  });
}

export function useKanjiLessonsQuery() {
  return useQuery({
    queryKey: queryKeys.kanjiLessons,
    queryFn: fetchKanjiLessons,
    staleTime: STALE_5M,
  });
}

export function useKanjiEntriesQuery(lessonNumber: number, enabled = true) {
  return useQuery({
    queryKey: queryKeys.kanjiEntries(lessonNumber),
    queryFn: () => fetchKanjiEntries(lessonNumber),
    enabled: enabled && lessonNumber > 0,
    staleTime: STALE_5M,
  });
}

export function useKanjiRangeQuery(
  lessonFrom: number,
  lessonTo: number,
  enabled = true,
) {
  const from = Math.min(lessonFrom, lessonTo);
  const to = Math.max(lessonFrom, lessonTo);

  return useQuery({
    queryKey: queryKeys.kanjiRange(from, to),
    queryFn: () => fetchKanjiEntriesRange(from, to),
    enabled: enabled && from > 0 && to >= from,
    staleTime: STALE_5M,
  });
}

export function useKanjiSearchQuery(query: string) {
  return useQuery({
    queryKey: queryKeys.kanjiSearch(query),
    queryFn: () => fetchKanjiSearch(query),
    enabled: query.trim().length > 0,
    staleTime: STALE_5M,
  });
}

/**
 * Feature flag bật/tắt từ admin (bảng FeatureFlag) — không cần deploy.
 * Lỗi mạng / đang tải → coi như TẮT (tính năng mới không lộ ra khi chưa chắc chắn).
 */
export function useFeatureFlag(key: string): boolean {
  const token = getStoredToken();
  const { data } = useQuery({
    queryKey: queryKeys.featureFlags(!!token),
    queryFn: () => fetchFeatureFlags(token),
    staleTime: 60_000,
    retry: false,
  });
  return data?.includes(key) ?? false;
}

export function useKatakanaVocabQuery() {
  return useQuery({
    queryKey: queryKeys.vocab.katakana,
    queryFn: fetchKatakanaVocabularies,
    staleTime: STALE_5M,
  });
}

export function useUniqueVocabQuery() {
  return useQuery({
    queryKey: queryKeys.vocab.unique,
    queryFn: fetchUniqueVocabularies,
    staleTime: STALE_5M,
  });
}

export function useVocabSearchQuery(query: string) {
  return useQuery({
    queryKey: queryKeys.vocabSearch(query),
    queryFn: () => searchVocabularies(query),
    enabled: query.trim().length > 0,
    staleTime: STALE_5M,
    // Gõ tiếp thì giữ kết quả cũ trong lúc chờ kết quả mới, không nháy "Đang tìm..."
    placeholderData: keepPreviousData,
  });
}

export function useKanjiByJlptQuery(jlptLevel: string) {
  return useQuery({
    queryKey: queryKeys.kanjiByJlpt(jlptLevel),
    queryFn: () => fetchKanjiByJlpt(jlptLevel),
    enabled: Boolean(jlptLevel),
    staleTime: STALE_5M,
  });
}

export function useGrammarCountByJlptQuery(jlptLevel: string) {
  return useQuery({
    queryKey: queryKeys.grammarCountByJlpt(jlptLevel),
    queryFn: () => fetchGrammarCountByJlpt(jlptLevel),
    enabled: Boolean(jlptLevel),
    staleTime: STALE_5M,
  });
}

const JLPT_KANJI_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const;

export function useKanjiAllJlptQuery(enabled = true) {
  const results = useQueries({
    queries: JLPT_KANJI_LEVELS.map((level) => ({
      queryKey: queryKeys.kanjiByJlpt(level),
      queryFn: () => fetchKanjiByJlpt(level),
      enabled,
      staleTime: STALE_5M,
    })),
  });

  const isLoading = results.some((r) => r.isLoading);
  const data = JLPT_KANJI_LEVELS.flatMap((level, index) => results[index]?.data ?? []);

  return { data, isLoading };
}

export function useVocabRangeQuery(
  lessonFrom: number,
  lessonTo: number,
  enabled = true,
) {
  const from = Math.min(lessonFrom, lessonTo);
  const to = Math.max(lessonFrom, lessonTo);

  return useQuery({
    queryKey: queryKeys.vocabRange(from, to),
    queryFn: () => fetchVocabulariesRange(from, to),
    enabled: enabled && from > 0 && to >= from,
    staleTime: STALE_5M,
  });
}

/** Một trang từ vựng cho công cụ mora; chỉ tải dữ liệu đang xem để tránh chạm rate limit. */
export function useMoraVocabularyQuery(
  level: 'all' | 'N5' | 'N4' | 'N3' | 'N2' | 'N1',
  page: number,
  query: string,
) {
  return useQuery({
    queryKey: queryKeys.vocab.moraPage(level, page, query),
    queryFn: () => fetchVocabulariesPage({
      page,
      limit: 100,
      ...(level === 'all' ? {} : { jlptLevel: level }),
      ...(query ? { query } : {}),
    }),
    staleTime: STALE_5M,
  });
}

/** Ghép cặp bẫy mora từ toàn bộ từ vựng trong CSDL (cache dài vì dữ liệu ít đổi). */
export function useMoraTrapPairsQuery() {
  return useQuery({
    queryKey: queryKeys.vocab.moraTraps,
    queryFn: async () => {
      const { buildMoraTrapPairsFromVocab } = await import('../utils/moraTraps');
      const vocab = await fetchAllVocabulariesForMora();
      return buildMoraTrapPairsFromVocab(vocab);
    },
    staleTime: 30 * 60 * 1000,
  });
}

/** Ghép nhóm từ đồng âm từ toàn bộ từ vựng JLPT N1–N5 trong CSDL (cache dài). */
export function useHomophonesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.vocab.homophones,
    enabled,
    queryFn: async () => {
      const { buildHomophoneGroups } = await import('../utils/homophones');
      const vocab = await fetchAllVocabularies();
      return buildHomophoneGroups(vocab);
    },
    staleTime: 30 * 60 * 1000,
  });
}

/** Lọc các từ có cách đọc đặc biệt (熟字訓 / 当て字) từ toàn bộ từ vựng trong CSDL. */
export function useIrregularReadingsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.vocab.irregularReadings,
    enabled,
    queryFn: async () => {
      const { IRREGULAR_READING_DEFINITIONS, buildIrregularReadingEntries } =
        await import('../utils/irregularReadings');
      const rows = await fetchIrregularReadingRows(IRREGULAR_READING_DEFINITIONS);
      return buildIrregularReadingEntries(rows);
    },
    staleTime: 30 * 60 * 1000,
  });
}

export function useListeningPlaylistQuery(
  lessonFrom: number,
  lessonTo: number,
  jlptLevel?: 'N5' | 'N4' | 'N3' | 'N2' | 'N1',
) {
  return useQuery({
    queryKey: queryKeys.listeningPlaylist(lessonFrom, lessonTo, jlptLevel),
    queryFn: () => fetchListeningPlaylist(lessonFrom, lessonTo, 120, jlptLevel),
    staleTime: STALE_5M,
  });
}

export function useJlptDaNangScheduleQuery() {
  return useQuery({
    queryKey: queryKeys.jlptDaNangSchedule,
    queryFn: fetchJlptDaNangSchedule,
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useKanaChartsQuery() {
  return useQuery({
    queryKey: queryKeys.kanaCharts,
    queryFn: fetchKanaCharts,
    staleTime: STALE_5M,
  });
}

export function useJapaneseCountersQuery() {
  return useQuery({
    queryKey: queryKeys.japaneseCounters,
    queryFn: fetchJapaneseCounters,
    staleTime: STALE_5M,
  });
}

export function useJapaneseCountryNamesQuery() {
  return useQuery({
    queryKey: queryKeys.japaneseCountryNames,
    queryFn: fetchJapaneseCountryNames,
    staleTime: STALE_5M,
  });
}

export function useJapaneseVocabSuffixesQuery() {
  return useQuery({
    queryKey: queryKeys.japaneseVocabSuffixes,
    queryFn: fetchJapaneseVocabSuffixes,
    staleTime: STALE_5M,
  });
}

export function useHomePageQuery() {
  return useQuery({
    queryKey: queryKeys.homePage,
    queryFn: fetchHomePage,
    staleTime: STALE_5M,
  });
}

export function useJapaneseConversationQuery() {
  return useQuery({
    queryKey: queryKeys.japaneseConversation,
    queryFn: fetchJapaneseConversation,
    staleTime: STALE_5M,
  });
}

export function useJapaneseRoleplayQuery() {
  return useQuery({
    queryKey: queryKeys.japaneseRoleplay,
    queryFn: fetchJapaneseRoleplay,
    staleTime: STALE_5M,
  });
}

export function useJapanesePronunciationRulesQuery() {
  return useQuery({
    queryKey: queryKeys.japanesePronunciationRules,
    queryFn: fetchJapanesePronunciationRules,
    staleTime: STALE_5M,
  });
}

export function useEnglishKatakanaQuery() {
  return useQuery({
    queryKey: queryKeys.englishKatakana,
    queryFn: fetchEnglishKatakana,
    staleTime: STALE_5M,
  });
}

export function useDailyListeningConfigQuery() {
  return useQuery({
    queryKey: queryKeys.dailyListeningConfig,
    queryFn: fetchDailyListeningConfig,
    staleTime: STALE_5M,
  });
}

export function useBookAudioFilesQuery() {
  return useQuery({
    queryKey: queryKeys.bookAudioFiles,
    queryFn: fetchBookAudioFiles,
    staleTime: STALE_5M,
  });
}

export function useJlptRoadmapQuery() {
  return useQuery({
    queryKey: queryKeys.jlptRoadmap,
    queryFn: fetchJlptRoadmap,
    staleTime: STALE_5M,
  });
}

export function useJlptDaNangStaticQuery() {
  return useQuery({
    queryKey: queryKeys.jlptDaNangStatic,
    queryFn: fetchJlptDaNangScheduleStatic,
    staleTime: STALE_5M,
  });
}

export function useAuthMeQuery(enabled = true) {
  const token = getStoredToken();
  return useQuery({
    queryKey: queryKeys.authMe,
    queryFn: () => fetchAuthMe(token!),
    enabled: enabled && !!token,
    retry: false,
    staleTime: 60_000,
  });
}

export function useAdminStatsQuery(enabled = true) {
  const token = getStoredToken();
  return useQuery({
    queryKey: queryKeys.adminStats,
    queryFn: () => fetchAdminStats(token!),
    enabled: enabled && !!token,
    staleTime: 30_000,
  });
}

export function useAdminUsersQuery(enabled = true) {
  const token = getStoredToken();
  return useQuery({
    queryKey: queryKeys.adminUsers,
    queryFn: () => fetchAdminUsers(token!),
    enabled: enabled && !!token,
    staleTime: 60_000,
  });
}

export function useAdminInsightsQuery(day?: string, enabled = true) {
  const token = getStoredToken();
  return useQuery({
    queryKey: queryKeys.adminInsights(day),
    queryFn: () => fetchAdminInsights(token!, day),
    enabled: enabled && !!token,
    staleTime: 60_000, // pipeline chạy mỗi đêm, không cần làm mới liên tục
  });
}

export function useAdminPaymentsQuery(filters: AdminPaymentsFilters, enabled = true) {
  const token = getStoredToken();
  return useQuery({
    queryKey: queryKeys.adminPayments(filters),
    queryFn: () => fetchAdminPayments(token!, filters),
    enabled: enabled && !!token,
    staleTime: 15_000,
  });
}

export function useSupportThreadQuery(enabled = true) {
  const token = getStoredToken();
  return useQuery({
    queryKey: queryKeys.supportThread,
    queryFn: () => fetchSupportThread(token!),
    enabled: enabled && !!token,
    staleTime: 10_000,
    refetchInterval: 30_000, // SSE handles realtime; this is just a reconnect fallback
  });
}

export function useAdminSupportThreadsQuery(enabled = true) {
  const token = getStoredToken();
  return useQuery({
    queryKey: queryKeys.adminSupportThreads,
    queryFn: () => fetchAdminSupportThreads(token!),
    enabled: enabled && !!token,
    staleTime: 10_000,
    refetchInterval: 15_000,
  });
}

export function useAdminSupportThreadQuery(threadId: number | null, enabled = true) {
  const token = getStoredToken();
  return useQuery({
    queryKey: queryKeys.adminSupportThread(threadId ?? 0),
    queryFn: () => fetchAdminSupportThread(token!, threadId!),
    enabled: enabled && !!token && threadId != null,
    staleTime: 5_000,
    refetchInterval: 30_000, // SSE handles realtime
  });
}

export function useCommunityRoomsQuery(enabled = true) {
  const token = getStoredToken();
  return useQuery({
    queryKey: queryKeys.communityRooms,
    queryFn: () => fetchCommunityRooms(token!),
    enabled: enabled && !!token,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

export function useCommunityRoomQuery(roomId: number | null, enabled = true) {
  const token = getStoredToken();
  return useQuery({
    queryKey: queryKeys.communityRoom(roomId ?? 0),
    queryFn: () => fetchCommunityRoom(token!, roomId!),
    enabled: enabled && !!token && roomId != null,
    staleTime: 5_000,
    refetchInterval: 30_000, // SSE handles realtime
  });
}

export function useCommunityOnlineQuery(enabled = true) {
  const token = getStoredToken();
  const queryClient = useQueryClient();
  const onlineIds = usePresence(token, enabled);

  const query = useQuery({
    queryKey: queryKeys.communityOnline,
    queryFn: () => fetchOnlineCommunityUsers(token!),
    enabled: enabled && !!token,
    staleTime: 5_000,
    refetchInterval: 12_000,
  });

  useEffect(() => {
    if (!enabled || !token) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.communityOnline });
  }, [onlineIds, enabled, token, queryClient]);

  return query;
}
