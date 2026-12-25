'use client';

import Link from 'next/link';
import { SYNONYM_GROUPS } from '../utils/synonyms';
import { playAudio } from '../utils/speech';
import './DrillView.css';

export default function SynonymsView() {
  return (
    <div className="container drill-view">
      <header className="drill-header">
        <h2 className="view-title">類義語 — Từ đồng nghĩa</h2>
        <p className="drill-subtitle">
          Chọn từ có nghĩa gần nhất với từ ở trên — bộ từ đồng nghĩa JLPT N1–N5.{' '}
          <Link href="/practice">Tất cả bài luyện</Link>
        </p>
      </header>

      <p className="drill-score">{SYNONYM_GROUPS.length} nhóm từ đồng nghĩa</p>
      <div className="drill-options">
        {SYNONYM_GROUPS.map((group) => {
          const answer = group.options.find((option) => option.word === group.answer);
          return <section key={group.id} className="drill-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
              <div><p className="drill-meta">{group.reading}{group.jlptLevel ? ` · JLPT ${group.jlptLevel}` : ''}</p><p className="drill-prompt japanese-text">{group.prompt}</p><p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>{group.meaning}</p></div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => playAudio(group.prompt)}>Nghe</button>
            </div>
            <div style={{ paddingTop: 12, borderTop: '1px solid var(--border)' }}><strong className="japanese-text">{answer?.word}</strong><span> — {answer?.reading} — {answer?.meaning}</span></div>
          </section>;
        })}
      </div>
    </div>
  );
}
