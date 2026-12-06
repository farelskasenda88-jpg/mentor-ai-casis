import "server-only";
import { db } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { accessState, todayDate, type ScheduledSession } from "./jadwal";
import { loadEnrollmentSchedule, type StudentSchedule } from "./jadwal-db";
import type { QuestionOption, QuestionType } from "./bank-soal";
import {
  bestScore,
  gradeAttempt,
  isPlacementItem,
  mergeBreakdowns,
  shuffled,
  suggestPlacement,
  weaknesses,
  type Answers,
  type Breakdown,
  type GradableQuestion,
  type PlacementPart,
} from "./penilaian";

// Logika kuis/try out di server (langkah 4 "Tangan").
// Aturan buka: kuis/try out yang ditautkan ke materi silabus terbuka pada tanggal pertemuan TERAKHIR
// materi itu (WITA) dan tetap terbuka sampai akses paket berakhir. Tanpa tautan = latihan bebas
// selama masa belajar.

/** Waktu tambahan setelah batas waktu untuk mengakomodasi jaringan lambat. */
export const GRACE_MS = 60_000;

export type Availability =
  | { state: "terbuka"; opensOn: Date | null }
  | { state: "terkunci"; opensOn: Date | null }
  | { state: "berakhir"; opensOn: Date | null }
  | { state: "tidak-ada"; opensOn: null }; // materi tidak termasuk paket siswa

/** Tanggal pertemuan terakhir tiap materi silabus di jadwal siswa (null = ada pertemuan yang belum terjadwal). */
export function itemOpenDates(sessions: ScheduledSession[]): Map<string, Date | null> {
  const out = new Map<string, Date | null>();
  for (const s of sessions) {
    const prev = out.get(s.itemId);
    if (prev === null) continue;
    if (!s.date) out.set(s.itemId, null);
    else if (!prev || s.date > prev) out.set(s.itemId, s.date);
  }
  return out;
}

export function availability(
  a: { syllabusItemId: string | null },
  schedule: StudentSchedule,
  today: Date = todayDate(),
): Availability {
  if (!schedule.start || !schedule.lastDay) return { state: "tidak-ada", opensOn: null };
  if (!a.syllabusItemId) {
    if (today > schedule.lastDay) return { state: "berakhir", opensOn: schedule.start };
    if (today < schedule.start) return { state: "terkunci", opensOn: schedule.start };
    return { state: "terbuka", opensOn: schedule.start };
  }
  const dates = itemOpenDates(schedule.sessions);
  if (!dates.has(a.syllabusItemId)) return { state: "tidak-ada", opensOn: null };
  const date = dates.get(a.syllabusItemId) ?? null;
  const st = accessState({ date }, today, schedule.lastDay);
  return { state: st, opensOn: date };
}

