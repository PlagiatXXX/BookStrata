CREATE TABLE "book_reading_sessions" (
    "id" SERIAL NOT NULL,
    "book_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "current_page" INTEGER,
    "rating" DOUBLE PRECISION,
    "client_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "book_reading_sessions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "book_reading_sessions_book_id_user_id_started_at_idx"
ON "book_reading_sessions"("book_id", "user_id", "started_at");

CREATE UNIQUE INDEX "book_reading_sessions_book_id_user_id_client_id_key"
ON "book_reading_sessions"("book_id", "user_id", "client_id");

ALTER TABLE "book_reading_sessions"
ADD CONSTRAINT "book_reading_sessions_book_id_user_id_fkey"
FOREIGN KEY ("book_id", "user_id")
REFERENCES "book_statuses"("bookId", "userId")
ON DELETE CASCADE ON UPDATE CASCADE;
