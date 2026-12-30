-- Gom các bài "Từ vựng bổ sung" còn dưới 30 từ vào bài cùng chủ đề / nhóm chủ đề,
-- để danh sách từ vựng bổ sung không còn bài quá nhỏ.
-- Từ, ví dụ, lịch sử SRS và liên kết kanji giữ nguyên theo Vocabulary id; chỉ chuyển
-- placement, bài tập và bài chuẩn (Vocabulary.lessonId) sang bài đích.

CREATE TEMP TABLE "_supp_target" (
  target_no   INTEGER PRIMARY KEY,
  new_title   TEXT NOT NULL,
  new_desc    TEXT NOT NULL
);

INSERT INTO "_supp_target" (target_no, new_title, new_desc) VALUES
  (54031, 'N4 · Từ vựng bổ sung · Cảm xúc & tính cách', 'Gộp các phần (1/2) và (2/2) của chủ đề Cảm xúc & tính cách.'),
  (53021, 'N3 · Từ vựng bổ sung · Cơ thể & sức khỏe', 'Gộp các phần (1/2) và (2/2) của chủ đề Cơ thể & sức khỏe.'),
  (53031, 'N3 · Từ vựng bổ sung · Cảm xúc & tính cách', 'Gộp các phần (1/2) và (2/2) của chủ đề Cảm xúc & tính cách.'),
  (53101, 'N3 · Từ vựng bổ sung · Đi lại & nơi chốn', 'Gộp các phần (1/2) và (2/2) của chủ đề Đi lại & nơi chốn.'),
  (53111, 'N3 · Từ vựng bổ sung · Thiên nhiên & thời tiết', 'Gộp các phần (1/2) và (2/2) của chủ đề Thiên nhiên & thời tiết.'),
  (53191, 'N3 · Từ vựng bổ sung · Phó từ & từ nối', 'Gộp các phần (1/2) và (2/2) của chủ đề Phó từ & từ nối.'),
  (52011, 'N2 · Từ vựng bổ sung · Con người & quan hệ', 'Gộp các phần (1/2) và (2/2) của chủ đề Con người & quan hệ.'),
  (52041, 'N2 · Từ vựng bổ sung · Suy nghĩ & giao tiếp', 'Gộp các phần (1/2) và (2/2) của chủ đề Suy nghĩ & giao tiếp.'),
  (52181, 'N2 · Từ vựng bổ sung · Khái niệm trừu tượng', 'Gộp các phần (1/2) và (2/2) của chủ đề Khái niệm trừu tượng.'),
  (51131, 'N1 · Từ vựng bổ sung · Số lượng & mức độ', 'Gộp các phần (1/2) và (2/2) của chủ đề Số lượng & mức độ.'),

  -- N5: gom các chủ đề nhỏ thành 3 bài, mỗi bài >= 30 từ.
  (55011, 'N5 · Từ vựng bổ sung · Con người, cơ thể & nhà cửa', 'Gộp từ: Con người & quan hệ; Cơ thể & sức khỏe; Nhà cửa & sinh hoạt.'),
  (55091, 'N5 · Từ vựng bổ sung · Ăn uống, thiên nhiên & trạng thái', 'Gộp từ: Ăn uống; Thiên nhiên & thời tiết; Trạng thái & tính chất.'),
  (55131, 'N5 · Từ vựng bổ sung · Số lượng, hành động & phó từ', 'Gộp từ: Số lượng & mức độ; Hành động & thay đổi; Phó từ & từ nối.'),

  -- N4: gom các chủ đề nhỏ thành 4 bài, mỗi bài >= 30 từ.
  (54011, 'N4 · Từ vựng bổ sung · Con người & cơ thể', 'Gộp từ: Con người & quan hệ; Cơ thể & sức khỏe.'),
  (54041, 'N4 · Từ vựng bổ sung · Suy nghĩ, công việc & học tập', 'Gộp từ: Suy nghĩ & giao tiếp; Công việc & kinh tế; Học tập & khoa học.'),
  (54091, 'N4 · Từ vựng bổ sung · Ăn uống, đi lại & thiên nhiên', 'Gộp từ: Ăn uống; Đi lại & nơi chốn; Thiên nhiên & thời tiết.'),
  (54121, 'N4 · Từ vựng bổ sung · Thời gian, số lượng, công nghệ & khái niệm', 'Gộp từ: Thời gian; Số lượng & mức độ; Công nghệ & truyền thông; Khái niệm trừu tượng; Chủ đề khác.'),

  -- N3: gom các chủ đề nhỏ còn lại thành 2 bài, mỗi bài >= 30 từ.
  (53081, 'N3 · Từ vựng bổ sung · Nhà cửa, ăn uống & sinh hoạt', 'Gộp từ: Nhà cửa & sinh hoạt; Ăn uống.'),
  (53131, 'N3 · Từ vựng bổ sung · Số lượng, mức độ & công nghệ', 'Gộp từ: Số lượng & mức độ; Công nghệ & truyền thông.'),

  -- N1: gom 3 chủ đề nhỏ còn lại thành 1 bài >= 30 từ.
  (51091, 'N1 · Từ vựng bổ sung · Ăn uống, từ ngoại lai & văn chương', 'Gộp từ: Ăn uống; Từ ngoại lai; Văn chương & ngôn ngữ.');

