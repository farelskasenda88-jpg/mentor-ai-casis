import { requireRole } from "@/lib/auth";

// Template bank soal (CSV) — kolom sama dengan template Excel lama Mentor AI.
const ROWS = [
  [
    "JenisGuruID",
    "Tipe (1=PG,2=Essay,3=PG Kompleks,4=Poin)",
    "Pertanyaan",
    "NamaFileGambar",
    "Opsi A",
    "Gambar A",
    "Opsi B",
    "Gambar B",
    "Opsi C",
    "Gambar C",
    "Opsi D",
    "Gambar D",
    "Opsi E",
    "Gambar E",
    "Jawaban",
    "Pembahasan",
    "LinkVideo",
    "Bobot",
    "Poin A",
    "Poin B",
    "Poin C",
    "Poin D",
    "Poin E",
  ],
  ["1", "1", "Berapa hasil 2 + 2?", "", "Dua", "", "Tiga", "", "Empat", "", "Lima", "", "Enam", "", "C", "2 + 2 = 4", "", "1"],
  ["1", "3", "Pilihlah dua kata yang bermakna sama. Marah, Murka, Senang, Riang, Sedih", "", "Marah", "", "Murka", "", "Senang", "", "Riang", "", "Sedih", "", "A dan B", "Marah = murka", "", "1"],
  ["1", "4", "Saya senang bekerja dalam tim.", "", "Sangat setuju", "", "Setuju", "", "Ragu-ragu", "", "Tidak setuju", "", "Sangat tidak setuju", "", "", "", "", "", "5", "4", "3", "2", "1"],
  ["1", "1", "Soal bergambar: perhatikan peta.", "peta1.jpg", "1", "", "2", "", "3", "", "4", "", "5", "", "B", "", "", "1"],
];

const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export async function GET() {
  await requireRole("ADMIN", "PELATIH");
  const csv = ROWS.map((r) => r.map(esc).join(",")).join("\r\n");
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="template-bank-soal-mentor-ai.csv"',
      "Cache-Control": "no-store",
    },
  });
}
