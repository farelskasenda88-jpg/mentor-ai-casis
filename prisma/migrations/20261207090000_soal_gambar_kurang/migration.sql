-- Soal yang gambarnya belum diunggah: simpan nama filenya supaya guru tahu gambar mana yang kurang.
ALTER TABLE "Question" ADD COLUMN "missingImages" TEXT[] DEFAULT ARRAY[]::TEXT[];