/** Pendaftaran utama siswa (sama seperti layar Mata) beserta jadwalnya. */
export async function loadStudentSchedule(studentId: string): Promise<StudentSchedule | null> {
  const e = await db.enrollment.findFirst({
    where: { studentId },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  return e ? loadEnrollmentSchedule(e.id, studentId) : null;
}

export type AssessmentKindName = "KUIS" | "TRYOUT" | "SIMULASI";

export type StudentAssessmentRow = {
  id: string;
  title: string;
  kind: AssessmentKindName;
  subject: ScheduledSession["subject"];
  durationMinutes: number;
  questionCount: number;
  maxAttempts: number;
  syllabusItemId: string | null;
  availability: Availability;
  attemptsUsed: number;
  inProgressId: string | null;
  best: number | null;
  lastAttemptId: string | null;
};

/** Semua kuis/try out aktif program siswa beserta status buka dan riwayat pengerjaannya. */
export async function listStudentAssessments(studentId: string, schedule: StudentSchedule) {
  const today = todayDate();
  const list = await db.assessment.findMany({
    where: { programId: schedule.programId, active: true },
    orderBy: [{ createdAt: "asc" }],
    include: {
      _count: { select: { questions: true } },
      attempts: {
        where: { studentId, enrollmentId: schedule.enrollmentId },
        orderBy: { startedAt: "desc" },
        select: { id: true, submittedAt: true, deadline: true, score: true },
      },
    },
  });
  const pools = list.some((a) => a.kind === "SIMULASI") ? await poolSizes(schedule.programId) : null;
  const now = Date.now();
  const rows: StudentAssessmentRow[] = [];
  for (const a of list) {
    const av = availability(a, schedule, today);
    const questionCount =
      a.kind === "SIMULASI" ? Math.min(a.drawCount ?? 0, poolSize(pools, a.subject, a.drawCategory)) : a._count.questions;
    if (av.state === "tidak-ada" || questionCount === 0) continue;
    const inProgress = a.attempts.find((t) => !t.submittedAt && t.deadline.getTime() + GRACE_MS > now);
    const done = a.attempts.filter((t) => t.submittedAt);
    rows.push({
      id: a.id,
      title: a.title,
      kind: a.kind,
      subject: a.subject,
      durationMinutes: a.durationMinutes,
      questionCount,
      maxAttempts: a.maxAttempts,
      syllabusItemId: a.syllabusItemId,
      availability: av,
      attemptsUsed: a.attempts.length,
      inProgressId: inProgress?.id ?? null,
      best: bestScore(done.map((t) => t.score)),
      lastAttemptId: done[0]?.id ?? null,
    });
  }
  return rows;
}

/** Jumlah soal aktif per bidang dan kategori di bank soal program (bahan Simulasi Cepat). */
export async function poolSizes(programId: string) {
  const g = await db.question.groupBy({ by: ["subject", "category"], where: { programId, active: true }, _count: true });
  return g.map((x) => ({ subject: x.subject as string, category: x.category, count: x._count }));
}

export function poolSize(
  pools: { subject: string; category: string; count: number }[] | null,
  subject: string,
  category: string | null,
): number {
  return (pools ?? [])
    .filter((p) => p.subject === subject && (!category || p.category === category))
    .reduce((n, p) => n + p.count, 0);
}

/** Soal acak untuk satu pengerjaan Simulasi Cepat, langsung dari bank soal (soal baru ikut terpakai). */
async function drawQuestions(a: { programId: string; subject: string; drawCategory: string | null; drawCount: number | null }) {
  const pool = await db.question.findMany({
    where: {
      programId: a.programId,
      active: true,
      subject: a.subject as ScheduledSession["subject"],
      ...(a.drawCategory ? { category: a.drawCategory } : {}),
    },
    select: { id: true },
  });
  return shuffled(pool.map((q) => q.id)).slice(0, Math.max(1, a.drawCount ?? 10));
}

export type StartResult = { ok: true; attemptId: string } | { ok: false; message: string };

/** Mulai (atau lanjutkan) pengerjaan. Semua syarat diperiksa ulang di server. */
export async function startAttempt(studentId: string, assessmentId: string): Promise<StartResult> {
  const schedule = await loadStudentSchedule(studentId);
  if (!schedule || schedule.missing.length) return { ok: false, message: "Jadwalmu belum diatur admin." };
  const a = await db.assessment.findFirst({
    where: { id: assessmentId, programId: schedule.programId, active: true },
    include: { questions: { orderBy: { position: "asc" }, select: { questionId: true } } },
  });
  if (!a || (a.kind !== "SIMULASI" && !a.questions.length)) return { ok: false, message: "Kuis tidak ditemukan." };
  const av = availability(a, schedule);
  if (av.state !== "terbuka")
    return { ok: false, message: av.state === "terkunci" ? "Kuis ini belum terbuka." : "Kuis ini sudah tidak tersedia." };

  const attempts = await db.attempt.findMany({
    where: { assessmentId: a.id, studentId, enrollmentId: schedule.enrollmentId },
    orderBy: { startedAt: "desc" },
  });
  const now = Date.now();
  const open = attempts.find((t) => !t.submittedAt && t.deadline.getTime() + GRACE_MS > now);
  if (open) return { ok: true, attemptId: open.id };
  // Pengerjaan lama yang waktunya habis tapi belum dikumpulkan: nilai otomatis dulu.
  for (const t of attempts) if (!t.submittedAt) await finalizeAttempt(t.id);
  if (a.maxAttempts > 0 && attempts.length >= a.maxAttempts)
    return { ok: false, message: `Batas pengerjaan sudah tercapai (${a.maxAttempts} kali).` };

  const ids = a.kind === "SIMULASI" ? await drawQuestions(a) : a.questions.map((q) => q.questionId);
  if (!ids.length) return { ok: false, message: "Soal untuk latihan ini belum tersedia." };
  const created = await db.attempt.create({
    data: {
      assessmentId: a.id,
      studentId,
      enrollmentId: schedule.enrollmentId,
      deadline: new Date(now + a.durationMinutes * 60_000),
      questionIds: a.shuffle && a.kind !== "SIMULASI" ? shuffled(ids) : ids,
    },
  });
  return { ok: true, attemptId: created.id };
}

type QuestionRecord = {
  id: string;
  type: QuestionType;
  category: string;
  text: string;
  imageId: string | null;
  options: Prisma.JsonValue;
  answer: string | null;
  explanation: string | null;
  videoUrl: string | null;
  weight: number;
};

export function asOptions(v: Prisma.JsonValue): QuestionOption[] {
  return Array.isArray(v) ? (v as unknown as QuestionOption[]) : [];
}

export function toGradable(q: QuestionRecord): GradableQuestion {
  return { id: q.id, type: q.type, category: q.category, answer: q.answer, options: asOptions(q.options), weight: q.weight };
}

/** Soal-soal sebuah pengerjaan, sesuai urutan acak milik siswa. */
export async function attemptQuestions(questionIds: string[]): Promise<QuestionRecord[]> {
  const qs = await db.question.findMany({
    where: { id: { in: questionIds } },
    select: {
      id: true,
      type: true,
      category: true,
      text: true,
      imageId: true,
      options: true,
      answer: true,
      explanation: true,
      videoUrl: true,
      weight: true,
    },
  });
  const byId = new Map(qs.map((q) => [q.id, q]));
  return questionIds.map((id) => byId.get(id)).filter((q): q is QuestionRecord => !!q);
}

export function idsOf(v: Prisma.JsonValue): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

export function answersOf(v: Prisma.JsonValue): Answers {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Answers = {};
  for (const [k, x] of Object.entries(v)) if (typeof x === "string") out[k] = x.slice(0, 5000);
  return out;
}

export function numbersOf(v: Prisma.JsonValue): Record<string, number> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, x] of Object.entries(v)) if (typeof x === "number") out[k] = x;
  return out;
}

