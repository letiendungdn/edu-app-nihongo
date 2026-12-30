-- Gộp từ vựng trùng giữa các sách/bài thành một dòng "Vocabulary" duy nhất,
-- và lưu mọi vị trí (bài + thứ tự riêng của bài) trong bảng "VocabularyPlacement".
-- Không làm mất từ của bài nào: mỗi dòng cũ trở thành một placement của từ chuẩn.

CREATE TABLE "VocabularyPlacement" (
    "id" SERIAL NOT NULL,
    "lessonId" INTEGER NOT NULL,
    "vocabularyId" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VocabularyPlacement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VocabularyPlacement_lessonId_vocabularyId_key" ON "VocabularyPlacement"("lessonId", "vocabularyId");
CREATE INDEX "VocabularyPlacement_lessonId_sortOrder_idx" ON "VocabularyPlacement"("lessonId", "sortOrder");
CREATE INDEX "VocabularyPlacement_vocabularyId_idx" ON "VocabularyPlacement"("vocabularyId");

ALTER TABLE "VocabularyPlacement" ADD CONSTRAINT "VocabularyPlacement_lessonId_fkey"
    FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VocabularyPlacement" ADD CONSTRAINT "VocabularyPlacement_vocabularyId_fkey"
    FOREIGN KEY ("vocabularyId") REFERENCES "Vocabulary"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Mỗi dòng từ hiện tại là một vị trí trong bài.
INSERT INTO "VocabularyPlacement" ("lessonId", "vocabularyId", "sortOrder", "createdAt", "updatedAt")
SELECT "lessonId", "id", "sortOrder", "createdAt", "updatedAt"
FROM "Vocabulary";

-- Bản đồ dòng cũ -> dòng chuẩn. Thứ tự ưu tiên giống trang tổng hợp:
-- Minna, KLL, kho JLPT, Sou Matome, Shinkanzen, TRY!; rồi theo số bài, thứ tự trong bài, id.
CREATE TEMP TABLE "_vocab_merge" AS
SELECT
  v.id,
  v."lessonId",
  v."sortOrder",
  v."jlptLevel",
  v."meaningEn",
  v."meaningEnSource",
  v."hanViet",
  v."furigana",
  v."mnemonicSound",
  v."mnemonicSimilar",
  v."mnemonicHanViet",
  v."partOfSpeech",
  v."pitchAccent",
  v."audioUrl",
  v."imageUrl",
  v."frequencyRank",
  first_value(v.id) OVER w AS canonical_id,
  row_number() OVER w AS rn
FROM "Vocabulary" v
JOIN "Lesson" l ON l.id = v."lessonId"
WINDOW w AS (
  PARTITION BY
    regexp_replace(COALESCE(NULLIF(BTRIM(v.kanji), ''), v.kana), '[[:space:]～〜~（）()]', '', 'g'),
    regexp_replace(v.kana, '[[:space:]～〜~（）()]', '', 'g')
  ORDER BY
    CASE l.textbook
      WHEN 'MINNA' THEN 0
      WHEN 'KLL' THEN 1
      WHEN 'SOUMATOME' THEN 3
      WHEN 'SHINKANZEN' THEN 4
      WHEN 'TRY' THEN 5
      ELSE 2 -- kho JLPT chung (textbook IS NULL)
    END,
    l."lessonNumber",
    v."sortOrder",
    v.id
);

CREATE INDEX ON "_vocab_merge" (canonical_id);
CREATE INDEX ON "_vocab_merge" (id);

-- Cấp JLPT dễ nhất trong nhóm (enum đã xếp N5 < N4 < N3 < N2 < N1).
UPDATE "Vocabulary" v
SET "jlptLevel" = m.jlpt
FROM (
  SELECT canonical_id,
         (array_agg("jlptLevel" ORDER BY "jlptLevel") FILTER (WHERE "jlptLevel" IS NOT NULL))[1] AS jlpt
  FROM "_vocab_merge"
  GROUP BY canonical_id
) m
WHERE v.id = m.canonical_id
  AND m.jlpt IS NOT NULL
  AND v."jlptLevel" IS DISTINCT FROM m.jlpt;

-- Bù nghĩa tiếng Anh (và nguồn tương ứng) từ bản trùng nếu bản chuẩn đang trống.
UPDATE "Vocabulary" v
SET "meaningEn" = p."meaningEn",
    "meaningEnSource" = p."meaningEnSource"
FROM (
  SELECT DISTINCT ON (canonical_id) canonical_id, "meaningEn", "meaningEnSource"
  FROM "_vocab_merge"
  WHERE "meaningEn" IS NOT NULL AND BTRIM("meaningEn") <> ''
  ORDER BY canonical_id, rn
) p
WHERE v.id = p.canonical_id
  AND (v."meaningEn" IS NULL OR BTRIM(v."meaningEn") = '');

-- Bù các trường còn thiếu của bản chuẩn từ bản trùng đầu tiên có dữ liệu.
UPDATE "Vocabulary" v
SET
  "hanViet" = COALESCE(
    NULLIF(BTRIM(v."hanViet"), ''),
    (SELECT NULLIF(BTRIM(m."hanViet"), '') FROM "_vocab_merge" m
     WHERE m.canonical_id = v.id AND m.id <> v.id AND m."hanViet" IS NOT NULL AND BTRIM(m."hanViet") <> ''
     ORDER BY m.rn LIMIT 1)
  ),
  "furigana" = COALESCE(
    NULLIF(BTRIM(v."furigana"), ''),
    (SELECT NULLIF(BTRIM(m."furigana"), '') FROM "_vocab_merge" m
     WHERE m.canonical_id = v.id AND m.id <> v.id AND m."furigana" IS NOT NULL AND BTRIM(m."furigana") <> ''
     ORDER BY m.rn LIMIT 1)
  ),
  "mnemonicSound" = COALESCE(
    NULLIF(BTRIM(v."mnemonicSound"), ''),
    (SELECT NULLIF(BTRIM(m."mnemonicSound"), '') FROM "_vocab_merge" m
     WHERE m.canonical_id = v.id AND m.id <> v.id AND m."mnemonicSound" IS NOT NULL AND BTRIM(m."mnemonicSound") <> ''
     ORDER BY m.rn LIMIT 1)
  ),
  "mnemonicSimilar" = COALESCE(
    NULLIF(BTRIM(v."mnemonicSimilar"), ''),
    (SELECT NULLIF(BTRIM(m."mnemonicSimilar"), '') FROM "_vocab_merge" m
     WHERE m.canonical_id = v.id AND m.id <> v.id AND m."mnemonicSimilar" IS NOT NULL AND BTRIM(m."mnemonicSimilar") <> ''
     ORDER BY m.rn LIMIT 1)
  ),
  "mnemonicHanViet" = COALESCE(
    NULLIF(BTRIM(v."mnemonicHanViet"), ''),
    (SELECT NULLIF(BTRIM(m."mnemonicHanViet"), '') FROM "_vocab_merge" m
     WHERE m.canonical_id = v.id AND m.id <> v.id AND m."mnemonicHanViet" IS NOT NULL AND BTRIM(m."mnemonicHanViet") <> ''
     ORDER BY m.rn LIMIT 1)
  ),
  "partOfSpeech" = COALESCE(
    NULLIF(BTRIM(v."partOfSpeech"), ''),
    (SELECT NULLIF(BTRIM(m."partOfSpeech"), '') FROM "_vocab_merge" m
     WHERE m.canonical_id = v.id AND m.id <> v.id AND m."partOfSpeech" IS NOT NULL AND BTRIM(m."partOfSpeech") <> ''
     ORDER BY m.rn LIMIT 1)
  ),
  "pitchAccent" = COALESCE(
    NULLIF(BTRIM(v."pitchAccent"), ''),
    (SELECT NULLIF(BTRIM(m."pitchAccent"), '') FROM "_vocab_merge" m
     WHERE m.canonical_id = v.id AND m.id <> v.id AND m."pitchAccent" IS NOT NULL AND BTRIM(m."pitchAccent") <> ''
     ORDER BY m.rn LIMIT 1)
  ),
  "audioUrl" = COALESCE(
    NULLIF(BTRIM(v."audioUrl"), ''),
    (SELECT NULLIF(BTRIM(m."audioUrl"), '') FROM "_vocab_merge" m
     WHERE m.canonical_id = v.id AND m.id <> v.id AND m."audioUrl" IS NOT NULL AND BTRIM(m."audioUrl") <> ''
     ORDER BY m.rn LIMIT 1)
  ),
  "imageUrl" = COALESCE(
    NULLIF(BTRIM(v."imageUrl"), ''),
    (SELECT NULLIF(BTRIM(m."imageUrl"), '') FROM "_vocab_merge" m
     WHERE m.canonical_id = v.id AND m.id <> v.id AND m."imageUrl" IS NOT NULL AND BTRIM(m."imageUrl") <> ''
     ORDER BY m.rn LIMIT 1)
  ),
  "frequencyRank" = COALESCE(
    v."frequencyRank",
    (SELECT m."frequencyRank" FROM "_vocab_merge" m
     WHERE m.canonical_id = v.id AND m.id <> v.id AND m."frequencyRank" IS NOT NULL
     ORDER BY m.rn LIMIT 1)
  )
WHERE v.id IN (SELECT canonical_id FROM "_vocab_merge" WHERE id <> canonical_id);

-- Gộp câu ví dụ chưa có ở bản chuẩn (tránh trùng câu ja, đánh số tiếp theo).
DO $$
DECLARE
  r RECORD;
  next_order INTEGER;
BEGIN
  FOR r IN
    SELECT DISTINCT ON (m.canonical_id, e.ja)
      m.canonical_id, m.rn, e.id, e.ja, e."sortOrder"
    FROM "_vocab_merge" m
    JOIN "VocabularyExample" e ON e."vocabularyId" = m.id
    WHERE m.id <> m.canonical_id
      AND NOT EXISTS (
        SELECT 1 FROM "VocabularyExample" ce
        WHERE ce."vocabularyId" = m.canonical_id AND ce.ja = e.ja
      )
    ORDER BY m.canonical_id, e.ja, m.rn, e."sortOrder"
  LOOP
    SELECT COALESCE(MAX("sortOrder"), -1) + 1 INTO next_order
    FROM "VocabularyExample"
    WHERE "vocabularyId" = r.canonical_id;

    UPDATE "VocabularyExample"
    SET "vocabularyId" = r.canonical_id, "sortOrder" = next_order
    WHERE id = r.id;
  END LOOP;
END $$;

-- Chuyển lịch sử / liên kết kanji sang bản chuẩn để không mất dữ liệu.
UPDATE "KanjiVocab" k
SET "vocabularyId" = m.canonical_id
FROM "_vocab_merge" m
WHERE k."vocabularyId" = m.id AND m.id <> m.canonical_id;

UPDATE "DictationAttempt" d
SET "vocabId" = m.canonical_id
FROM "_vocab_merge" m
WHERE d."vocabId" = m.id AND m.id <> m.canonical_id;

INSERT INTO "VocabularyKanjiLink" ("vocabularyId", "kanjiEntryId", "createdAt")
SELECT DISTINCT m.canonical_id, l."kanjiEntryId", l."createdAt"
FROM "VocabularyKanjiLink" l
JOIN "_vocab_merge" m ON l."vocabularyId" = m.id
WHERE m.id <> m.canonical_id
ON CONFLICT ("vocabularyId", "kanjiEntryId") DO NOTHING;

DELETE FROM "VocabularyKanjiLink" l
USING "_vocab_merge" m
WHERE l."vocabularyId" = m.id AND m.id <> m.canonical_id;

-- Chuyển các vị trí bài học sang bản chuẩn; nếu bản chuẩn đã có trong cùng bài thì giữ bản chuẩn.
INSERT INTO "VocabularyPlacement" ("lessonId", "vocabularyId", "sortOrder", "createdAt", "updatedAt")
SELECT p."lessonId", m.canonical_id, p."sortOrder", p."createdAt", p."updatedAt"
FROM "VocabularyPlacement" p
JOIN "_vocab_merge" m ON p."vocabularyId" = m.id
WHERE m.id <> m.canonical_id
ON CONFLICT ("lessonId", "vocabularyId") DO NOTHING;

DELETE FROM "VocabularyPlacement" p
USING "_vocab_merge" m
WHERE p."vocabularyId" = m.id AND m.id <> m.canonical_id;

-- Chuyển lịch sử học ML sang bản từ chuẩn.
UPDATE "MlStudyEvent" e
SET "vocabularyId" = m.canonical_id
FROM "_vocab_merge" m
WHERE e."vocabularyId" = m.id AND m.id <> m.canonical_id;

-- Chuyển thẻ SRS sang bản từ chuẩn; nếu người học đã có thẻ cho bản chuẩn thì gộp tiến độ.
CREATE TEMP TABLE "_srs_final" AS
SELECT
  c.id,
  c."userId",
  c."contentType",
  COALESCE(m.canonical_id, c."contentId") AS target_content_id,
  (m.id IS NOT NULL AND m.id <> m.canonical_id) AS remapped,
  c."easeFactor",
  c.interval,
  c.repetitions,
  c."nextReviewAt",
  c."lastReviewedAt",
  c."correctCount",
  c."wrongCount",
  c."reviewStreak",
  c.mastered,
  c."createdAt",
  c."updatedAt"
FROM "SrsCard" c
LEFT JOIN "_vocab_merge" m
  ON c."contentType" = 'VOCABULARY' AND m.id = c."contentId";

CREATE TEMP TABLE "_srs_grouped" AS
SELECT
  "userId",
  "contentType",
  target_content_id,
  MIN(id) AS keep_id,
  (SUM("correctCount"))::int AS "correctCount",
  (SUM("wrongCount"))::int AS "wrongCount",
  MAX("reviewStreak") AS "reviewStreak",
  BOOL_OR(mastered) AS mastered,
  MAX(interval) AS interval,
  MAX(repetitions) AS repetitions,
  MAX("easeFactor") AS "easeFactor",
  MAX("lastReviewedAt") AS "lastReviewedAt",
  MIN("nextReviewAt") FILTER (WHERE "nextReviewAt" IS NOT NULL) AS "nextReviewAt",
  MIN("createdAt") AS "createdAt",
  MAX("updatedAt") AS "updatedAt"
FROM "_srs_final"
GROUP BY "userId", "contentType", target_content_id
HAVING COUNT(*) > 1 OR BOOL_OR(remapped);

-- Xóa các thẻ trùng trước rồi mới đổi contentId của thẻ giữ lại (tránh đụng unique key).
DELETE FROM "SrsCard" c
USING "_srs_final" f, "_srs_grouped" g
WHERE c.id = f.id
  AND f."userId" = g."userId"
  AND f."contentType" = g."contentType"
  AND f.target_content_id = g.target_content_id
  AND c.id <> g.keep_id;

UPDATE "SrsCard" c
SET
  "contentId" = g.target_content_id,
  "correctCount" = g."correctCount",
  "wrongCount" = g."wrongCount",
  "reviewStreak" = g."reviewStreak",
  mastered = g.mastered,
  interval = g.interval,
  repetitions = g.repetitions,
  "easeFactor" = g."easeFactor",
  "lastReviewedAt" = g."lastReviewedAt",
  "nextReviewAt" = g."nextReviewAt"
FROM "_srs_grouped" g
WHERE c.id = g.keep_id;

DROP TABLE "_srs_grouped";
DROP TABLE "_srs_final";

-- Xóa các dòng từ trùng (các bảng con còn lại tự cascade).
DELETE FROM "Vocabulary" v
USING "_vocab_merge" m
WHERE v.id = m.id AND m.id <> m.canonical_id;

DROP TABLE "_vocab_merge";
