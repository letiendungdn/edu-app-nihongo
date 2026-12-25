'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { SYNONYM_GROUPS } from '../utils/synonyms';
import { playAudio } from '../utils/speech';
import './DrillView.css';

export default function SynonymsView() {
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('all');
  const [hideMeaning, setHideMeaning] = useState(false);
  const groups = useMemo(() => SYNONYM_GROUPS.filter((g) => (level === 'all' || g.jlptLevel === level) && `${g.prompt} ${g.reading} ${g.meaning} ${g.answer}`.toLowerCase().includes(query.toLowerCase())), [level, query]);
  return (
    <div className="container drill-view">
      <header className="drill-header">
        <h2 className="view-title">類義語 — Từ đồng nghĩa</h2>
        <p className="drill-subtitle">
          Chọn từ có nghĩa gần nhất với từ ở trên — bộ từ đồng nghĩa JLPT N1–N5.{' '}
          <Link href="/practice">Tất cả bài luyện</Link>
        </p>
      </header>

      <div className="relation-toolbar"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="⌕  Tìm theo cách đọc, Kanji, nghĩa..." /><div className="relation-filters">{['all','N5','N4','N3','N2','N1'].map((l) => <button key={l} className={level === l ? 'is-active' : ''} onClick={() => setLevel(l)}>{l === 'all' ? 'Tất cả' : l}</button>)}</div><button className="relation-meaning-toggle" onClick={() => setHideMeaning(!hideMeaning)}>◉ {hideMeaning ? 'Hiện nghĩa' : 'Ẩn nghĩa'}</button><span>{groups.length} nhóm từ đồng nghĩa</span></div>
      <div className="relation-list relation-list--synonyms">
        {groups.map((group) => {
          const answer = group.options.find((option) => option.word === group.answer);
          return <section key={group.id} className="relation-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
              <div><p className="relation-card__meta">Cách đọc</p><p className="relation-card__source japanese-text">{group.reading}</p></div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => playAudio(group.prompt)}>Nghe</button>
            </div>
            <div className="relation-card__main"><strong className="japanese-text">{group.prompt}</strong><span className="relation-card__badge">JLPT {group.jlptLevel}</span></div>
            <div className="relation-card__target">
              <span className="relation-card__arrow">→</span>
              {answer ? (
                <button
                  type="button"
                  className="relation-card__target-word"
                  aria-label={`Nghe phát âm ${answer.word}`}
                  onClick={() => playAudio(answer.reading || answer.word)}
                >
                  <strong className="japanese-text">{answer.word}</strong>
                </button>
              ) : null}
              <span className="japanese-text">{answer?.reading}</span>
              {!hideMeaning && <span>{answer?.meaning}</span>}
            </div>
          </section>;
        })}
      </div>
    </div>
  );
}