/** Hitung nilai dan tandai selesai. Aman dipanggil berulang (yang sudah selesai tidak diubah). */
export async function finalizeAttempt(attemptId: string, answers?: Answers) {
  const t = await db.attempt.findUnique({ where: { id: attemptId } });
  if (!t || t.submittedAt) return t;
  const final = answers ?? answersOf(t.answers);
  const qs = await attemptQuestions(idsOf(t.questionIds));
  const g = gradeAttempt(qs.map(toGradable), final, numbersOf(t.essayPoints));
  // updateMany + syarat submittedAt null: mencegah dua kiriman bersamaan menimpa satu sama lain.
  await db.attempt.updateMany({
    where: { id: t.id, submittedAt: null },
    data: {
      answers: final,
      submittedAt: new Date(Math.min(Date.now(), t.deadline.getTime() + GRACE_MS)),
      score: g.score,
      points: g.points,
      maxPoints: g.maxPoints,
      correct: g.correct,
      breakdown: g.breakdown,
      needsGrading: g.needsGrading,
    },
  });
  return db.attempt.findUnique({ where: { id: t.id } });
}

/** Nilai ulang setelah pelatih menilai essay. */
export async function regradeAttempt(attemptId: string) {
  const t = await db.attempt.findUnique({ where: { id: attemptId } });
  if (!t || !t.submittedAt) return;
  const qs = await attemptQuestions(idsOf(t.questionIds));
  const g = gradeAttempt(qs.map(toGradable), answersOf(t.answers), numbersOf(t.essayPoints));
  await db.attempt.update({
    where: { id: t.id },
    data: {
      score: g.score,
      points: g.points,
      maxPoints: g.maxPoints,
      correct: g.correct,
      breakdown: g.breakdown,
      needsGrading: g.needsGrading,
    },
  });
}

/** Kumpulkan otomatis semua pengerjaan yang waktunya sudah habis (dipanggil saat halaman rekap dibuka). */
export async function finalizeExpired(where: Prisma.AttemptWhereInput) {
  const expired = await db.attempt.findMany({
    where: { ...where, submittedAt: null, deadline: { lt: new Date(Date.now() - GRACE_MS) } },
    select: { id: true },
    take: 200,
  });
  for (const t of expired) await finalizeAttempt(t.id);
}

