import { requireRole } from "@/lib/auth";
import { templateSheets } from "@/lib/template-soal";
import { writeXlsx } from "@/lib/xlsx-tulis";

// Template bank soal Excel (.xlsx): lembar "Soal" berisi contoh tiap cara penilaian, lembar "Petunjuk" berisi cara mengisi.
export async function GET() {
  await requireRole("ADMIN", "PELATIH");
  const buf = writeXlsx(templateSheets());
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template-bank-soal-mentor-ai.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
