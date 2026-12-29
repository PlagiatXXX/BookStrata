CREATE TYPE "RegistryConfidence" AS ENUM ('high', 'medium', 'low');
CREATE TYPE "RegistryDecision" AS ENUM ('pending', 'confirmed', 'dismissed');

CREATE TABLE "RegistryRecord" (
    "number" INTEGER PRIMARY KEY,
    "material" TEXT NOT NULL
);

CREATE TABLE "RegistryMatch" (
    "id" SERIAL PRIMARY KEY,
    "bookId" INTEGER NOT NULL REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "number" INTEGER NOT NULL REFERENCES "RegistryRecord"("number") ON DELETE CASCADE ON UPDATE CASCADE,
    "fingerprint" TEXT NOT NULL,
    "confidence" "RegistryConfidence" NOT NULL,
    "reason" TEXT NOT NULL,
    "decision" "RegistryDecision" NOT NULL DEFAULT 'pending',
    "version" INTEGER NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX "RegistryMatch_bookId_number_key" ON "RegistryMatch"("bookId", "number");
CREATE INDEX "RegistryMatch_number_idx" ON "RegistryMatch"("number");
CREATE INDEX "RegistryMatch_decision_confidence_id_idx" ON "RegistryMatch"("decision", "confidence", "id");

CREATE TABLE "RegistryImport" (
    "id" SERIAL PRIMARY KEY,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "active" INTEGER NOT NULL,
    "added" INTEGER NOT NULL,
    "changed" INTEGER NOT NULL,
    "removed" INTEGER NOT NULL,
    "checked" INTEGER NOT NULL,
    "newMatches" INTEGER NOT NULL
);

CREATE TABLE "RegistryPending" (
    "bookId" INTEGER PRIMARY KEY REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE FUNCTION enqueue_registry_book() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND (OLD.title, OLD.author, OLD."mergedIntoId")
        IS NOT DISTINCT FROM (NEW.title, NEW.author, NEW."mergedIntoId") THEN
        RETURN NEW;
    END IF;
    -- DO UPDATE синхронизируется с удалением задачи обработчиком в другой транзакции.
    INSERT INTO "RegistryPending" ("bookId") VALUES (NEW.id)
        ON CONFLICT ("bookId") DO UPDATE SET "bookId" = EXCLUDED."bookId";
    RETURN NEW;
END;
$$;

CREATE TRIGGER registry_book_change
AFTER INSERT OR UPDATE OF title, author, "mergedIntoId" ON "Book"
FOR EACH ROW EXECUTE FUNCTION enqueue_registry_book();
