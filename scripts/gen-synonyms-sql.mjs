import { readFileSync, writeFileSync } from 'node:fs';

const content = readFileSync('apps/nihongo-web/src/utils/synonyms.ts', 'utf8');

const start = content.indexOf('export const SYNONYM_GROUPS: SynonymGroup[] = [');
const end = content.indexOf('\n];', start);
if (start === -1 || end === -1) {
  throw new Error('Không tìm thấy SYNONYM_GROUPS trong synonyms.ts');
}
const arrayBody = content.slice(start, end);

function unescapeTsString(value) {
  return value.replace(/\\(['\\])/g, '$1').replace(/\\n/g, '\n');
}

function readStringField(block, field) {
  const match = block.match(new RegExp(`\\n\\s*${field}:\\s*'((?:\\\\.|[^'\\\\])*)',`));
  return match ? unescapeTsString(match[1]) : '';
}

// Tách theo từng object nhóm thay vì regex lồng nhau (tránh backtracking vô hạn).
const blocks = arrayBody.split(/\n\s*\{\n\s*id:/).slice(1);
const groups = blocks.map((rawBlock) => {
  const block = rawBlock;
  const idMatch = block.match(/^\s*(\d+),/);
  if (!idMatch) throw new Error('Nhóm không có id hợp lệ');

  const optionsStart = block.indexOf('options: [');
  if (optionsStart === -1) throw new Error(`Nhóm ${idMatch[1]} thiếu options`);
  const optionsBody = block.slice(optionsStart + 'options: ['.length);
  const options = [];
  const optionRegex =
    /\{\s*word:\s*'((?:\\.|[^'\\])*)',\s*reading:\s*'((?:\\.|[^'\\])*)',\s*meaning:\s*'((?:\\.|[^'\\])*)'\s*,?\s*\}/g;
  let optMatch;
  while ((optMatch = optionRegex.exec(optionsBody)) !== null) {
    options.push({
      word: unescapeTsString(optMatch[1]),
      reading: unescapeTsString(optMatch[2]),
      meaning: unescapeTsString(optMatch[3]),
    });
  }
  if (options.length !== 3) {
    throw new Error(`Nhóm ${idMatch[1]} có ${options.length} lựa chọn (mong đợi 3)`);
  }

  return {
    id: parseInt(idMatch[1], 10),
    jlptLevel: readStringField(block, 'jlptLevel'),
    prompt: readStringField(block, 'prompt'),
    reading: readStringField(block, 'reading'),
    meaning: readStringField(block, 'meaning'),
    answer: readStringField(block, 'answer'),
    options,
  };
});

console.log(`Tổng ${groups.length} nhóm`);

function escapeSql(s) {
  return String(s).replace(/'/g, "''");
}

let sql = `-- Migration: Thêm bảng từ đồng nghĩa (Synonym) và seed dữ liệu ${groups.length} nhóm N1-N5
-- Chạy sau migration V2__learner_insights.sql

CREATE TABLE IF NOT EXISTS "SynonymGroup" (
    id SERIAL PRIMARY KEY,
    "jlptLevel" TEXT,
    prompt TEXT NOT NULL,
    reading TEXT NOT NULL,
    meaning TEXT NOT NULL,
    answer TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "SynonymGroup_jlptLevel_sortOrder_idx" ON "SynonymGroup"("jlptLevel", "sortOrder");

CREATE TABLE IF NOT EXISTS "SynonymOption" (
    id SERIAL PRIMARY KEY,
    "synonymGroupId" INTEGER NOT NULL REFERENCES "SynonymGroup"(id) ON DELETE CASCADE,
    word TEXT NOT NULL,
    reading TEXT NOT NULL,
    meaning TEXT NOT NULL,
    "isCorrect" BOOLEAN NOT NULL DEFAULT FALSE,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "SynonymOption_synonymGroupId_sortOrder_idx" ON "SynonymOption"("synonymGroupId", "sortOrder");

-- Xóa dữ liệu cũ nếu có (idempotent)
TRUNCATE TABLE "SynonymOption" CASCADE;
TRUNCATE TABLE "SynonymGroup" RESTART IDENTITY CASCADE;

-- Insert groups
`;

for (const g of groups) {
  const jlptLevel = g.jlptLevel ? `'${escapeSql(g.jlptLevel)}'` : 'NULL';
  sql += `INSERT INTO "SynonymGroup" (id, "jlptLevel", prompt, reading, meaning, answer, "sortOrder") VALUES (${g.id}, ${jlptLevel}, '${escapeSql(g.prompt)}', '${escapeSql(g.reading)}', '${escapeSql(g.meaning)}', '${escapeSql(g.answer)}', ${g.id});\n`;
}

sql += `\n-- Insert options\n`;
for (const g of groups) {
  for (let i = 0; i < g.options.length; i++) {
    const o = g.options[i];
    const isCorrect = o.word === g.answer ? 'TRUE' : 'FALSE';
    sql += `INSERT INTO "SynonymOption" ("synonymGroupId", word, reading, meaning, "isCorrect", "sortOrder") VALUES (${g.id}, '${escapeSql(o.word)}', '${escapeSql(o.reading)}', '${escapeSql(o.meaning)}', ${isCorrect}, ${i + 1});\n`;
  }
}

sql += `\n-- Bật lại sequence\nSELECT setval('"SynonymGroup_id_seq"', (SELECT MAX(id) FROM "SynonymGroup"));\nSELECT setval('"SynonymOption_id_seq"', (SELECT MAX(id) FROM "SynonymOption"));\n`;

writeFileSync('infra/flyway/sql/V3__synonyms.sql', sql);
console.log('Đã ghi infra/flyway/sql/V3__synonyms.sql');
console.log(`Kích thước: ${sql.length} bytes`);
