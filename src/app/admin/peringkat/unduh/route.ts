import { requireRole } from "@/lib/auth";
import { logActivity } from "@/lib/aktivitas";
import { todayDate } from "@/lib/jadwal";
import { toCsv } from "@/lib/laporan";
import { loadRanking } from "@/lib/peringkat-db";

/** Unduh peringkat siswa sebagai CSV (dibuka di Excel / Google Sheets). Guru hanya kelas yang dipegangnya. */
export async function GET(req: Request) {
  const user = await requireRole("ADMIN", "PELATIH");
  const url = new URL(req.url);
  const { program, classes, classId, rows } = await loadRanking(
    user,
    url.searchParams.get("program") ?? undefined,
    url.searchParams.get("kelas") ?? undefined,
  );
  if (!program) return new Response("Program tidak ditemukan", { status: 404 });
  const className = classes.find((c) => c.id === classId)?.name;
  await logActivity(user, "peringkat.unduh", `Mengunduh peringkat ${program.name}${className ? ` kelas ${className}` : ""}`);
  const csv = toCsv([
    ["Peringkat", "Nama", "Kelas", "Tingkat", "Rata-rata try out", "Rata-rata kuis", "Nilai gabungan", "Jumlah pengerjaan", "Titik lemah"],
    ...rows.map((r) => [r.rank, r.name, r.className, r.level, r.tryoutAverage, r.quizAverage, r.overall, r.attempts, r.weakest]),
  ]);
  const date = todayDate().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="peringkat-${program.slug}-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
