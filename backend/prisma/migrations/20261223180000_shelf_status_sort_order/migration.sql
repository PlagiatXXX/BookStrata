-- Продольный порядок внутри вкладки статуса (независим от глобального sort_order)
ALTER TABLE "book_statuses" ADD COLUMN "status_sort_order" INTEGER;

-- Backfill: сохраняем текущий видимый порядок внутри каждого (userId, status)
UPDATE "book_statuses" bs
SET "status_sort_order" = sub.rn - 1
FROM (
    SELECT id,
           ROW_NUMBER() OVER (
               PARTITION BY "userId", status
               ORDER BY sort_order NULLS LAST, created_at, id
           ) AS rn
    FROM "book_statuses"
) sub
WHERE bs.id = sub.id;
