CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE "JmdictEntry" (
  "entSeq" INTEGER NOT NULL,
  "writtenForms" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "readingForms" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "entryData" JSONB NOT NULL,
  "searchText" TEXT NOT NULL,
  CONSTRAINT "JmdictEntry_pkey" PRIMARY KEY ("entSeq")
);

CREATE INDEX "JmdictEntry_writtenForms_idx"
  ON "JmdictEntry" USING GIN ("writtenForms");

CREATE INDEX "JmdictEntry_readingForms_idx"
  ON "JmdictEntry" USING GIN ("readingForms");

CREATE INDEX "JmdictEntry_searchText_idx"
  ON "JmdictEntry" USING GIN ("searchText" gin_trgm_ops);
