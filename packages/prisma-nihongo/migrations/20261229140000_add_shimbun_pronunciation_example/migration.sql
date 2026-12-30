INSERT INTO "PronunciationRuleExample"
  ("sectionId", "japanese", "romaji", "meaning", "note", "sortOrder")
SELECT
  section.id,
  'しんぶん',
  'shim-bun',
  'báo',
  '[m] trước B',
  12
FROM "PronunciationRuleSection" AS section
WHERE section.slug = 'n-assimilation'
  AND NOT EXISTS (
    SELECT 1
    FROM "PronunciationRuleExample" AS example
    WHERE example."sectionId" = section.id
      AND example."japanese" = 'しんぶん'
  );
