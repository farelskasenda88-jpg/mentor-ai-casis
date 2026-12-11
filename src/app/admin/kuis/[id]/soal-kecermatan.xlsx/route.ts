import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { canManageProgram } from "@/lib/akses";
import { asKcConfig, makeColumn, newSeed } from "@/lib/kecermatan";
import { kcTemplateSheets } from "@/lib/kecermatan-excel";
import { writeXlsx } from "@/lib/xlsx-tulis";

// Unduh soal tes kecermatan dalam format template (bisa diedit lalu diunggah lagi).
// Soal tetap: persis soal tes. Soal otomatis: satu contoh acak (siswa mendapat soal berbeda tiap pengerjaan),
// berguna untuk dicetak atau dijadikan soal tetap.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("ADMIN", "PELATIH");
  const { id } = await params;
  const a = await db.assessment.findUnique({ where: { id }, select: { programId: true, title: true, kecermatan: true } });
  const kc = a && asKcConfig(a.kecermatan);
  if (!a || !kc || !(await canManageProgram(user, a.programId))) return new Response("Tidak ditemukan", { status: 404 });
  const seed = newSeed();
  const columns = kc.paket ?? Array.from({ length: kc.kolom }, (_, k) => makeColumn(seed, kc, k));
  const name = a.title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "kecermatan";
  return new Response(new Uint8Array(writeXlsx(kcTemplateSheets(columns))), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="soal-${name}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
