#!/usr/bin/env node
/**
 * Regression evaluation cho Grammar RAG.
 * Usage:
 *   npm run eval:grammar-qa -- http://localhost:8080 --json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const base = (args.find((value) => !value.startsWith('--') && !value.startsWith('-')) ?? 'http://localhost:8080').replace(/\/$/, '');
const jsonOutput = args.includes('--json');
const outputArg = args.find((value) => value.startsWith('--output='));
const outputIndex = args.indexOf('--output');
const outputPath = outputArg?.slice('--output='.length) ??
  (outputIndex >= 0 ? args[outputIndex + 1] : undefined);
const here = path.dirname(fileURLToPath(import.meta.url));
const datasetPath = path.join(here, 'grammar-qa-eval.json');
const dataset = JSON.parse(readFileSync(datasetPath, 'utf8'));
const { questions, offTopic } = dataset;

const login = await (
  await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env.EVAL_EMAIL ?? 'admin@nihongo.local', password: process.env.EVAL_PASSWORD ?? 'admin123' }),
  })
).json();
const token = (login.data ?? login).access_token;
if (!token) {
  console.error('Không đăng nhập được:', JSON.stringify(login).slice(0, 200));
  process.exit(2);
}

async function search(q) {
  const res = await fetch(`${base}/api/ai/grammar-qa/search?q=${encodeURIComponent(q)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(body).slice(0, 200)}`);
  return (body.data ?? body).sources;
}

let hit1 = 0;
let hit5 = 0;
let rr = 0;
let ndcg5Sum = 0;
const failures = [];
console.log('Câu hỏi'.padEnd(46), 'Vị trí', ' Điểm ', ' Nguồn đầu tiên');
for (const { q, expect } of questions) {
  const re = new RegExp(expect);
  const sources = await search(q);
  const pos = sources.findIndex((s) => re.test(s.pattern.replace(/\s+/g, '')) || re.test(s.meaning));
  if (pos === 0) hit1++;
  if (pos >= 0) {
    hit5++;
    rr += 1 / (pos + 1);
    if (pos < 5) {
      ndcg5Sum += (1 / Math.log2(pos + 2));
    }
  } else {
    failures.push({ q, expected: expect });
  }
  if (pos >= 0 && pos < 5) ndcg5Sum += 1 / Math.log2(pos + 2);
  console.log(
    q.slice(0, 44).padEnd(46),
    (pos >= 0 ? String(pos + 1) : '✗').padStart(6),
    sources[0]?.score.toFixed(3).padStart(6),
    ' ' + (sources[0]?.pattern ?? '').slice(0, 40),
  );
}

console.log('\nNgoài phạm vi (hỏi AI thật, phải ra grounded=false):');
let offFail = 0;
for (const q of offTopic) {
  const res = await fetch(`${base}/api/ai/grammar-qa/ask`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: q }),
  });
  const body = await res.json();
  const out = body.data ?? body;
  const ok = res.ok && out.grounded === false;
  if (!ok) offFail++;
  const how = out.model ? 'AI từ chối' : 'dưới ngưỡng, không gọi AI';
  console.log(`  ${ok ? '✓' : '✗'} ${q}  →  ${ok ? how : JSON.stringify(out).slice(0, 120)}`);
}

const n = questions.length;
const summary = {
  hit1: +(hit1 / n).toFixed(4),
  hit5: +(hit5 / n).toFixed(4),
  mrr: +(rr / n).toFixed(4),
  ndcg5: +(ndcg5Sum / n).toFixed(4),
  offTopicPassed: `${offTopic.length - offFail}/${offTopic.length}`,
  offTopicPassRate: +((offTopic.length - offFail) / offTopic.length).toFixed(4),
  sampleCount: n,
  offTopicSampleCount: offTopic.length,
};
const thresholds = {
  hit1: Number(process.env.RAG_MIN_HIT1 || 0.25),
  hit5: Number(process.env.RAG_MIN_HIT5 || 0.80),
  mrr: Number(process.env.RAG_MIN_MRR || 0.50),
  ndcg5: Number(process.env.RAG_MIN_NDCG5 || 0.50),
  offTopicPassRate: 1,
};
const regression =
  summary.hit1 < thresholds.hit1 ||
  summary.hit5 < thresholds.hit5 ||
  summary.mrr < thresholds.mrr ||
  summary.ndcg5 < thresholds.ndcg5 ||
  summary.offTopicPassRate < thresholds.offTopicPassRate;
console.log('\nKết quả:', JSON.stringify(summary));
console.log('Ngưỡng:', JSON.stringify(thresholds));

if (jsonOutput) {
  let gitCommit = null;
  try {
    gitCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {}
  const report = {
    evaluatedAt: new Date().toISOString(),
    gitCommit,
    base,
    datasetVersion: dataset.version ?? "unversioned",
    datasetHash: createHash('sha256').update(readFileSync(datasetPath)).digest('hex'),
    summary,
    thresholds,
    failures,
    regression,
  };
  console.log('REPORT_JSON=' + JSON.stringify(report));
  if (outputPath) {
    const absoluteOutput = path.resolve(outputPath);
    mkdirSync(path.dirname(absoluteOutput), { recursive: true });
    writeFileSync(absoluteOutput, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(`Report: ${absoluteOutput}`);
  }
}

process.exit(regression ? 1 : 0);
