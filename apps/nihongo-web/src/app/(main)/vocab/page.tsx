'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import VocabView from '@/views/VocabView';
import VocabLessonPickerView from '@/views/VocabLessonPickerView';
import { parseVocabGroupKey } from '@/utils/vocabGroups';

function positiveInt(raw: string | null): number | undefined {
  const value = raw ? Number(raw) : NaN;
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : undefined;
}

function VocabPageInner() {
  const searchParams = useSearchParams();
  const lesson = positiveInt(searchParams.get('lesson'));
  const word = positiveInt(searchParams.get('word'));
  const group = parseVocabGroupKey(searchParams.get('group'));

  // Chưa chọn bài → trang lưới bài học. Có ?lesson=, ?group= hoặc ?word= → flashcard.
  if (lesson == null && word == null && group == null) {
    return <VocabLessonPickerView />;
  }

  return (
    <VocabView
      initialLessonNumber={lesson}
      initialVocabId={word}
      initialGroupKey={group}
    />
  );
}

export default function VocabPage() {
  return (
    <Suspense fallback={<div className="page-loading">Đang tải...</div>}>
      <VocabPageInner />
    </Suspense>
  );
}
