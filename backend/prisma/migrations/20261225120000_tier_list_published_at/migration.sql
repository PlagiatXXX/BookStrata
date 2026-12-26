-- Дата публикации тир-листа (спека §9): публичные списки на странице книги
-- сортируются от свежих к старым. Для уже опубликованных списков берём
-- дату последнего изменения как ближайший известный момент публикации.
ALTER TABLE "tier_lists" ADD COLUMN "published_at" TIMESTAMP(3);

UPDATE "tier_lists"
SET "published_at" = COALESCE("updated_at", "created_at")
WHERE "is_public" = true;

CREATE INDEX "tier_lists_is_public_published_at_idx" ON "tier_lists"("is_public", "published_at");
