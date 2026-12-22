ALTER TABLE "User" ADD COLUMN "livelib_username" VARCHAR(64);

CREATE TABLE "livelib_imports" (
  "id" SERIAL NOT NULL,
  "user_id" INTEGER NOT NULL,
  "username" VARCHAR(64) NOT NULL,
  "books_count" INTEGER NOT NULL,
  "read_count" INTEGER NOT NULL,
  "wish_count" INTEGER NOT NULL,
  "pages_fetched" INTEGER NOT NULL,
  "truncated" BOOLEAN NOT NULL DEFAULT false,
  "duration_ms" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "livelib_imports_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "livelib_imports_user_id_created_at_idx" ON "livelib_imports"("user_id", "created_at");

ALTER TABLE "livelib_imports" ADD CONSTRAINT "livelib_imports_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
