// Tes kecermatan dengan SOAL TETAP dari lembar latihan di Google Drive pemilik (konten/kecermatan/*.txt,
// hasil `pdftotext -layout` dari PDF). Pemilik menyatakan (12 Des 2026) sudah membeli lembar-lembar ini
// dan berhak memakainya untuk siswa Rumah Binlat.
//
// Dijalankan otomatis oleh `prisma db seed` saat deploy. Aman diulang: tes dengan judul yang sama tidak
// dibuat dua kali dan tidak diubah (pengerjaan siswa lama tetap cocok dengan soalnya).
import { readFileSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "../src/generated/prisma/client";
import { kcTotalItems, type KcConfig } from "../src/lib/kecermatan";
import { parseKecermatanSheet } from "../src/lib/kecermatan-impor";

export const LEMBAR_KECERMATAN = [
  { file: "angka-hilang-10-kolom.txt", title: "Tes Kecermatan Angka Hilang (10 kolom)", sumber: "Angka hilang" },
  { file: "huruf-hilang-5-kolom.txt", title: "Tes Kecermatan Huruf Hilang (5 kolom)", sumber: "Huruf hilang" },
  { file: "huruf-kelompok-5-kolom.txt", title: "Tes Kecermatan Huruf Kelompok (5 kolom)", sumber: "Huruf kelompok" },
];

export async function seedKecermatanTetap(db: PrismaClient, dir = path.join(process.cwd(), "konten", "kecermatan")) {
  const polri = await db.program.findUnique({ where: { slug: "polri" } });
  if (!polri) return;
  for (const l of LEMBAR_KECERMATAN) {
    const ada = await db.assessment.findFirst({ where: { programId: polri.id, title: l.title } });
    if (ada) continue;
    const { columns, skipped } = parseKecermatanSheet(readFileSync(path.join(dir, l.file), "utf8"));
    if (columns.length === 0) {
      console.log(`Kecermatan: ${l.file} tidak berisi soal, dilewati.`);
      continue;
    }
    const config: KcConfig = {
      jenis: "TETAP",
      kolom: columns.length,
      detik: 60,
      butir: Math.max(...columns.map((c) => c.items.length)),
      paket: columns,
      sumber: l.sumber,
    };
    await db.assessment.create({
      data: {
        programId: polri.id,
        title: l.title,
        kind: "KUIS",
        subject: "PSIKOTES",
        durationMinutes: Math.ceil((config.kolom * config.detik) / 60),
        maxAttempts: 0,
        shuffle: false,
        showReview: true,
        psikoLevel: "BINTARA",
        kecermatan: config as object,
      },
    });
    console.log(`Kecermatan: "${l.title}" dibuat (${kcTotalItems(config)} soal${skipped.length ? `, dilewati: ${skipped.join("; ")}` : ""}).`);
  }
}
