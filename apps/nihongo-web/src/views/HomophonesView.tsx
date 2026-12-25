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
          <div className="drill-options">
            {groups.map((group) => (
              <section key={group.kana} className="drill-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                  <div><p className="drill-meta">Cách đọc</p><p className="drill-prompt japanese-text">{group.kana}</p></div>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => playAudio(group.kana)}>Nghe</button>
                </div>
                {group.items.map((item) => <div key={item.id} style={{ padding: '10px 0', borderTop: '1px solid var(--border)' }}><strong className="japanese-text">{item.kanji}</strong><span> — {item.meaning}</span>{item.jlptLevel && <small> · {item.jlptLevel}</small>}</div>)}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
