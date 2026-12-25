'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useHomophonesQuery } from '../hooks/queries';
import { playAudio } from '../utils/speech';
import './DrillView.css';

export default function HomophonesView() {
  const { data = [], isLoading } = useHomophonesQuery();
  const groups = data;
  const totalWords = useMemo(
    () => new Set(groups.flatMap((g) => g.items.map((i) => i.id))).size,
    [groups],
  );
  return (
    <div className="container drill-view">
      <header className="drill-header">
        <h2 className="view-title">同音異義 — Đồng âm</h2>
        <p className="drill-subtitle">
          Cùng cách đọc, khác chữ/nghĩa — toàn bộ từ vựng JLPT N1–N5. Chọn chữ đúng với nghĩa
          tiếng Việt.{' '}
          <Link href="/practice">Tất cả bài luyện</Link>
        </p>
      </header>
      {isLoading && <p>Đang tải...</p>}
      {!isLoading && groups.length === 0 && (
        <p>Chưa gom được cặp đồng âm trong bộ từ vựng JLPT N1–N5.</p>
      )}
      {!isLoading && groups.length > 0 && (
        <>
          <p className="drill-score">{groups.length} nhóm · {totalWords} từ</p>
          <div className="relation-list relation-list--homophones">
            {groups.map((group) => (
              <section key={group.kana} className="relation-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                  <div><p className="relation-card__meta">Cùng cách đọc</p><p className="relation-card__source japanese-text">{group.kana}</p></div>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => playAudio(group.kana)}>Nghe</button>
                </div>
                <div className="relation-card__items">{group.items.map((item) => <div key={item.id} className="relation-card__item"><strong className="japanese-text">{item.kanji}</strong><span>{item.meaning}</span>{item.jlptLevel && <small>{item.jlptLevel}</small>}</div>)}</div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
