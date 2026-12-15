import "server-only";
import { db } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { accessState, todayDate, type ScheduledSession } from "./jadwal";
import { loadEnrollmentSchedule, type StudentSchedule } from "./jadwal-db";
import type { QuestionOption, QuestionType } from "./bank-soal";
import { asKcConfig, gradeKecermatan, kcDurationMs, kcTotalItems, newSeed, type KcConfig } from "./kecermatan";
import {
  latestScore,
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
    // Latihan bebas (tidak terikat materi) terbuka sejak siswa terdaftar dan jadwalnya lengkap, tanpa menunggu
    // tanggal mulai kelas (keputusan pemilik 15 Des 2026: siswa bisa pemanasan, mis. tes kecermatan).
    if (today > schedule.lastDay) return { state: "berakhir", opensOn: schedule.start };
    return { state: "terbuka", opensOn: today < schedule.start ? today : schedule.start };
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

export type StudentAssessmentRow = {
  id: string;
  title: string;
  kind: "KUIS" | "TRYOUT";
  subject: ScheduledSession["subject"];
  durationMinutes: number;
  questionCount: number;
  maxAttempts: number;
  syllabusItemId: string | null;
  availability: Availability;
  attemptsUsed: number;
  inProgressId: string | null;
  /** Nilai pengerjaan terakhir yang dikumpulkan (yang dipakai di rekap). */
  latest: number | null;
  lastAttemptId: string | null;
  /** Tes kecermatan (soal dibuat otomatis); null = kuis/try out biasa. */
  kecermatan: KcConfig | null;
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
  const now = Date.now();
  const rows: StudentAssessmentRow[] = [];
  for (const a of list) {
    const av = availability(a, schedule, today);
    const kc = asKcConfig(a.kecermatan);
    if (av.state === "tidak-ada" || (a._count.questions === 0 && !kc)) continue;
    const inProgress = a.attempts.find((t) => !t.submittedAt && t.deadline.getTime() + GRACE_MS > now);
    const done = a.attempts.filter((t) => t.submittedAt);
    rows.push({
      id: a.id,
      title: a.title,
      kind: a.kind,
      subject: a.subject,
      durationMinutes: a.durationMinutes,
      questionCount: kc ? kcTotalItems(kc) : a._count.questions,
      maxAttempts: a.maxAttempts,
      syllabusItemId: a.syllabusItemId,
      availability: av,
      attemptsUsed: a.attempts.length,
      inProgressId: inProgress?.id ?? null,
      latest: latestScore(done),
      lastAttemptId: done[0]?.id ?? null,
      kecermatan: kc,
    });
  }
  return rows;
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
  const kc = a ? asKcConfig(a.kecermatan) : null;
  if (!a || (!a.questions.length && !kc)) return { ok: false, message: "Kuis tidak ditemukan." };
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

  if (kc) {
    // Kecermatan: cukup simpan seed; soal dibuat di peramban. Waktu = jumlah kolom x detik per kolom.
    const t = await db.attempt.create({
      data: {
        assessmentId: a.id,
        studentId,
        enrollmentId: schedule.enrollmentId,
        startedAt: new Date(now),
        deadline: new Date(now + kcDurationMs(kc)),
        questionIds: [],
        seed: newSeed(),
      },
      select: { id: true },
    });
    return { ok: true, attemptId: t.id };
  }

  const ids = a.questions.map((q) => q.questionId);
  const created = await db.attempt.create({
    data: {
      assessmentId: a.id,
      studentId,
      enrollmentId: schedule.enrollmentId,
      deadline: new Date(now + a.durationMinutes * 60_000),
      questionIds: a.shuffle ? shuffled(ids) : ids,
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
  const t = await db.attempt.findUnique({
    where: { id: attemptId },
    include: { assessment: { select: { kecermatan: true } } },
  });
  if (!t || t.submittedAt) return t;
  const final = answers ?? answersOf(t.answers);
  const kc = asKcConfig(t.assessment.kecermatan);
  if (kc && t.seed != null) {
    const r = gradeKecermatan(kc, t.seed, final);
    await db.attempt.updateMany({
      where: { id: t.id, submittedAt: null },
      data: {
        answers: final,
        submittedAt: new Date(Math.min(Date.now(), t.deadline.getTime() + GRACE_MS)),
        score: r.score,
        points: r.benar,
        maxPoints: kcTotalItems(kc),
        correct: r.benar,
        breakdown: r.breakdown,
        needsGrading: false,
      },
    });
    return db.attempt.findUnique({ where: { id: t.id } });
  }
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
  if (!t || !t.submittedAt || t.seed != null) return; // kecermatan tidak punya essay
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

/** Rekap nilai satu pendaftaran: nilai terakhir tiap kuis/try out + nilai dari pelatih + titik lemah. */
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
  // attempts urut dari yang terakhir dikumpulkan: yang pertama ditemui = nilai terakhir.
  const best = new Map<string, (typeof attempts)[number]>();
  for (const t of attempts) if (!best.has(t.assessmentId)) best.set(t.assessmentId, t);
  const rows: ScoreRow[] = [
    ...[...best.values()].map((t) => ({
      key: t.assessmentId,
      title: t.assessment.title,
      kind: t.assessment.kind,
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
      select: { score: true, submittedAt: true, assessment: { select: { syllabusItemId: true } } },
    }),
    db.manualScore.findMany({ where: { enrollmentId, syllabusItemId: { in: ids } } }),
  ]);
  const parts: PlacementPart[] = items.map((i) => {
    const m = manual.find((x) => x.syllabusItemId === i.id);
    const fromQuiz = latestScore(attempts.filter((t) => t.assessment.syllabusItemId === i.id));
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
