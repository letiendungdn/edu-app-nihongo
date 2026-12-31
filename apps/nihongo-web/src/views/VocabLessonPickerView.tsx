'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useLessons } from '../hooks/queries';
import type { LessonContentFilter } from '../api';
import type { Lesson } from '../types/api';
import { groupLessons } from '../utils/lessonGroups';
import {
  getFixedVocabGroupDefForLesson,
  getLessonVocabGroupDef,
  getVocabGroupDef,
  groupLessonsForVocabGroup,
  type VocabGroupDef,
} from '../utils/vocabGroups';
import './VocabLessonPickerView.css';

export default function VocabLessonPickerView({
  hrefFor = (lessonNumber: number) => `/vocab?lesson=${lessonNumber}`,
  hrefForGroup = (groupKey: string) => `/vocab?group=${encodeURIComponent(groupKey)}`,
  title = 'Từ vựng — Chọn bài học',
  subtitle = 'Chọn bài để học flashcard. Sau đó có thể đổi bài, xem danh sách từ hoặc làm trắc nghiệm.',
  has = 'vocab',
  countOf = (lesson: Lesson) => lesson._count?.vocabularies,
  countUnit = 'từ',
  links,
}: {
  hrefFor?: (lessonNumber: number) => string;
  hrefForGroup?: (groupKey: string) => string;
  title?: string;
  subtitle?: string;
  has?: LessonContentFilter;
  countOf?: (lesson: Lesson) => number | undefined;
  countUnit?: string;
  links?: ReactNode;
} = {}) {
  const { data: lessons = [], isLoading, isError } = useLessons({ has });
  const { data: allLessons = [] } = useLessons();
  const [filter, setFilter] = useState('');

  const groups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const filtered = q
      ? lessons.filter((l) => {
          const hay = [String(l.lessonNumber), l.title, l.jlptLevel, l.textbook]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        })
      : lessons;
    return groupLessons(filtered);
  }, [lessons, filter]);

  return (
    <div className="container vocab-lesson-picker">
      <header className="vocab-lesson-picker__header">
        <h2 className="view-title">{title}</h2>
        <p className="vocab-lesson-picker__subtitle">{subtitle}</p>
        <nav className="vocab-lesson-picker__links" aria-label="Công cụ học">
          {links ?? (
            <>
              <Link href="/vocab/list/all" className="btn btn-outline btn-sm">
                Tất cả từ · gộp trùng
              </Link>
              <Link href="/vocab/quiz" className="btn btn-outline btn-sm">
                Trắc nghiệm JP ↔ VI
              </Link>
              <Link href="/vocab/picture" className="btn btn-outline btn-sm">
                Từ điển tranh
              </Link>
              <Link href="/vocab/mindmap" className="btn btn-outline btn-sm">
                Sơ đồ tư duy
              </Link>
            </>
          )}
        </nav>
        <label className="vocab-lesson-picker__filter">
          <span className="sr-only">Lọc bài</span>
          <input
            type="search"
            className="select-input"
            placeholder="Lọc theo số bài, tên, N5…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
      </header>

      {isLoading ? (
        <p className="vocab-lesson-picker__status">Đang tải danh sách bài…</p>
      ) : isError ? (
        <p className="vocab-lesson-picker__status">Không tải được bài học. Thử tải lại trang.</p>
      ) : groups.length === 0 ? (
        <p className="vocab-lesson-picker__status">Không có bài khớp bộ lọc.</p>
      ) : (
        groups.map((group) => {
          const collapsedDef = has === 'vocab' ? getVocabGroupDef(group.key) : undefined;
          if (collapsedDef) {
            const members =
              allLessons.length > 0
                ? groupLessonsForVocabGroup(collapsedDef.key, allLessons)
                : group.items;
            const total = members.reduce((sum, lesson) => sum + (countOf(lesson) ?? 0), 0);
            return (
              <section key={group.key} className="vocab-lesson-picker__group">
                <h3 className="vocab-lesson-picker__group-title">
                  <span>{group.label}</span>
                  <span className="vocab-lesson-picker__group-stats">
                    1 bài · {total.toLocaleString('vi-VN')} {countUnit}
                  </span>
                </h3>
                <div className="vocab-lesson-picker__grid">
                  <Link
                    href={hrefForGroup(collapsedDef.key)}
                    className="vocab-lesson-picker__card glass-panel"
                  >
                    <span className="vocab-lesson-picker__num">Tổng hợp</span>
                    <span className="vocab-lesson-picker__name">{collapsedDef.label}</span>
                    <span className="vocab-lesson-picker__meta">
                      {total.toLocaleString('vi-VN')} {countUnit}
                    </span>
                  </Link>
                </div>
              </section>
            );
          }

          type PickerEntry =
            | { key: string; kind: 'lesson'; lesson: Lesson }
            | { key: string; kind: 'group'; def: VocabGroupDef; total: number };
          const entries: PickerEntry[] = [];
          const usedLessons = new Set<number>();
          for (const lesson of group.items) {
            if (usedLessons.has(lesson.id)) continue;
            const specificDef =
              has === 'vocab'
                ? (getFixedVocabGroupDefForLesson(lesson) ??
                  getLessonVocabGroupDef(
                    lesson.lessonNumber,
                    allLessons.length > 0 ? allLessons : group.items,
                  ))
                : undefined;
            if (specificDef) {
              const members = group.items.filter((item) =>
                specificDef.lessonNumbers
                  ? specificDef.lessonNumbers.includes(item.lessonNumber)
                  : specificDef.matches(item),
              );
              members.forEach((item) => usedLessons.add(item.id));
              const allMembers =
                allLessons.length > 0
                  ? groupLessonsForVocabGroup(specificDef.key, allLessons)
                  : members;
              entries.push({
                key: `group:${specificDef.key}`,
                kind: 'group',
                def: specificDef,
                total: allMembers.reduce(
                  (sum, item) => sum + (countOf(item) ?? 0),
                  0,
                ),
              });
            } else {
              usedLessons.add(lesson.id);
              entries.push({ key: `lesson:${lesson.id}`, kind: 'lesson', lesson });
            }
          }
          const lessonCount = entries.length;
          const itemCount = group.items.reduce((sum, lesson) => sum + (countOf(lesson) ?? 0), 0);
          return (
            <section key={group.key} className="vocab-lesson-picker__group">
              <h3 className="vocab-lesson-picker__group-title">
                <span>{group.label}</span>
                <span className="vocab-lesson-picker__group-stats">
                  {lessonCount} bài · {itemCount.toLocaleString('vi-VN')} {countUnit}
                </span>
                <Link
                  href={hrefForGroup(`section-${group.key}`)}
                  className="vocab-lesson-picker__view-all"
                >
                  Xem tất cả
                </Link>
              </h3>
              <div className="vocab-lesson-picker__grid">
                {entries.map((entry) => {
                  if (entry.kind === 'group') {
                    return (
                      <Link
                        key={entry.key}
                        href={hrefForGroup(entry.def.key)}
                        className="vocab-lesson-picker__card glass-panel"
                      >
                        <span className="vocab-lesson-picker__num">Tổng hợp</span>
                        <span className="vocab-lesson-picker__name">{entry.def.label}</span>
                        <span className="vocab-lesson-picker__meta">
                          {entry.total.toLocaleString('vi-VN')} {countUnit}
                        </span>
                      </Link>
                    );
                  }
                  const { lesson } = entry;
                  const count = countOf(lesson);
                  return (
                    <Link
                      key={entry.key}
                      href={hrefFor(lesson.lessonNumber)}
                      className="vocab-lesson-picker__card glass-panel"
                    >
                      <span className="vocab-lesson-picker__num">Bài {lesson.lessonNumber}</span>
                      <span className="vocab-lesson-picker__name">
                        {lesson.title?.trim() || `第${lesson.lessonNumber}課`}
                      </span>
                      <span className="vocab-lesson-picker__meta">
                        {lesson.jlptLevel ? `${lesson.jlptLevel} · ` : ''}
                        {count != null ? `${count} ${countUnit}` : 'Học ngay →'}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
