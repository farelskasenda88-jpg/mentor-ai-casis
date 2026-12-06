import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canManageProgram } from "@/lib/akses";
import { todayDate } from "@/lib/jadwal";
import { loadStudentSchedule } from "@/lib/kuis-db";
import { getFile } from "@/lib/storage";

// Membuka file unggahan (PDF materi, gambar soal) SETELAH hak akses diperiksa.
// - Admin: semua. Pelatih: program kelas yang dipegangnya.
// - Siswa: bahan belajar dari pertemuan yang sudah terbuka di jadwalnya; gambar soal dari kuis yang sedang/pernah ia kerjakan.

const notFound = () => new Response("Tidak ditemukan", { status: 404 });

async function studentMayOpen(studentId: string, file: { id: string; scope: "MATERI" | "SOAL"; programId: string }) {
  if (file.scope === "SOAL") {
    const q = await db.question.findFirst({
      where: {
        programId: file.programId,
        OR: [{ imageId: file.id }, { options: { array_contains: [{ imageId: file.id }] } }],
        assessments: { some: { assessment: { attempts: { some: { studentId } } } } },
      },
      select: { id: true },
    });
    return !!q;
  }
  const schedule = await loadStudentSchedule(studentId);
  if (!schedule?.lastDay || schedule.programId !== file.programId) return false;
  const today = todayDate();
  if (today > schedule.lastDay) return false;
  const materials = await db.material.findMany({ where: { fileId: file.id }, select: { syllabusItemId: true } });
  const items = new Set(materials.map((m) => m.syllabusItemId));
  return schedule.sessions.some((s) => items.has(s.itemId) && s.date && s.date <= today);
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.status !== "AKTIF") return new Response("Silakan masuk dulu", { status: 401 });
  const { id } = await ctx.params;
  const file = await db.storedFile.findUnique({ where: { id } });
  if (!file) return notFound();

  const allowed =
    user.role === "SISWA" ? await studentMayOpen(user.id, file) : await canManageProgram(user, file.programId);
  if (!allowed) return notFound();

  const body = await getFile(file.storageKey);
  if (!body) return notFound();
  const safeName = file.name.replace(/[^\w.\- ]+/g, "_");
  return new Response(body as BodyInit, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `inline; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-cache",
    },
  });
}
