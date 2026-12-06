"use server";

// Server Action nilai (langkah 4 "Tangan"):
// - pelatih/admin: nilai jasmani & tes di luar aplikasi, nilai essay;
// - admin: menetapkan Kelas A/B dari usulan sistem, ambang penempatan, pelatih per kelas.

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logActivity } from "@/lib/aktivitas";
import { canSeeEnrollment } from "@/lib/akses";
import { idsOf, numbersOf, regradeAttempt } from "@/lib/kuis-db";
import { fieldErrors, type FormState } from "@/lib/validation";

const scoreField = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = Number(v.replace(",", "."));
    if (v === "" || !Number.isFinite(n) || n < 0 || n > 100) {
      ctx.addIssue({ code: "custom", message: "Nilai 0–100." });
      return z.NEVER;
    }
    return Math.round(n * 100) / 100;
  });

function refreshScores(classGroupId?: string | null) {
  revalidatePath("/pelatih");
  if (classGroupId) revalidatePath(`/pelatih/kelas/${classGroupId}`);
  revalidatePath("/admin");
}

const ManualSchema = z.object({
  enrollmentId: z.string().min(1),
  syllabusItemId: z.string().min(1),
  score: scoreField,
  note: z.string().trim().max(200).optional().default(""),
});

/** Nilai tes yang dilakukan di luar aplikasi (mis. tes kesamaptaan). Kosongkan untuk menghapus. */
export async function setManualScore(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const enrollmentId = String(formData.get("enrollmentId") ?? "");
  const syllabusItemId = String(formData.get("syllabusItemId") ?? "");
  if (!(await canSeeEnrollment(user, enrollmentId))) return { message: "Siswa tidak ditemukan di kelas Anda." };
  const e = await db.enrollment.findUnique({ where: { id: enrollmentId }, include: { student: { select: { name: true } } } });
  const item = await db.syllabusItem.findFirst({ where: { id: syllabusItemId, programId: e?.programId } });
  if (!e || !item) return { message: "Data tidak ditemukan." };

  if (String(formData.get("score") ?? "").trim() === "") {
    await db.manualScore.deleteMany({ where: { enrollmentId, syllabusItemId } });
    await logActivity(user, "nilai.hapus", `Menghapus nilai "${item.topic}" ${e.student.name}`);
    refreshScores(e.classGroupId);
    return { ok: true, message: "Nilai dihapus." };
  }
  const parsed = ManualSchema.safeParse({
    enrollmentId,
    syllabusItemId,
    score: formData.get("score"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const data = { score: parsed.data.score, note: parsed.data.note || null, recordedById: user.id };
  await db.manualScore.upsert({
    where: { enrollmentId_syllabusItemId: { enrollmentId, syllabusItemId } },
    update: data,
    create: { ...data, enrollmentId, syllabusItemId },
  });
  await logActivity(user, "nilai.isi", `Mengisi nilai "${item.topic}" ${e.student.name}: ${parsed.data.score}`);
  refreshScores(e.classGroupId);
  return { ok: true, message: "Tersimpan." };
}

const EssaySchema = z.object({ attemptId: z.string().min(1), questionId: z.string().min(1), points: z.string().trim() });

/** Pelatih memberi poin untuk jawaban essay; nilai pengerjaan dihitung ulang. */
export async function gradeEssay(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const parsed = EssaySchema.safeParse({
    attemptId: formData.get("attemptId"),
    questionId: formData.get("questionId"),
    points: formData.get("points"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const t = await db.attempt.findUnique({ where: { id: parsed.data.attemptId }, include: { enrollment: true } });
  if (!t || !t.submittedAt || !(await canSeeEnrollment(user, t.enrollmentId))) return { message: "Data tidak ditemukan." };
  if (!idsOf(t.questionIds).includes(parsed.data.questionId)) return { message: "Soal tidak ada di pengerjaan ini." };
  const q = await db.question.findUnique({ where: { id: parsed.data.questionId } });
  if (!q || q.type !== "ESSAY") return { message: "Bukan soal essay." };
  const n = Number(parsed.data.points.replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > q.weight) return { errors: { points: [`Poin 0–${q.weight}.`] } };
  await db.attempt.update({
    where: { id: t.id },
    data: { essayPoints: { ...numbersOf(t.essayPoints), [q.id]: n } },
  });
  await regradeAttempt(t.id);
  await logActivity(user, "nilai.essay", `Menilai jawaban essay (pengerjaan ${t.id.slice(-6)})`);
  refreshScores(t.enrollment.classGroupId);
  return { ok: true, message: "Poin essay disimpan." };
}

const PlacementSchema = z.object({ enrollmentId: z.string().min(1), level: z.enum(["A", "B"]) });

/** Admin menetapkan Kelas A/B (biasanya mengikuti usulan sistem). Jadwal siswa ikut menyesuaikan. */
export async function applyPlacement(formData: FormData): Promise<void> {
  const actor = await requireRole("ADMIN");
  const parsed = PlacementSchema.safeParse({ enrollmentId: formData.get("enrollmentId"), level: formData.get("level") });
  if (!parsed.success) return;
  const e = await db.enrollment.update({
    where: { id: parsed.data.enrollmentId },
    data: { level: parsed.data.level, placedAt: new Date() },
    include: { program: true, student: { select: { name: true } } },
  });
  await logActivity(actor, "siswa.tingkat", `Menetapkan ${e.student.name} ke Kelas ${parsed.data.level}`);
  revalidatePath(`/admin/program/${e.program.slug}`);
  revalidatePath(`/admin/program/${e.program.slug}/nilai`);
  refreshScores(e.classGroupId);
}

const PassSchema = z.object({
  programId: z.string().min(1),
  placementPassScore: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 100) {
        ctx.addIssue({ code: "custom", message: "Ambang 0–100." });
        return z.NEVER;
      }
      return n;
    }),
});

export async function setPassScore(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireRole("ADMIN");
  const parsed = PassSchema.safeParse({
    programId: formData.get("programId"),
    placementPassScore: formData.get("placementPassScore"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const p = await db.program.update({
    where: { id: parsed.data.programId },
    data: { placementPassScore: parsed.data.placementPassScore },
  });
  await logActivity(actor, "program.ambang", `Mengubah ambang penempatan ${p.name} menjadi ${p.placementPassScore}`);
  revalidatePath(`/admin/program/${p.slug}/nilai`);
  return { ok: true, message: `Ambang penempatan: ${p.placementPassScore}.` };
}

/** Admin memilih pelatih yang memegang sebuah kelas. */
export async function setClassCoaches(formData: FormData): Promise<void> {
  const actor = await requireRole("ADMIN");
  const classGroupId = String(formData.get("classGroupId") ?? "");
  const ids = formData.getAll("coachIds").map(String);
  const coaches = await db.user.findMany({ where: { id: { in: ids }, role: "PELATIH" }, select: { id: true } });
  const cls = await db.classGroup.update({
    where: { id: classGroupId },
    data: { coaches: { set: coaches.map((c) => ({ id: c.id })) } },
    include: { program: true },
  });
  await logActivity(actor, "kelas.guru", `Mengatur guru kelas ${cls.name} (${coaches.length} guru)`);
  revalidatePath(`/admin/kelas/${cls.id}`);
  revalidatePath("/pelatih");
}
