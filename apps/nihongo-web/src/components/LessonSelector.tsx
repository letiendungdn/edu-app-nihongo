'use client';

import { useMemo } from 'react';
import { useLessons } from '../hooks/queries';
import { groupLessons } from '../utils/lessonGroups';

export type LessonCountKind = 'vocab' | 'grammar' | 'none';
interface LessonSelectorProps {
  value: number;
  onChange: (lessonNumber: number) => void;
  id?: string;
  showLabel?: boolean;
  filterWithContent?: boolean;
  /** Loại số lượng hiển thị cạnh tên bài trong dropdown */
  countKind?: LessonCountKind;
  /** @deprecated Dùng countKind="vocab" | "none" */
  showVocabCount?: boolean;
  /** Hiển thị lựa chọn tổng hợp (giá trị rỗng) ở đầu danh sách. */
  emptyLabel?: string;
}

function countSuffixForLesson(
  lesson: { _count?: { vocabularies?: number; grammars?: number } },
  countKind: LessonCountKind,
): string {
  if (countKind === 'none') return '';

  const count =
    countKind === 'grammar'
      ? lesson._count?.grammars
      : lesson._count?.vocabularies;

  if (count == null) return '';

  return countKind === 'grammar' ? ` (${count} mục)` : ` (${count} từ)`;
}

export default function LessonSelector({
  value,
  onChange,
  id = 'lesson-select',
  showLabel = true,
  filterWithContent = true,
  countKind,
  showVocabCount = true,
  emptyLabel,
}: LessonSelectorProps) {
  const resolvedCountKind: LessonCountKind =
    countKind ?? (showVocabCount ? 'vocab' : 'none');
  const contentFilter: 'grammar' | 'vocab' | undefined =
    resolvedCountKind === 'grammar'
      ? 'grammar'
      : resolvedCountKind === 'vocab' && filterWithContent !== false
        ? 'vocab'
        : undefined;
  const { data, isLoading, isError } = useLessons(
    contentFilter ? { has: contentFilter } : undefined,
  );

  const lessons = useMemo(() => {
    if (!data) return [];
    if (contentFilter) return data;
    if (!filterWithContent) return data;

    return data.filter(
      (l) =>
        (l._count?.vocabularies ?? 0) > 0 ||
        (l._count?.grammars ?? 0) > 0 ||
        (l._count?.exercises ?? 0) > 0,
    );
  }, [data, filterWithContent, contentFilter]);

  const groups = useMemo(() => groupLessons(lessons), [lessons]);

  if (isLoading) {
    return (
      <div className="lesson-selector">
        {showLabel && <label htmlFor={id}>Chọn bài học: </label>}
        <span className="select-loading">Đang tải...</span>
      </div>
    );
  }

  if (isError || lessons.length === 0) {
    return (
      <div className="lesson-selector">
        {showLabel && <label htmlFor={id}>Chọn bài học: </label>}
        <span className="select-loading">Chưa có dữ liệu</span>
      </div>
    );
  }

  return (
    <div className="lesson-selector">
      {showLabel && <label htmlFor={id}>Chọn bài học: </label>}
      <select
        id={id}
        value={emptyLabel ? '' : value}
        onChange={(e) => {
          if (e.target.value === '') return;
          onChange(Number(e.target.value));
        }}
        className="select-input"
      >
        {emptyLabel ? <option value="">{emptyLabel}</option> : null}
        {groups.length > 1
          ? groups.map((group) => (
              <optgroup key={group.key} label={group.label}>
                {group.items.map((lesson) => (
                  <option key={lesson.lessonNumber} value={lesson.lessonNumber}>
                    {lesson.title ?? `Bài ${lesson.lessonNumber}`}
                    {countSuffixForLesson(lesson, resolvedCountKind)}
                  </option>
                ))}
              </optgroup>
            ))
          : (groups[0]?.items ?? lessons).map((lesson) => (
              <option key={lesson.lessonNumber} value={lesson.lessonNumber}>
                {lesson.title ?? `Bài ${lesson.lessonNumber}`}
                {countSuffixForLesson(lesson, resolvedCountKind)}
              </option>
            ))}
      </select>
    </div>
  );
}
