-- CreateTable
CREATE TABLE "book_reading_votes" (
    "id" SERIAL NOT NULL,
    "book_id" INTEGER NOT NULL,
    "source_key" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "user_id" INTEGER,
    "guest_token" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "book_reading_votes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "book_reading_votes_book_id_source_key_key" ON "book_reading_votes"("book_id", "source_key");

-- CreateIndex
CREATE INDEX "book_reading_votes_book_id_bucket_idx" ON "book_reading_votes"("book_id", "bucket");

-- CreateIndex
CREATE INDEX "book_reading_votes_user_id_idx" ON "book_reading_votes"("user_id");

-- AddForeignKey
ALTER TABLE "book_reading_votes" ADD CONSTRAINT "book_reading_votes_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_reading_votes" ADD CONSTRAINT "book_reading_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
