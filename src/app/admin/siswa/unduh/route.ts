import { requireRole } from "@/lib/auth";
import { logActivity } from "@/lib/aktivitas";
import { formatDateTimeWita } from "@/lib/date";
import { dateKey, todayDate } from "@/lib/jadwal";
import { toCsv } from "@/lib/laporan";
import { formatPhone } from "@/lib/phone";
import { STUDENT_STATUS_LABEL, loadStudents } from "@/lib/daftar-siswa-db";

/** Unduh daftar siswa (nama, HP, email, program, status) sebagai CSV untuk Excel / Google Sheets. Hanya admin. */
export async function GET(req: Request) {
  const user = await requireRole("ADMIN");
  const url = new URL(req.url);
  const { students } = await loadStudents({
    cari: url.searchParams.get("cari") ?? undefined,
    program: url.searchParams.get("program") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
  });
  await logActivity(user, "siswa.unduh", `Mengunduh daftar siswa (${students.length} orang)`);
  const csv = toCsv([
    ["Nama", "Nomor HP", "Email", "Tanggal lahir", "Program", "Paket", "Kelas", "Status", "Tanggal daftar", "Terakhir masuk"],
    ...students.map((s) => [
      s.name,
      formatPhone(s.phone),
      s.email,
      s.birthDate ? dateKey(s.birthDate) : "",
      s.enrollments.map((e) => e.program.name).join("; "),
      s.enrollments.map((e) => e.package?.name ?? "-").join("; "),
      s.enrollments.map((e) => e.classGroup?.name ?? "-").join("; "),
      STUDENT_STATUS_LABEL[s.status],
      formatDateTimeWita(s.createdAt),
      s.lastLoginAt ? formatDateTimeWita(s.lastLoginAt) : "",
    ]),
  ]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="daftar-siswa-${dateKey(todayDate())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
