-- CreateEnum
CREATE TYPE "SeriesRole" AS ENUM ('main', 'prequel');

-- AlterTable
ALTER TABLE "Book" ADD COLUMN "series_role" "SeriesRole" NOT NULL DEFAULT 'main';
