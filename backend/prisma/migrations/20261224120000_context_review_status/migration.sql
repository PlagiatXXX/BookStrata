-- Заключение итогового ревью рубрики «За страницами книги» (этап 3):
-- ready | attention_needed | fix_required | unverified. NULL — ревью не проводилось.
ALTER TABLE "Book" ADD COLUMN "context_review_conclusion" TEXT;
ALTER TABLE "Book" ADD COLUMN "context_reviewed_at" TIMESTAMP(3);
