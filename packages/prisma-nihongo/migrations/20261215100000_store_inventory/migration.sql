ALTER TABLE "DigitalProduct"
ADD COLUMN "stockQuantity" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "stockVersion" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "StoreOrderItem"
ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "DigitalProduct"
ADD CONSTRAINT "DigitalProduct_stockQuantity_nonnegative" CHECK ("stockQuantity" >= 0),
ADD CONSTRAINT "DigitalProduct_stockVersion_nonnegative" CHECK ("stockVersion" >= 0);

ALTER TABLE "StoreOrderItem"
ADD CONSTRAINT "StoreOrderItem_quantity_positive" CHECK ("quantity" > 0);

UPDATE "DigitalProduct"
SET "active" = false, "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" IN ('demo-kana-starter', 'demo-n5-vocab');

INSERT INTO "DigitalProduct" (
  "slug",
  "kind",
  "title",
  "description",
  "priceUsdCents",
  "stockQuantity",
  "stockVersion",
  "accessUrl",
  "active",
  "createdAt",
  "updatedAt"
)
SELECT
  'jlpt-' || lower(level) || '-' || skill,
  'EBOOK'::"DigitalProductKind",
  'JLPT ' || level || ' — ' || label,
  'Bộ học liệu thực hành ' || label || ' cấp ' || level ||
    '. Sản phẩm demo để luyện checkout, tồn kho và xử lý thanh toán Stripe test; không phải ấn phẩm thương mại.',
  299,
  5,
  0,
  access_url,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM (
  VALUES
    ('N5', 'tuvung', 'Từ vựng', '/vocab?level=N5'),
    ('N5', 'kanji', 'Kanji', '/kanji?level=N5'),
    ('N5', 'nguphap', 'Ngữ pháp', '/grammar?level=N5'),
    ('N5', 'doc', 'Đọc hiểu', '/reading?level=N5'),
    ('N5', 'nghe', 'Nghe hiểu', '/listening-types?level=N5'),
    ('N5', 'dethi', 'Đề thi thử', '/mock-exam/N5'),
    ('N4', 'tuvung', 'Từ vựng', '/vocab?level=N4'),
    ('N4', 'kanji', 'Kanji', '/kanji?level=N4'),
    ('N4', 'nguphap', 'Ngữ pháp', '/grammar?level=N4'),
    ('N4', 'doc', 'Đọc hiểu', '/reading?level=N4'),
    ('N4', 'nghe', 'Nghe hiểu', '/listening-types?level=N4'),
    ('N4', 'dethi', 'Đề thi thử', '/mock-exam/N4'),
    ('N3', 'tuvung', 'Từ vựng', '/vocab?level=N3'),
    ('N3', 'kanji', 'Kanji', '/kanji?level=N3'),
    ('N3', 'nguphap', 'Ngữ pháp', '/grammar?level=N3'),
    ('N3', 'doc', 'Đọc hiểu', '/reading?level=N3'),
    ('N3', 'nghe', 'Nghe hiểu', '/listening-types?level=N3'),
    ('N3', 'dethi', 'Đề thi thử', '/mock-exam/N3'),
    ('N2', 'tuvung', 'Từ vựng', '/vocab?level=N2'),
    ('N2', 'kanji', 'Kanji', '/kanji?level=N2'),
    ('N2', 'nguphap', 'Ngữ pháp', '/grammar?level=N2'),
    ('N2', 'doc', 'Đọc hiểu', '/reading?level=N2'),
    ('N2', 'nghe', 'Nghe hiểu', '/listening-types?level=N2'),
    ('N2', 'dethi', 'Đề thi thử', '/mock-exam/N2'),
    ('N1', 'tuvung', 'Từ vựng', '/vocab?level=N1'),
    ('N1', 'kanji', 'Kanji', '/kanji?level=N1'),
    ('N1', 'nguphap', 'Ngữ pháp', '/grammar?level=N1'),
    ('N1', 'doc', 'Đọc hiểu', '/reading?level=N1'),
    ('N1', 'nghe', 'Nghe hiểu', '/listening-types?level=N1'),
    ('N1', 'dethi', 'Đề thi thử', '/mock-exam/N1')
) AS catalog(level, skill, label, access_url)
ON CONFLICT ("slug") DO NOTHING;
