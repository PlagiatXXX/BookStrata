-- Внешние оценки книги (спека §3.3): [{ platform, score, scale, votes }].
-- Хранятся исходные данные площадок; взвешенный балл 0–10 считается на чтении.
ALTER TABLE "Book" ADD COLUMN "external_ratings" JSONB;
