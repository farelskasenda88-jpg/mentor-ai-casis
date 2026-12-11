import "server-only";
import { db } from "./db";
import { loadEnrollmentSchedule, type StudentSchedule } from "./jadwal-db";

/**
 * Pendaftaran utama siswa yang ditampilkan di layar siswa.
 * Uji coba pertama hanya Program Polri (satu pendaftaran per siswa). Bila nanti siswa ikut
 * lebih dari satu program, dipakai pendaftaran terbaru; pemilih program menyusul.
 */
export async function loadPrimarySchedule(studentId: string): Promise<StudentSchedule | null> {
  const e = await db.enrollment.findFirst({
    where: { studentId },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!e) return null;
  return loadEnrollmentSchedule(e.id, studentId);
}

/** Jadwal siap ditampilkan bila paket, kelas, dan tanggal mulai sudah diatur admin. */
export function isReady(s: StudentSchedule | null): s is StudentSchedule & { start: Date; lastDay: Date } {
  return !!s && s.missing.length === 0 && !!s.start && !!s.lastDay;
}

/** Paket aktif sebuah program, urut jenis kelas lalu durasi. Harga SELALU dibaca dari database. */
export async function loadActivePackages(programId: string) {
  return db.package.findMany({
    where: { programId, active: true },
    orderBy: [{ deliveryMode: "asc" }, { durationMonths: "asc" }],
    select: {
      id: true,
      name: true,
      durationMonths: true,
      deliveryMode: true,
      priceRupiah: true,
      promoPriceRupiah: true,
      promoLabel: true,
      promoUntil: true,
      description: true,
      intensive: true,
    },
  });
}