CREATE TEMP TABLE "_supp_src" (
  source_no INTEGER PRIMARY KEY,
  target_no INTEGER NOT NULL REFERENCES "_supp_target"(target_no)
);

INSERT INTO "_supp_src" (source_no, target_no) VALUES
  (54032, 54031),
  (53022, 53021),
  (53032, 53031),
  (53102, 53101),
  (53112, 53111),
  (53192, 53191),
  (52012, 52011),
  (52042, 52041),
  (52182, 52181),
  (51132, 51131),

  (55021, 55011), (55081, 55011),
  (55111, 55091), (55151, 55091),
  (55141, 55131), (55191, 55131),

  (54021, 54011),
  (54051, 54041), (54061, 54041),
  (54101, 54091), (54111, 54091),
  (54131, 54121), (54171, 54121), (54181, 54121), (54201, 54121),

  (53091, 53081),
  (53171, 53131),

  (51241, 51091), (51251, 51091);

CREATE TEMP TABLE "_supp_lesson_map" AS
SELECT
  t.id AS target_id,
  s.id AS source_id,
  s."lessonNumber" AS source_no
FROM "_supp_src" m
JOIN "_supp_target" tt ON tt.target_no = m.target_no
JOIN "Lesson" t ON t."lessonNumber" = m.target_no
JOIN "Lesson" s ON s."lessonNumber" = m.source_no;

-- Chỉ chạy phần gom nếu các bài nguồn còn tồn tại (DB mới chưa seed sẽ không có gì để làm).
CREATE TEMP TABLE "_supp_vocab_ids" AS
SELECT DISTINCT vp."vocabularyId"
FROM "VocabularyPlacement" vp
WHERE vp."lessonId" IN (
  SELECT target_id FROM "_supp_lesson_map"
  UNION
  SELECT source_id FROM "_supp_lesson_map"
);

-- Thứ tự placement sau khi gom: giữ thứ tự bài đích trước, rồi nối các bài nguồn
-- theo lessonNumber và sortOrder cũ.
CREATE TEMP TABLE "_supp_new_order" AS
SELECT
  vp.id,
  m.target_id,
  row_number() OVER (
    PARTITION BY m.target_id
    ORDER BY m.is_source, m.source_no NULLS FIRST, vp."sortOrder", vp.id
  ) - 1 AS new_sort
FROM "VocabularyPlacement" vp
JOIN (
  SELECT lm.target_id, lm.source_id AS lesson_id, 0 AS is_source, NULL::integer AS source_no
  FROM "_supp_lesson_map" lm
  GROUP BY lm.target_id, lm.source_id
  UNION ALL
  SELECT lm.target_id, lm.source_id, 1, lm.source_no
  FROM "_supp_lesson_map" lm
) m ON m.lesson_id = vp."lessonId";

