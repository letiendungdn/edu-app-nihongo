INSERT INTO "VocabAnalysisToken"
    ("surface", "kind", "reading", "romaji", "gloss", "pos", "detail", "sortOrder")
VALUES
    ('か', 'particle', 'か', 'ka', 'Trợ từ nghi vấn đặt cuối câu để tạo câu hỏi.', 'Trợ từ nghi vấn', 'Sentence-final question particle.', 16)
ON CONFLICT ("surface") DO UPDATE SET
    "kind" = EXCLUDED."kind",
    "reading" = EXCLUDED."reading",
    "romaji" = EXCLUDED."romaji",
    "gloss" = EXCLUDED."gloss",
    "pos" = EXCLUDED."pos",
    "detail" = EXCLUDED."detail",
    "sortOrder" = EXCLUDED."sortOrder";
