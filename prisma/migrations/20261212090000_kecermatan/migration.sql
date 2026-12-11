-- Tes kecermatan psikotes Polri: konfigurasi per try out dan seed pembuat soal per pengerjaan.
ALTER TABLE "Assessment" ADD COLUMN "kecermatan" JSONB;
ALTER TABLE "Attempt" ADD COLUMN "seed" INTEGER;
