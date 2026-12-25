'use client';

import { useState } from 'react';
import Link from 'next/link';
import { SYNONYM_GROUPS } from '../utils/synonyms';
import { playAudio } from '../utils/speech';
import './DrillView.css';

export default function SynonymsView() {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const group = SYNONYM_GROUPS[index];
  const answer = group.answer;

  function grade(word: string) {
    if (picked != null) return;
    setPicked(word);
  }

  function next() {
    setPicked(null);
    setIndex((index + 1) % SYNONYM_GROUPS.length);
  }

  return (
    <div className="container drill-view">
      <header className="drill-header">
        <h2 className="view-title">類義語 — Từ đồng nghĩa</h2>
        <p className="drill-subtitle">
          Chọn từ có nghĩa gần nhất với từ ở trên — bộ từ đồng nghĩa JLPT N1–N5.{' '}
          <Link href="/practice">Tất cả bài luyện</Link>
        </p>
      </header>

      <p className="drill-score">
        {index + 1}/{SYNONYM_GROUPS.length}
        {group.jlptLevel ? ` · JLPT ${group.jlptLevel}` : ''}
      </p>
      <div className="drill-card">
        <p className="drill-meta">Kana: {group.reading}</p>
        <p className="drill-prompt japanese-text">{group.prompt}</p>
        <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>{group.meaning}</p>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => playAudio(group.prompt)}
        >
          Nghe
        </button>
        <div className="drill-options" style={{ marginTop: '1rem' }}>
          {group.options.map((option) => {
            const isCorrect = option.word === answer;
            const isPicked = option.word === picked;
            const cls = picked == null ? '' : isCorrect ? ' is-correct' : isPicked ? ' is-wrong' : '';
            return (
              <button
                key={option.word}
                type="button"
                className={`drill-option japanese-text${cls}`}
                disabled={picked != null}
                onClick={() => grade(option.word)}
              >
                {option.word}
                {picked != null && (
                  <div style={{ fontSize: '0.8rem', fontWeight: 400 }}>
                    {option.reading} · {option.meaning}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <button type="button" className="btn btn-nav" onClick={next}>
        Câu tiếp
      </button>
    </div>
  );
}
