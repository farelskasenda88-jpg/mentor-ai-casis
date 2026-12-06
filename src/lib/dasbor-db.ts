import "server-only";
import { db } from "./db";
import type { CurrentUser } from "./auth";
import type { Prisma } from "@/generated/prisma/client";
import { programSummary } from "./rekap-db";
import { rankRows } from "./laporan";

// Data dasbor admin & guru: siapa online, siapa sedang mengerjakan, peringkat.

/** Dianggap "sedang online" bila membuka aplikasi dalam 5 menit terakhir. */
export const ONLINE_MINUTES = 5;

export async function onlineUsers(where: Prisma.UserWhereInput = {}) {
  const since = new Date(Date.now() - ONLINE_MINUTES * 60_000);
  return db.user.findMany({
    where: { ...where, status: "AKTIF", sessions: { some: { lastSeenAt: { gte: since } } } },
    select: { id: true, name: true, role: true },
    orderBy: { name: "asc" },
    take: 200,
  });
}

/** Siswa yang sedang mengerjakan kuis/try out (waktu belum habis dan belum dikumpulkan). */
export async function workingNow(enrollment: Prisma.EnrollmentWhereInput = {}) {
  const now = Date.now();
  const rows = await db.attempt.findMany({
    where: { submittedAt: null, deadline: { gt: new Date() }, enrollment },
    select: {
      id: true,
      startedAt: true,
      deadline: true,
      student: { select: { name: true } },
      assessment: { select: { title: true, kind: true } },
      enrollment: { select: { classGroup: { select: { name: true } } } },
    },
    orderBy: { startedAt: "desc" },
    take: 100,
  });
  return rows.map((r) => ({ ...r, minutesLeft: Math.max(0, Math.ceil((r.deadline.getTime() - now) / 60_000)) }));
}

/** Peringkat siswa satu program (opsional satu kelas). Guru hanya melihat kelas yang dipegangnya. */
export async function programRanking(
  program: { id: string; placementPassScore: number },
  user: CurrentUser,
  classGroupId?: string,
) {
  return rankRows(await programSummary(program.id, program.placementPassScore, user, classGroupId));
}

/**
 * Posisi seorang siswa di kelasnya (atau di programnya bila belum punya kelas).
 * Hanya mengembalikan angka milik siswa itu, tidak ada nama siswa lain.
 */
export async function myRank(
  student: CurrentUser,
  enrollment: { id: string; programId: string; classGroupId: string | null },
) {
  const program = await db.program.findUnique({
    where: { id: enrollment.programId },
    select: { id: true, placementPassScore: true },
  });
  if (!program) return null;
  const rows = await programRanking(program, student, enrollment.classGroupId ?? undefined);
  const me = rows.find((r) => r.enrollmentId === enrollment.id);
  const ranked = rows.filter((r) => r.rank != null);
  const classAvg = ranked.length
    ? Math.round((ranked.reduce((a, r) => a + r.overall!, 0) / ranked.length) * 100) / 100
    : null;
  return {
    rank: me?.rank ?? null,
    overall: me?.overall ?? null,
    tryoutAverage: me?.tryoutAverage ?? null,
    quizAverage: me?.quizAverage ?? null,
    weakest: me?.weakest ?? null,
    rankedCount: ranked.length,
    classSize: rows.length,
    classAvg,
  };
}
