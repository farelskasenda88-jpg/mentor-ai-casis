-- CreateEnum
CREATE TYPE "Subject" AS ENUM ('AKADEMIK', 'PSIKOTES', 'JASMANI', 'TAMBAHAN');

-- CreateEnum
CREATE TYPE "SessionKind" AS ENUM ('MATERI', 'TRYOUT', 'PEMBAHASAN');

-- CreateEnum
CREATE TYPE "ClassMode" AS ENUM ('ANGKATAN', 'MANDIRI');

-- CreateEnum
CREATE TYPE "ClassLevel" AS ENUM ('C', 'A', 'B');

-- CreateEnum
CREATE TYPE "DeliveryMode" AS ENUM ('ONLINE', 'HYBRID', 'TATAP_MUKA');

-- AlterTable
ALTER TABLE "Enrollment" ADD COLUMN     "accessUntil" DATE,
ADD COLUMN     "classGroupId" TEXT,
ADD COLUMN     "level" "ClassLevel" NOT NULL DEFAULT 'C',
ADD COLUMN     "packageId" TEXT;

-- CreateTable
CREATE TABLE "Package" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "durationMonths" INTEGER NOT NULL,
    "deliveryMode" "DeliveryMode" NOT NULL DEFAULT 'TATAP_MUKA',
    "priceRupiah" INTEGER,
    "promoPriceRupiah" INTEGER,
    "promoLabel" TEXT,
    "promoUntil" DATE,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Package_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassGroup" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mode" "ClassMode" NOT NULL,
    "startDate" DATE,
    "capacity" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassSlot" (
    "id" TEXT NOT NULL,
    "classGroupId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "subject" "Subject" NOT NULL,
    "level" "ClassLevel",
    "room" TEXT,

    CONSTRAINT "ClassSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyllabusItem" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "subject" "Subject" NOT NULL,
    "kind" "SessionKind" NOT NULL DEFAULT 'MATERI',
    "position" INTEGER NOT NULL,
    "module" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "subtopic" TEXT,
    "sessions" INTEGER NOT NULL DEFAULT 1,
    "outcome" TEXT,
    "emphasisA" TEXT,
    "emphasisB" TEXT,
    "source" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyllabusItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Package_programId_name_key" ON "Package"("programId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "ClassGroup_programId_name_key" ON "ClassGroup"("programId", "name");

-- CreateIndex
CREATE INDEX "ClassSlot_classGroupId_idx" ON "ClassSlot"("classGroupId");

-- CreateIndex
CREATE INDEX "SyllabusItem_programId_month_subject_position_idx" ON "SyllabusItem"("programId", "month", "subject", "position");

-- CreateIndex
CREATE INDEX "Enrollment_classGroupId_idx" ON "Enrollment"("classGroupId");

-- AddForeignKey
ALTER TABLE "Package" ADD CONSTRAINT "Package_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassGroup" ADD CONSTRAINT "ClassGroup_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSlot" ADD CONSTRAINT "ClassSlot_classGroupId_fkey" FOREIGN KEY ("classGroupId") REFERENCES "ClassGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyllabusItem" ADD CONSTRAINT "SyllabusItem_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_classGroupId_fkey" FOREIGN KEY ("classGroupId") REFERENCES "ClassGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
