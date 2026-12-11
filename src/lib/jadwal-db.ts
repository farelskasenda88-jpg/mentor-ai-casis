import "server-only";
import { db } from "./db";
import { accessUntil, buildSchedule, type Level, type ScheduledSession } from "./jadwal";

/** Tanggal mulai efektif: kelas angkatan memakai tanggal kelas, kelas mandiri memakai tanggal siswa. */
export function effectiveStart(e: {
  startDate: Date | null;
  classGroup: { mode: "ANGKATAN" | "MANDIRI"; startDate: Date | null } | null;
}): Date | null {
  if (e.classGroup?.mode === "ANGKATAN") return e.classGroup.startDate;
  return e.startDate;
}

export function computeAccessUntil(start: Date | null, durationMonths: number | null | undefined): Date | null {
  return start && durationMonths ? accessUntil(start, durationMonths) : null;
}

export async function loadSyllabus(programId: string) {
  return db.syllabusItem.findMany({
    where: { programId },
    orderBy: [{ month: "asc" }, { subject: "asc" }, { position: "asc" }],
  });
}

export type StudentSchedule = {
  enrollmentId: string;
  programId: string;
  programName: string;
  packageName: string | null;
  deliveryMode: "ONLINE" | "HYBRID" | "TATAP_MUKA" | null;
  durationMonths: number | null;
  intensive: boolean;
  /** Tanggal masuk kelas angkatan yang sudah berjalan (matrikulasi), null bila ikut dari awal. */
  joinedAt: Date | null;
  className: string | null;
  level: Level;
  start: Date | null;
  lastDay: Date | null;
  sessions: ScheduledSession[];
  /** Alasan jadwal belum bisa disusun (paket/kelas/tanggal mulai belum diatur). */
  missing: string[];
};

/** Jadwal lengkap untuk satu pendaftaran siswa (dihitung, tidak disimpan). */
export async function loadEnrollmentSchedule(enrollmentId: string, studentId?: string): Promise<StudentSchedule | null> {
  const e = await db.enrollment.findFirst({
    where: { id: enrollmentId, ...(studentId ? { studentId } : {}) },
    include: {
      program: { select: { id: true, name: true } },
      package: { select: { name: true, durationMonths: true, deliveryMode: true, intensive: true } },
      classGroup: { include: { slots: true } },
    },
  });
  if (!e) return null;
  const start = effectiveStart(e);
  const missing: string[] = [];
  if (!e.package) missing.push("paket");
  if (!e.classGroup) missing.push("kelas");
  if (!start) missing.push("tanggal mulai");

  let sessions: ScheduledSession[] = [];
  if (missing.length === 0) {
    const items = await loadSyllabus(e.programId);
    sessions = buildSchedule({
      startDate: start!,
      durationMonths: e.package!.durationMonths,
      level: e.level,
      items,
      slots: e.classGroup!.slots,
      pace: e.package!.intensive ? 2 : 1,
      // Matrikulasi hanya untuk kelas angkatan (kelas mandiri mulai di tanggal siswa sendiri).
      joinedAt: e.classGroup!.mode === "ANGKATAN" ? e.joinedAt : null,
    });
  }
  return {
    enrollmentId: e.id,
    programId: e.programId,
    programName: e.program.name,
    packageName: e.package?.name ?? null,
    deliveryMode: e.package?.deliveryMode ?? null,
    durationMonths: e.package?.durationMonths ?? null,
    intensive: e.package?.intensive ?? false,
    joinedAt: e.classGroup?.mode === "ANGKATAN" ? e.joinedAt : null,
    className: e.classGroup?.name ?? null,
    level: e.level,
    start,
    lastDay: computeAccessUntil(start, e.package?.durationMonths),
    sessions,
    missing,
  };
}
