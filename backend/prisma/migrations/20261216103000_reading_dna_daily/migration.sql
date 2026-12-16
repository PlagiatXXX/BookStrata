-- AlterTable
ALTER TABLE "reading_dna" ADD COLUMN     "profile_version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "reading_dna_daily_state" (
    "id" SERIAL NOT NULL,
    "dna_id" INTEGER NOT NULL,
    "current_template_id" TEXT,
    "last_option_index" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "profile_version" INTEGER NOT NULL,
    "issued_count" INTEGER NOT NULL DEFAULT 0,
    "last_answer_local_date" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reading_dna_daily_state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reading_dna_daily_answers" (
    "id" SERIAL NOT NULL,
    "dna_id" INTEGER NOT NULL,
    "profile_version" INTEGER NOT NULL,
    "template_id" TEXT NOT NULL,
    "selected_option_index" INTEGER NOT NULL,
    "signals" JSONB NOT NULL,
    "local_date" TEXT NOT NULL,
    "answered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reading_dna_daily_answers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reading_dna_daily_state_dna_id_key" ON "reading_dna_daily_state"("dna_id");

-- CreateIndex
CREATE INDEX "reading_dna_daily_answers_dna_id_profile_version_idx" ON "reading_dna_daily_answers"("dna_id", "profile_version");

-- CreateIndex
CREATE UNIQUE INDEX "reading_dna_daily_answers_dna_id_profile_version_local_date_key" ON "reading_dna_daily_answers"("dna_id", "profile_version", "local_date");

-- AddForeignKey
ALTER TABLE "reading_dna_daily_state" ADD CONSTRAINT "reading_dna_daily_state_dna_id_fkey" FOREIGN KEY ("dna_id") REFERENCES "reading_dna"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_dna_daily_answers" ADD CONSTRAINT "reading_dna_daily_answers_dna_id_fkey" FOREIGN KEY ("dna_id") REFERENCES "reading_dna"("id") ON DELETE CASCADE ON UPDATE CASCADE;

