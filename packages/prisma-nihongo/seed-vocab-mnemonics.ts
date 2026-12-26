import fs from 'fs';
import path from 'path';
import { Prisma, PrismaClient, type PrismaClient as PrismaClientType } from './generated/client';

const TSV_PATH = path.join(__dirname, 'seed-data', 'vocab-mnemonics.tsv');
const BATCH_SIZE = 250;

type MnemonicRow = {
  lesson: number;
  kanji: string;
  kana: string;
  meaning: string;
  sound: string;
  similar: string;
  hanViet: string;
};

function loadMnemonicRows(): MnemonicRow[] {
  const raw = fs.readFileSync(TSV_PATH, 'utf8').replace(/\r\n/g, '\n');
  const lines = raw.split('\n').filter((line) => line.length > 0);
  const header = lines.shift()?.split('\t');
  const expected = [
    'lessonNumber',
    'kanji',
    'kana',
    'meaning',
    'mnemonicSound',
    'mnemonicSimilar',
    'mnemonicHanViet',
  ];
  if (!header || header.join('\t') !== expected.join('\t')) {
    throw new Error(`Header ${TSV_PATH} không khớp: ${header?.join(', ')}`);
  }

  return lines.map((line, index) => {
    const cols = line.split('\t');
    if (cols.length !== 7) {
      throw new Error(`Dòng ${index + 2} trong ${TSV_PATH} có ${cols.length} cột, cần 7`);
    }
    const lesson = Number(cols[0]);
    if (!Number.isInteger(lesson) || lesson < 1 || lesson > 50) {
      throw new Error(`Dòng ${index + 2}: lessonNumber không hợp lệ (${cols[0]})`);
    }
    return {
      lesson,
      kanji: cols[1],
      kana: cols[2],
      meaning: cols[3],
      sound: cols[4],
      similar: cols[5],
      hanViet: cols[6],
    };
  });
}

/**
 * Nạp mẹo nhớ từ vựng (tự soạn) cho Minna bài 1–50, khớp theo khóa tự nhiên
 * (bài, kanji, kana, nghĩa). Chạy lại nhiều lần vẫn cho cùng kết quả.
 */
export async function seedVocabMnemonics(prisma: PrismaClientType) {
  const rows = loadMnemonicRows();

  for (let offset = 0; offset < rows.length; offset += BATCH_SIZE) {
    const batch = rows.slice(offset, offset + BATCH_SIZE);
    const values = batch.map(
      (row) => Prisma.sql`(
        ${row.lesson}::int,
        ${row.kanji}::text,
        ${row.kana}::text,
        ${row.meaning}::text,
        ${row.sound}::text,
        ${row.similar}::text,
        ${row.hanViet}::text
      )`,
    );

    await prisma.$executeRaw(Prisma.sql`
      UPDATE "Vocabulary" AS v
      SET "mnemonicSound" = d.m_sound,
          "mnemonicSimilar" = d.m_similar,
          "mnemonicHanViet" = d.m_hanviet
      FROM (VALUES ${Prisma.join(values)}) AS d(lesson, kanji, kana, meaning, m_sound, m_similar, m_hanviet),
           "Lesson" AS l
      WHERE v."lessonId" = l.id
        AND l."textbook" = 'MINNA'
        AND l."lessonNumber" BETWEEN 1 AND 50
        AND l."lessonNumber" = d.lesson
        AND COALESCE(v.kanji, '') = d.kanji
        AND v.kana = d.kana
        AND v.meaning = d.meaning
    `);
  }

  const [matched] = await prisma.$queryRaw<Array<{ count: number }>>`
    SELECT COUNT(*)::int AS count
    FROM "Vocabulary" AS v
    JOIN "Lesson" AS l ON l.id = v."lessonId"
    WHERE l."textbook" = 'MINNA'
      AND l."lessonNumber" BETWEEN 1 AND 50
      AND v."mnemonicSound" IS NOT NULL
      AND v."mnemonicSimilar" IS NOT NULL
      AND v."mnemonicHanViet" IS NOT NULL
  `;

  const count = matched?.count ?? 0;
  console.log(`Mẹo nhớ từ vựng: ${count}/${rows.length} từ Minna đã có đủ 3 mẹo.`);
  if (count !== rows.length) {
    console.warn('  Một số từ chưa khớp khóa tự nhiên hoặc dữ liệu nền khác bản seed.');
  }
}

async function main() {
  const prisma = new PrismaClient();
  try {
    await seedVocabMnemonics(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
