import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { Prisma, PrismaClient } from "./generated/client";

const JM_DICT_URL = "https://www.edrdg.org/pub/Nihongo/JMdict_e.gz";
const BATCH_SIZE = 500;

type JmdictImportRecord = {
  entSeq: number;
  writtenForms: string[];
  readingForms: string[];
  entryData: Prisma.InputJsonValue;
  searchText: string;
};

async function downloadSource(destination: string) {
  const response = await fetch(process.env.JMDICT_URL ?? JM_DICT_URL);
  if (!response.ok) {
    throw new Error(`JMdict download failed with HTTP ${response.status}`);
  }
  if (!response.body) {
    throw new Error("JMdict download returned an empty response body");
  }

  await writeFile(destination, Buffer.from(await response.arrayBuffer()));
}

async function upsertBatch(
  prisma: PrismaClient,
  records: JmdictImportRecord[],
) {
  const rows = records.map((record) => Prisma.sql`(
    ${record.entSeq},
    ${record.writtenForms}::text[],
    ${record.readingForms}::text[],
    ${JSON.stringify(record.entryData)}::jsonb,
    ${record.searchText}
  )`);

  await prisma.$executeRaw(Prisma.sql`
    INSERT INTO "JmdictEntry"
      ("entSeq", "writtenForms", "readingForms", "entryData", "searchText")
    VALUES ${Prisma.join(rows)}
    ON CONFLICT ("entSeq") DO UPDATE SET
      "writtenForms" = EXCLUDED."writtenForms",
      "readingForms" = EXCLUDED."readingForms",
      "entryData" = EXCLUDED."entryData",
      "searchText" = EXCLUDED."searchText"
  `);
}

async function main() {
  const workDir = await mkdtemp(join(tmpdir(), "jmdict-import-"));
  const sourcePath = join(workDir, "JMdict_e.gz");
  const parserPath = join(__dirname, "scripts", "jmdict_to_jsonl.py");
  const prisma = new PrismaClient();

  try {
    console.log("Downloading the official JMdict_e file...");
    await downloadSource(sourcePath);

    const parser = spawn("python3", ["-u", "-I", parserPath, sourcePath], {
      stdio: ["ignore", "pipe", "inherit"],
    });
    const parserClosed = new Promise<{
      code: number | null;
      signal: NodeJS.Signals | null;
    }>((resolve, reject) => {
      parser.once("error", reject);
      parser.once("close", (code, signal) => resolve({ code, signal }));
    });
    const records = createInterface({ input: parser.stdout });
    let batch: JmdictImportRecord[] = [];
    let imported = 0;

    for await (const line of records) {
      if (!line.trim()) continue;
      batch.push(JSON.parse(line) as JmdictImportRecord);
      if (batch.length < BATCH_SIZE) continue;

      await upsertBatch(prisma, batch);
      imported += batch.length;
      batch = [];
      if (imported % 10_000 === 0) {
        console.log(`Imported ${imported.toLocaleString()} entries...`);
      }
    }

    const { code, signal } = await parserClosed;
    if (code !== 0) {
      throw new Error(
        `JMdict XML parser failed${signal ? ` (${signal})` : ` with exit code ${code}`}`,
      );
    }
    if (batch.length > 0) {
      await upsertBatch(prisma, batch);
      imported += batch.length;
    }

    const total = await prisma.jmdictEntry.count();
    console.log(`Imported ${imported.toLocaleString()} entries; ${total.toLocaleString()} stored.`);
  } finally {
    await prisma.$disconnect();
    await rm(workDir, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error("JMdict import failed:", error);
  process.exitCode = 1;
});
