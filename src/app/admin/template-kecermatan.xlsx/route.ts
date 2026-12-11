import { requireRole } from "@/lib/auth";
import { kcTemplateSheets } from "@/lib/kecermatan-excel";
import { writeXlsx } from "@/lib/xlsx-tulis";

// Template soal kecermatan (.xlsx): lembar "Soal" berisi 3 kolom contoh, lembar "Petunjuk" berisi cara mengisi.
export async function GET() {
  await requireRole("ADMIN", "PELATIH");
  return new Response(new Uint8Array(writeXlsx(kcTemplateSheets())), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template-soal-kecermatan.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
