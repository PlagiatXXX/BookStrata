-- AlterTable
ALTER TABLE "book_statuses" ADD COLUMN "sort_order" INTEGER;

-- Backfill: глобальный порядок полки пользователя (created_at asc).
-- sort_order единый для всех статусов: порядок внутри статуса — относительный.
UPDATE "book_statuses" bs
SET "sort_order" = sub.rn - 1
FROM (
    SELECT id,
           ROW_NUMBER() OVER (PARTITION BY "userId" ORDER BY created_at, id) AS rn
    FROM "book_statuses"
) sub
WHERE bs.id = sub.id;