// ---------- rekap & penempatan ----------

export type ScoreRow = {
  key: string;
  title: string;
  kind: "KUIS" | "TRYOUT" | "MANUAL";
  subject: ScheduledSession["subject"];
  score: number | null;
  at: Date | null;
  attemptId: string | null;
  needsGrading: boolean;
};

/** Rekap nilai satu pendaftaran: nilai terbaik tiap kuis/try out + nilai dari pelatih + titik lemah. */
export async function enrollmentRecap(enrollmentId: string) {
  await finalizeExpired({ enrollmentId });
  const [attempts, manual] = await Promise.all([
    db.attempt.findMany({
      where: { enrollmentId, submittedAt: { not: null } },
      orderBy: { submittedAt: "desc" },
      include: { assessment: { select: { id: true, title: true, kind: true, subject: true } } },
    }),
    db.manualScore.findMany({
      where: { enrollmentId },
      include: { syllabusItem: { select: { topic: true, subject: true } } },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  const best = new Map<string, (typeof attempts)[number]>();
  for (const t of attempts) {
    // Simulasi Cepat hanya latihan: tidak masuk daftar nilai, tetapi ikut analisis titik lemah di bawah.
    if (t.assessment.kind === "SIMULASI") continue;
    const cur = best.get(t.assessmentId);
    if (!cur || (t.score ?? -1) > (cur.score ?? -1)) best.set(t.assessmentId, t);
  }
  const rows: ScoreRow[] = [
    ...[...best.values()].map((t) => ({
      key: t.assessmentId,
      title: t.assessment.title,
      kind: t.assessment.kind as "KUIS" | "TRYOUT",
      subject: t.assessment.subject,
      score: t.score,
      at: t.submittedAt,
      attemptId: t.id,
      needsGrading: t.needsGrading,
    })),
    ...manual.map((m) => ({
      key: `m:${m.id}`,
      title: m.syllabusItem.topic,
      kind: "MANUAL" as const,
      subject: m.syllabusItem.subject,
      score: m.score,
      at: m.updatedAt,
      attemptId: null,
      needsGrading: false,
    })),
  ].sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0));
  const breakdown = mergeBreakdowns(attempts.map((t) => t.breakdown as Breakdown | null));
  const tryouts = rows.filter((r) => r.kind !== "KUIS" && r.score != null);
  return {
    rows,
    attemptsCount: attempts.length,
    breakdown,
    weak: weaknesses(breakdown),
    tryoutAverage: tryouts.length
      ? Math.round((tryouts.reduce((n, r) => n + (r.score ?? 0), 0) / tryouts.length) * 100) / 100
      : null,
  };
}

/** Bagian-bagian nilai penempatan (try out penempatan bulan 1) untuk satu pendaftaran. */
export async function placementFor(enrollmentId: string, programId: string, passScore: number) {
  const items = (
    await db.syllabusItem.findMany({
      where: { programId, month: 1, kind: "TRYOUT" },
      orderBy: [{ subject: "asc" }, { position: "asc" }],
      select: { id: true, month: true, kind: true, topic: true, outcome: true },
    })
  ).filter(isPlacementItem);
  if (!items.length) return suggestPlacement([], passScore);
  const ids = items.map((i) => i.id);
  const [attempts, manual] = await Promise.all([
    db.attempt.findMany({
      where: { enrollmentId, submittedAt: { not: null }, assessment: { syllabusItemId: { in: ids } } },
      select: { score: true, assessment: { select: { syllabusItemId: true } } },
    }),
    db.manualScore.findMany({ where: { enrollmentId, syllabusItemId: { in: ids } } }),
  ]);
  const parts: PlacementPart[] = items.map((i) => {
    const m = manual.find((x) => x.syllabusItemId === i.id);
    const fromQuiz = bestScore(attempts.filter((t) => t.assessment.syllabusItemId === i.id).map((t) => t.score));
    return { itemId: i.id, label: i.topic, score: m?.score ?? fromQuiz };
  });
  return suggestPlacement(parts, passScore);
}

/** Waktu server sekarang (epoch ms). */
export function serverNow(): number {
  return Date.now();
}

/** Batas waktu (plus kelonggaran) sudah lewat? */
export function isPastDeadline(deadline: Date, now: number = Date.now()): boolean {
  return now > deadline.getTime() + GRACE_MS;
}
