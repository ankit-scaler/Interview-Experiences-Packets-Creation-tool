-- AlterEnum
ALTER TYPE "AdminAction" ADD VALUE 'PROGRAM_BLENDED';

-- AlterTable
ALTER TABLE "Packet" ADD COLUMN "extraTracks" "Track"[] DEFAULT ARRAY[]::"Track"[];
ALTER TABLE "Packet" ADD COLUMN "extraWatermarks" JSONB NOT NULL DEFAULT '{}';