-- Nếu một từ đã có ở bài đích thì bỏ placement trùng ở bài nguồn trước khi chuyển.
DELETE FROM "VocabularyPlacement" sp
USING "_supp_lesson_map" lm, "VocabularyPlacement" tp
WHERE sp."lessonId" = lm.source_id
  AND tp."lessonId" = lm.target_id
  AND tp."vocabularyId" = sp."vocabularyId";

UPDATE "VocabularyPlacement" vp
SET "lessonId" = lm.target_id,
    "updatedAt" = CURRENT_TIMESTAMP
FROM "_supp_lesson_map" lm
WHERE vp."lessonId" = lm.source_id;

UPDATE "VocabularyPlacement" vp
SET "sortOrder" = no.new_sort,
    "updatedAt" = CURRENT_TIMESTAMP
FROM "_supp_new_order" no
WHERE vp.id = no.id;

-- Gom bài tập (nếu có) sang bài đích, giữ thứ tự: bài đích trước rồi bài nguồn.
CREATE TEMP TABLE "_supp_ex_order" AS
SELECT
  e.id,
  m.target_id,
  row_number() OVER (
    PARTITION BY m.target_id
    ORDER BY m.is_source, m.source_no NULLS FIRST, e."sortOrder", e.id
  ) - 1 AS new_sort
FROM "Exercise" e
JOIN (
  SELECT lm.target_id, lm.target_id AS lesson_id, 0 AS is_source, NULL::integer AS source_no
  FROM "_supp_lesson_map" lm
  GROUP BY lm.target_id
  UNION ALL
  SELECT lm.target_id, lm.source_id, 1, lm.source_no
  FROM "_supp_lesson_map" lm
) m ON m.lesson_id = e."lessonId";

UPDATE "Exercise" e
SET "lessonId" = lm.target_id,
    "updatedAt" = CURRENT_TIMESTAMP
FROM "_supp_lesson_map" lm
WHERE e."lessonId" = lm.source_id;

UPDATE "Exercise" e
SET "sortOrder" = eo.new_sort,
    "updatedAt" = CURRENT_TIMESTAMP
FROM "_supp_ex_order" eo
WHERE e.id = eo.id;

-- Cập nhật tiêu đề / mô tả bài đích.
UPDATE "Lesson" l
SET title = tt.new_title,
    description = tt.new_desc,
    "updatedAt" = CURRENT_TIMESTAMP
FROM "_supp_target" tt
WHERE l."lessonNumber" = tt.target_no;

-- Tính lại bài chuẩn (Vocabulary.lessonId / sortOrder) theo đúng thứ tự ưu tiên sách.
WITH ranked AS (
  SELECT
    vp."vocabularyId",
    vp."lessonId",
    vp."sortOrder",
    row_number() OVER (
      PARTITION BY vp."vocabularyId"
      ORDER BY
        CASE l.textbook
          WHEN 'MINNA' THEN 0
          WHEN 'KLL' THEN 1
          WHEN 'SOUMATOME' THEN 3
          WHEN 'SHINKANZEN' THEN 4
          WHEN 'TRY' THEN 5
          ELSE 2
        END,
        l."lessonNumber",
        vp."sortOrder",
        vp.id
    ) AS rn
  FROM "VocabularyPlacement" vp
  JOIN "Lesson" l ON l.id = vp."lessonId"
  WHERE vp."vocabularyId" IN (SELECT "vocabularyId" FROM "_supp_vocab_ids")
)
UPDATE "Vocabulary" v
SET "lessonId" = r."lessonId",
    "sortOrder" = r."sortOrder",
    "updatedAt" = CURRENT_TIMESTAMP
FROM ranked r
WHERE v.id = r."vocabularyId"
  AND r.rn = 1
  AND (v."lessonId" IS DISTINCT FROM r."lessonId"
       OR v."sortOrder" IS DISTINCT FROM r."sortOrder");

-- Xóa các bài nguồn sau khi đã chuyển hết vocab / placement / exercise / canonical.
DELETE FROM "Lesson" l
USING "_supp_src" s
WHERE l."lessonNumber" = s.source_no;
