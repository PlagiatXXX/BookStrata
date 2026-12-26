CREATE TABLE "book_editorial_drafts" (
    "book_id" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "schema_version" INTEGER NOT NULL,
    "base_publication_version" INTEGER,
    "payload" JSONB NOT NULL,
    "cover_keys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updated_by_id" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "book_editorial_drafts_pkey" PRIMARY KEY ("book_id")
);

CREATE TABLE "book_editorial_publications" (
    "book_id" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "schema_version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "cover_keys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "published_by_id" INTEGER,
    "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "book_editorial_publications_pkey" PRIMARY KEY ("book_id","version")
);

CREATE INDEX "book_editorial_drafts_cover_keys_idx" ON "book_editorial_drafts" USING GIN ("cover_keys");
CREATE INDEX "book_editorial_publications_cover_keys_idx" ON "book_editorial_publications" USING GIN ("cover_keys");

ALTER TABLE "book_editorial_drafts" ADD CONSTRAINT "book_editorial_drafts_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "Book"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "book_editorial_drafts" ADD CONSTRAINT "book_editorial_drafts_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "book_editorial_drafts" ADD CONSTRAINT "book_editorial_drafts_book_id_base_publication_version_fkey" FOREIGN KEY ("book_id", "base_publication_version") REFERENCES "book_editorial_publications"("book_id", "version") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "book_editorial_publications" ADD CONSTRAINT "book_editorial_publications_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "Book"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "book_editorial_publications" ADD CONSTRAINT "book_editorial_publications_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
