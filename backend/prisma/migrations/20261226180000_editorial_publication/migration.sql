ALTER TABLE "Book" ADD COLUMN "editorial_info" JSONB,
    ADD COLUMN "search_titles" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "book_characters" ADD COLUMN "display_name" TEXT,
    ADD COLUMN "public_aliases" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "book_authors" (
    "book_id" INTEGER NOT NULL,
    "author_id" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    CONSTRAINT "book_authors_pkey" PRIMARY KEY ("book_id", "author_id"),
    CONSTRAINT "book_authors_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "book_authors_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "authors"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "book_authors_author_id_idx" ON "book_authors"("author_id");
CREATE UNIQUE INDEX "book_authors_book_id_position_key" ON "book_authors"("book_id", "position");
ALTER TABLE "book_editorial_publications" ADD COLUMN "replaced_draft" JSONB;

