BEGIN;

-- Предварительная проверка: эта миграция рассчитана на точную схему после
-- 20260818_add_book_user_id. При расхождении останавливаемся до любых DDL.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'Book_user_id_fkey' AND conrelid = '"Book"'::regclass
  ) THEN
    RAISE EXCEPTION 'shared_books: ожидается FK Book_user_id_fkey';
  END IF;
  IF to_regclass('public.books_catalog_ext_key') IS NULL
     OR to_regclass('public.books_user_ext_key') IS NULL THEN
    RAISE EXCEPTION 'shared_books: ожидаются индексы books_catalog_ext_key и books_user_ext_key';
  END IF;
END $$;

ALTER TABLE "Book"
  ADD COLUMN "created_by_id" INTEGER,
  ADD COLUMN "legacy_external_copy" BOOLEAN NOT NULL DEFAULT FALSE,
  DROP CONSTRAINT "Book_user_id_fkey",
  ADD CONSTRAINT "Book_user_id_fkey" FOREIGN KEY ("user_id")
    REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "Book_created_by_id_fkey" FOREIGN KEY ("created_by_id")
    REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "Book" SET "created_by_id" = "user_id" WHERE "user_id" IS NOT NULL;
CREATE INDEX "Book_created_by_id_idx" ON "Book"("created_by_id");

-- Сохраняем исторические копии и все связи. Обнуление user_id при удалении
-- аккаунта не меняет принадлежность записи к уникальному индексу.
WITH ranked AS (
  SELECT id, row_number() OVER (
    PARTITION BY source, "externalId"
    ORDER BY (status = 'published') DESC, (user_id IS NULL) DESC, created_at, id
  ) AS position
  FROM "Book"
  WHERE "mergedIntoId" IS NULL AND source IS NOT NULL AND "externalId" IS NOT NULL
)
UPDATE "Book" b SET legacy_external_copy = TRUE
FROM ranked r WHERE b.id = r.id AND r.position > 1;

-- Защита от ошибки в ранжировании: новый индекс не должен обнаружить
-- необработанные активные дубли. При нарушении вся транзакция откатывается.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Book"
    WHERE "mergedIntoId" IS NULL AND source IS NOT NULL
      AND "externalId" IS NOT NULL AND NOT legacy_external_copy
    GROUP BY source, "externalId"
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'shared_books: найдены необработанные активные внешние дубли';
  END IF;
END $$;

DROP INDEX "books_catalog_ext_key";
DROP INDEX "books_user_ext_key";
CREATE UNIQUE INDEX "books_active_ext_key" ON "Book"(source, "externalId")
  WHERE "mergedIntoId" IS NULL AND NOT legacy_external_copy;

CREATE TABLE "book_edition_matches" (
  "book_id" INTEGER PRIMARY KEY REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "source" "BookSource" NOT NULL,
  "external_id" TEXT NOT NULL
);
CREATE INDEX "book_edition_matches_source_external_id_idx" ON "book_edition_matches"(source, external_id);

COMMIT;
