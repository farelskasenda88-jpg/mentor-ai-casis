"use server";

// Server Action kuis & try out (langkah 4 "Tangan").
// - Admin/pelatih: membuat kuis/try out, mengisi soal acak dari bank soal, mengatur, menonaktifkan.
// - Siswa: mulai, simpan jawaban otomatis, kumpulkan. Nilai SELALU dihitung di server.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { PSIKO_LEVEL_LABEL, asPsikoLevel } from "@/lib/psikogram";
import { logActivity } from "@/lib/aktivitas";
import { canManageProgram } from "@/lib/akses";
import { SUBJECTS } from "@/lib/jadwal";
import { GRACE_MS, answersOf, finalizeAttempt, idsOf, startAttempt } from "@/lib/kuis-db";
import { normalizeChoice, shuffled } from "@/lib/penilaian";
import { KC_JENIS, KC_LIMITS, asKcConfig, cleanColumn, colKey, currentColumn, kcDurationMs, kcTotalItems, type KcConfig } from "@/lib/kecermatan";
import { parseKcRows } from "@/lib/kecermatan-excel";
import { parseKecermatanSheet } from "@/lib/kecermatan-impor";
import { readXlsx } from "@/lib/xlsx";
import { fieldErrors, type FormState } from "@/lib/validation";

const intField = (min: number, max: number, msg: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < min || n > max) {
        ctx.addIssue({ code: "custom", message: msg });
        return z.NEVER;
      }
      return n;
    });

const AssessmentSchema = z.object({
  programId: z.string().min(1),
  title: z.string().trim().min(3, { error: "Judul minimal 3 huruf." }).max(100),
  kind: z.enum(["KUIS", "TRYOUT"]),
  subject: z.enum(SUBJECTS),
  syllabusItemId: z.string().transform((v) => v || null),
  durationMinutes: intField(1, 300, "Durasi 1–300 menit."),
  maxAttempts: intField(0, 20, "Isi 0 (tanpa batas) sampai 20."),
  category: z.string().trim().max(60),
  count: intField(0, 300, "Jumlah soal 0–300."),
  shuffle: z.literal("on").optional(),
  showReview: z.literal("on").optional(),
});

function refreshProgram(slug: string, assessmentId?: string) {
  revalidatePath(`/admin/program/${slug}/kuis`);
  if (assessmentId) revalidatePath(`/admin/kuis/${assessmentId}`);
}

/** Ambil soal acak aktif dari bank soal yang belum ada di kuis. */
async function pickQuestions(programId: string, subject: string, category: string, count: number, exclude: string[]) {
  if (count <= 0) return [];
  const pool = await db.question.findMany({
    where: {
      programId,
      active: true,
      subject: subject as (typeof SUBJECTS)[number],
      ...(category ? { category } : {}),
      id: { notIn: exclude },
    },
    select: { id: true },
  });
  return shuffled(pool.map((q) => q.id)).slice(0, count);
}

const KcSchema = z.object({
  jenis: z.enum(KC_JENIS),
  kolom: intField(KC_LIMITS.kolom[0], KC_LIMITS.kolom[1], `Jumlah kolom ${KC_LIMITS.kolom.join("–")}.`),
  detik: intField(KC_LIMITS.detik[0], KC_LIMITS.detik[1], `Detik per kolom ${KC_LIMITS.detik.join("–")}.`),
  butir: intField(KC_LIMITS.butir[0], KC_LIMITS.butir[1], `Soal per kolom ${KC_LIMITS.butir.join("–")}.`),
});

function parseKc(formData: FormData) {
  return KcSchema.safeParse({
    jenis: formData.get("kcJenis"),
    kolom: formData.get("kcKolom"),
    detik: formData.get("kcDetik"),
    butir: formData.get("kcButir"),
  });
}

const DetikSchema = z.object({
  detik: intField(KC_LIMITS.detik[0], KC_LIMITS.detik[1], `Detik per kolom ${KC_LIMITS.detik.join("–")}.`),
});

type KcRead = { config: KcConfig } | { errors: Record<string, string[] | undefined> };

/**
 * Baca pengaturan kecermatan dari formulir. Sumber "UNGGAH" = soal tetap dari file Excel guru
 * (template soal kecermatan) atau teks lembar latihan (.txt). `current` = soal tetap yang sudah ada,
 * dipakai bila file tidak dipilih saat mengubah pengaturan.
 */
async function readKcForm(formData: FormData, current?: KcConfig | null): Promise<KcRead> {
  if (formData.get("kcSumber") !== "UNGGAH") {
    const kc = parseKc(formData);
    return kc.success ? { config: kc.data } : { errors: fieldErrors(kc.error) };
  }
  const d = DetikSchema.safeParse({ detik: formData.get("kcDetik") });
  if (!d.success) return { errors: fieldErrors(d.error) };
  const file = formData.get("kcFile");
  if (!(file instanceof File) || file.size === 0) {
    if (current?.paket) return { config: { ...current, detik: d.data.detik } };
    return { errors: { kcFile: ["Pilih file Excel soal kecermatan (unduh templatenya dulu)."] } };
  }
  if (file.size > 3 * 1024 * 1024) return { errors: { kcFile: ["File maks. 3 MB."] } };
  const buf = Buffer.from(await file.arrayBuffer());
  let columns, errors: string[], skipped: string[];
  if (/\.txt$/i.test(file.name)) {
    ({ columns, skipped } = parseKecermatanSheet(buf.toString("utf8")));
    errors = columns.length ? [] : ["Tidak ada soal yang terbaca dari file teks."];
  } else {
    try {
      ({ columns, errors, skipped } = parseKcRows(readXlsx(buf)));
    } catch {
      return { errors: { kcFile: ["File tidak bisa dibaca. Simpan sebagai Excel (.xlsx) dari template soal kecermatan."] } };
    }
  }
  const problems = [...errors, ...skipped];
  if (problems.length) {
    const more = problems.length > 8 ? [`…dan ${problems.length - 8} masalah lain.`] : [];
    return { errors: { kcFile: [`Perbaiki dulu file-nya (${problems.length} masalah):`, ...problems.slice(0, 8), ...more] } };
  }
  return {
    config: {
      jenis: "TETAP",
      kolom: columns.length,
      detik: d.data.detik,
      butir: Math.max(...columns.map((c) => c.items.length)),
      paket: columns,
      sumber: file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "Unggahan guru",
    },
  };
}

export async function createAssessment(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  if (formData.get("format") === "KECERMATAN") return createKecermatan(user, formData);
  const parsed = AssessmentSchema.safeParse({
    programId: formData.get("programId"),
    title: formData.get("title"),
    kind: formData.get("kind"),
    subject: formData.get("subject"),
    syllabusItemId: formData.get("syllabusItemId") ?? "",
    durationMinutes: formData.get("durationMinutes"),
    maxAttempts: formData.get("maxAttempts"),
    category: formData.get("category") ?? "",
    count: formData.get("count") ?? "0",
    shuffle: formData.get("shuffle") ?? undefined,
    showReview: formData.get("showReview") ?? undefined,
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { programId, category, count, shuffle, showReview, ...data } = parsed.data;
  const program = await db.program.findUnique({ where: { id: programId } });
  if (!program || !(await canManageProgram(user, programId))) return { message: "Program tidak ditemukan." };
  if (data.syllabusItemId) {
    const item = await db.syllabusItem.findFirst({ where: { id: data.syllabusItemId, programId } });
    if (!item) return { errors: { syllabusItemId: ["Materi tidak ditemukan di program ini."] } };
  }
  const ids = await pickQuestions(programId, data.subject, category, count, []);
  const a = await db.assessment.create({
    data: {
      ...data,
      programId,
      shuffle: !!shuffle,
      showReview: !!showReview,
      questions: { create: ids.map((questionId, i) => ({ questionId, position: i + 1 })) },
    },
  });
  await logActivity(user, "kuis.buat", `Membuat ${data.kind === "TRYOUT" ? "try out" : "kuis"} "${data.title}" (${ids.length} soal)`);
  refreshProgram(program.slug);
  redirect(`/admin/kuis/${a.id}?baru=${ids.length}`);
}

/** Tes kecermatan: soal dibuat otomatis, jadi tidak mengambil soal dari bank soal. */
async function createKecermatan(user: Awaited<ReturnType<typeof requireRole>>, formData: FormData): Promise<FormState> {
  const base = AssessmentSchema.pick({ programId: true, title: true, kind: true, syllabusItemId: true, maxAttempts: true }).safeParse({
    programId: formData.get("programId"),
    title: formData.get("title"),
    kind: formData.get("kind"),
    syllabusItemId: formData.get("syllabusItemId") ?? "",
    maxAttempts: formData.get("maxAttempts"),
  });
  const kc = await readKcForm(formData);
  if (!base.success || "errors" in kc)
    return { errors: { ...(base.success ? {} : fieldErrors(base.error)), ...("errors" in kc ? kc.errors : {}) } };
  const { programId, ...data } = base.data;
  const program = await db.program.findUnique({ where: { id: programId } });
  if (!program || !(await canManageProgram(user, programId))) return { message: "Program tidak ditemukan." };
  if (data.syllabusItemId) {
    const item = await db.syllabusItem.findFirst({ where: { id: data.syllabusItemId, programId } });
    if (!item) return { errors: { syllabusItemId: ["Materi tidak ditemukan di program ini."] } };
  }
  const config: KcConfig = kc.config;
  const a = await db.assessment.create({
    data: {
      ...data,
      programId,
      subject: "PSIKOTES",
      durationMinutes: Math.ceil(kcDurationMs(config) / 60_000),
      shuffle: false,
      showReview: true,
      kecermatan: config,
      psikoLevel: (formData.get("psikoLevel") as string) || "BINTARA",
    },
  });
  await logActivity(
    user,
    "kuis.buat",
    `Membuat tes kecermatan "${data.title}" (${config.paket ? "soal unggahan, " : ""}${config.kolom} kolom, ${kcTotalItems(config)} soal, ${config.detik} detik/kolom)`,
  );
  refreshProgram(program.slug);
  redirect(`/admin/kuis/${a.id}`);
}

/** Ubah pengaturan kecermatan. Dikunci bila sudah ada siswa yang mengerjakan (hasil lama dibuat dari pengaturan lama). */
export async function updateKecermatan(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const a = await db.assessment.findUnique({
    where: { id: String(formData.get("assessmentId") ?? "") },
    include: { program: true, _count: { select: { attempts: true } } },
  });
  const current = asKcConfig(a?.kecermatan);
  if (!a || !current || !(await canManageProgram(user, a.programId))) return { message: "Tes tidak ditemukan." };
  if (a._count.attempts > 0)
    return { message: "Sudah ada siswa yang mengerjakan, jadi pengaturan soal dikunci. Buat tes kecermatan baru bila perlu." };
  const kc = await readKcForm(formData, current);
  if ("errors" in kc) return { errors: kc.errors };
  await db.assessment.update({
    where: { id: a.id },
    data: { kecermatan: kc.config, durationMinutes: Math.ceil(kcDurationMs(kc.config) / 60_000) },
  });
  await logActivity(user, "kuis.ubah", `Mengubah pengaturan kecermatan "${a.title}"`);
  refreshProgram(a.program.slug, a.id);
  return {
    ok: true,
    message: kc.config.paket
      ? `Disimpan: ${kc.config.kolom} kolom, ${kcTotalItems(kc.config)} soal tetap.`
      : "Pengaturan kecermatan disimpan.",
  };
}

const AddSchema = z.object({
  assessmentId: z.string().min(1),
  category: z.string().trim().max(60),
  count: intField(1, 300, "Jumlah soal 1–300."),
});

export async function addRandomQuestions(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const parsed = AddSchema.safeParse({
    assessmentId: formData.get("assessmentId"),
    category: formData.get("category") ?? "",
    count: formData.get("count"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const a = await db.assessment.findUnique({
    where: { id: parsed.data.assessmentId },
    include: { program: true, questions: { select: { questionId: true, position: true } } },
  });
  if (!a || !(await canManageProgram(user, a.programId))) return { message: "Kuis tidak ditemukan." };
  const ids = await pickQuestions(
    a.programId,
    a.subject,
    parsed.data.category,
    parsed.data.count,
    a.questions.map((q) => q.questionId),
  );
  if (!ids.length) return { message: "Tidak ada soal aktif lain di bidang/kategori itu." };
  const start = Math.max(0, ...a.questions.map((q) => q.position));
  await db.assessmentQuestion.createMany({
    data: ids.map((questionId, i) => ({ assessmentId: a.id, questionId, position: start + i + 1 })),
  });
  await logActivity(user, "kuis.soal", `Menambah ${ids.length} soal ke "${a.title}"`);
  refreshProgram(a.program.slug, a.id);
  return {
    ok: true,
    message: `${ids.length} soal ditambahkan.${ids.length < parsed.data.count ? " (Soal di bank tidak cukup untuk jumlah yang diminta.)" : ""}`,
  };
}

export async function removeAssessmentQuestion(formData: FormData): Promise<void> {
  const user = await requireRole("ADMIN", "PELATIH");
  const id = String(formData.get("id") ?? "");
  const aq = await db.assessmentQuestion.findUnique({ where: { id }, include: { assessment: { include: { program: true } } } });
  if (!aq || !(await canManageProgram(user, aq.assessment.programId))) return;
  await db.assessmentQuestion.delete({ where: { id } });
  await logActivity(user, "kuis.soal-hapus", `Mengeluarkan satu soal dari "${aq.assessment.title}"`);
  refreshProgram(aq.assessment.program.slug, aq.assessmentId);
}

const SettingsSchema = AssessmentSchema.pick({
  title: true,
  syllabusItemId: true,
  durationMinutes: true,
  maxAttempts: true,
  shuffle: true,
  showReview: true,
}).extend({ assessmentId: z.string().min(1) });

export async function updateAssessment(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const parsed = SettingsSchema.safeParse({
    assessmentId: formData.get("assessmentId"),
    title: formData.get("title"),
    syllabusItemId: formData.get("syllabusItemId") ?? "",
    durationMinutes: formData.get("durationMinutes"),
    maxAttempts: formData.get("maxAttempts"),
    shuffle: formData.get("shuffle") ?? undefined,
    showReview: formData.get("showReview") ?? undefined,
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { assessmentId, shuffle, showReview, ...data } = parsed.data;
  const a = await db.assessment.findUnique({ where: { id: assessmentId }, include: { program: true } });
  if (!a || !(await canManageProgram(user, a.programId))) return { message: "Kuis tidak ditemukan." };
  if (data.syllabusItemId) {
    const item = await db.syllabusItem.findFirst({ where: { id: data.syllabusItemId, programId: a.programId } });
    if (!item) return { errors: { syllabusItemId: ["Materi tidak ditemukan di program ini."] } };
  }
  await db.assessment.update({ where: { id: a.id }, data: { ...data, shuffle: !!shuffle, showReview: !!showReview } });
  await logActivity(user, "kuis.ubah", `Mengubah pengaturan "${data.title}"`);
  refreshProgram(a.program.slug, a.id);
  return { ok: true, message: "Pengaturan disimpan." };
}

export async function toggleAssessment(formData: FormData): Promise<void> {
  const user = await requireRole("ADMIN", "PELATIH");
  const id = String(formData.get("id") ?? "");
  const a = await db.assessment.findUnique({ where: { id }, include: { program: true } });
  if (!a || !(await canManageProgram(user, a.programId))) return;
  await db.assessment.update({ where: { id }, data: { active: !a.active } });
  await logActivity(user, "kuis.status", `${a.active ? "Menutup" : "Membuka"} "${a.title}"`);
  refreshProgram(a.program.slug, a.id);
}

// ---------- siswa ----------

export async function startQuiz(formData: FormData): Promise<void> {
  const user = await requireRole("SISWA");
  const id = String(formData.get("assessmentId") ?? "");
  const r = await startAttempt(user.id, id);
  if (!r.ok) redirect(`/siswa/kuis/${encodeURIComponent(id)}?pesan=${encodeURIComponent(r.message)}`);
  redirect(`/siswa/kerjakan/${r.attemptId}`);
}

const AnswersSchema = z.record(z.string().max(40), z.string().max(5000));

async function ownOpenAttempt(studentId: string, attemptId: string) {
  return db.attempt.findFirst({
    where: { id: attemptId, studentId },
    include: { assessment: { select: { id: true } } },
  });
}

function cleanAnswers(raw: unknown, questionIds: string[], types: Map<string, string>) {
  const parsed = AnswersSchema.safeParse(raw);
  if (!parsed.success) return null;
  const allowed = new Set(questionIds);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    if (!allowed.has(k)) continue;
    const val = types.get(k) === "ESSAY" ? v.trim() : normalizeChoice(v);
    if (val) out[k] = val;
  }
  return out;
}

async function typesOf(ids: string[]) {
  const qs = await db.question.findMany({ where: { id: { in: ids } }, select: { id: true, type: true } });
  return new Map(qs.map((q) => [q.id, q.type as string]));
}

/** Simpan jawaban sementara (dipanggil otomatis tiap beberapa detik). */
export async function saveAnswers(
  attemptId: string,
  answers: unknown,
): Promise<{ ok: boolean; expired?: boolean }> {
  const user = await requireRole("SISWA");
  const t = await ownOpenAttempt(user.id, attemptId);
  if (!t || t.submittedAt) return { ok: false, expired: true };
  if (Date.now() > t.deadline.getTime() + GRACE_MS) return { ok: false, expired: true };
  const ids = idsOf(t.questionIds);
  const clean = cleanAnswers(answers, ids, await typesOf(ids));
  if (!clean) return { ok: false };
  await db.attempt.updateMany({ where: { id: t.id, submittedAt: null }, data: { answers: clean } });
  return { ok: true };
}

/** Kumpulkan. Jawaban yang dikirim setelah batas waktu diabaikan (dipakai jawaban tersimpan terakhir). */
export async function submitQuiz(attemptId: string, answers: unknown): Promise<void> {
  const user = await requireRole("SISWA");
  const t = await ownOpenAttempt(user.id, attemptId);
  if (!t) redirect("/siswa/nilai");
  if (!t.submittedAt) {
    const inTime = Date.now() <= t.deadline.getTime() + GRACE_MS;
    const ids = idsOf(t.questionIds);
    const clean = inTime ? cleanAnswers(answers, ids, await typesOf(ids)) : null;
    await finalizeAttempt(t.id, clean ?? answersOf(t.answers));
  }
  revalidatePath("/siswa/nilai");
    redirect(`/siswa/hasil/${t.id}`);
}

// ---------- siswa: tes kecermatan ----------
// Sangat ringan: peramban mengirim jawaban SATU KALI per kolom (teks pendek "ABEC…"), tanpa simpan otomatis
// berkala. 200 siswa x 10 kolom = 2.000 permintaan kecil dalam 10 menit (sekitar 3 per detik).

/** Kelonggaran waktu kirim per kolom (sinyal lambat / kiriman ulang). */
const KC_COLUMN_GRACE_MS = 90_000;

async function ownKcAttempt(studentId: string, attemptId: string) {
  const t = await db.attempt.findFirst({
    where: { id: attemptId, studentId },
    select: { id: true, startedAt: true, deadline: true, submittedAt: true, answers: true, seed: true, assessment: { select: { kecermatan: true } } },
  });
  const kc = t ? asKcConfig(t.assessment.kecermatan) : null;
  return t && kc && t.seed != null ? { t, kc } : null;
}

/** Gabungkan jawaban kolom yang masih boleh diterima (kolomnya sudah dimulai dan belum lewat batas + kelonggaran). */
function mergeKcColumns(
  kc: KcConfig,
  startedAt: Date,
  current: Record<string, string>,
  incoming: unknown,
  now: number,
): Record<string, string> {
  const out = { ...current };
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return out;
  const running = currentColumn(kc, startedAt.getTime(), now);
  for (let k = 0; k < kc.kolom; k++) {
    const v = cleanColumn((incoming as Record<string, unknown>)[colKey(k)], kc.butir);
    if (v == null || k > running) continue;
    const columnEnd = startedAt.getTime() + (k + 1) * kc.detik * 1000;
    if (now > columnEnd + KC_COLUMN_GRACE_MS) continue;
    if (v.length >= (out[colKey(k)]?.length ?? 0)) out[colKey(k)] = v;
  }
  return out;
}

/** Simpan jawaban kolom yang sudah selesai (dipanggil sekali tiap pergantian kolom). */
export async function saveKecermatan(attemptId: string, columns: unknown): Promise<{ ok: boolean; expired?: boolean }> {
  const user = await requireRole("SISWA");
  const found = await ownKcAttempt(user.id, String(attemptId));
  if (!found || found.t.submittedAt) return { ok: false, expired: true };
  const now = Date.now();
  if (now > found.t.deadline.getTime() + GRACE_MS) return { ok: false, expired: true };
  const merged = mergeKcColumns(found.kc, found.t.startedAt, answersOf(found.t.answers), columns, now);
  await db.attempt.updateMany({ where: { id: found.t.id, submittedAt: null }, data: { answers: merged } });
  return { ok: true };
}

/** Kumpulkan tes kecermatan (setelah kolom terakhir habis, atau siswa menekan Selesai). */
export async function submitKecermatan(attemptId: string, columns: unknown): Promise<void> {
  const user = await requireRole("SISWA");
  const found = await ownKcAttempt(user.id, String(attemptId));
  if (!found) redirect("/siswa/nilai");
  if (!found.t.submittedAt) {
    const merged = mergeKcColumns(found.kc, found.t.startedAt, answersOf(found.t.answers), columns, Date.now());
    await finalizeAttempt(found.t.id, merged);
  }
  revalidatePath("/siswa/nilai");
  redirect(`/siswa/hasil/${found.t.id}`);
}

const ThresholdRowsSchema = z
  .array(z.object({ category: z.string().trim().min(1).max(60), min: z.number().int().min(0).max(100000) }))
  .max(10);

/** Simpan ambang batas per subtes (mis. SKD: TWK 65, TIU 80, TKP 156). Baris kosong diabaikan. */
export async function setThresholds(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const a = await db.assessment.findUnique({ where: { id: String(formData.get("assessmentId") ?? "") }, include: { program: true } });
  if (!a || !(await canManageProgram(user, a.programId))) return { message: "Kuis tidak ditemukan." };
  const cats = formData.getAll("tCategory").map((v) => String(v).trim());
  const mins = formData.getAll("tMin").map((v) => String(v).trim());
  const rows: { category: string; min: number }[] = [];
  for (let i = 0; i < cats.length; i++) {
    if (!cats[i] && !mins[i]) continue;
    const min = Number(mins[i]);
    if (!cats[i] || mins[i] === "" || !Number.isInteger(min) || min < 0)
      return { message: `Baris ${i + 1}: isi nama subtes dan ambang berupa angka bulat.` };
    rows.push({ category: cats[i], min });
  }
  const parsed = ThresholdRowsSchema.safeParse(rows);
  if (!parsed.success) return { message: "Ambang batas tidak valid." };
  await db.assessment.update({ where: { id: a.id }, data: { thresholds: parsed.data } });
  await logActivity(
    user,
    "kuis.ambang",
    `Mengatur ambang batas "${a.title}": ${parsed.data.map((r) => `${r.category} ${r.min}`).join(", ") || "tanpa ambang"}`,
  );
  refreshProgram(a.program.slug, a.id);
  return { ok: true, message: parsed.data.length ? "Ambang batas disimpan." : "Ambang batas dihapus." };
}

/** Pilih jenjang psikogram Polri untuk try out psikotes (kosong = tidak dipakai). */
export async function setPsikoLevel(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const a = await db.assessment.findUnique({ where: { id: String(formData.get("assessmentId") ?? "") }, include: { program: true } });
  if (!a || !(await canManageProgram(user, a.programId))) return { message: "Kuis tidak ditemukan." };
  const raw = String(formData.get("psikoLevel") ?? "");
  const level = asPsikoLevel(raw);
  if (raw && !level) return { message: "Jenjang tidak dikenal." };
  await db.assessment.update({ where: { id: a.id }, data: { psikoLevel: level } });
  await logActivity(user, "kuis.psikogram", `Psikogram "${a.title}": ${level ? PSIKO_LEVEL_LABEL[level] : "tidak dipakai"}`);
  refreshProgram(a.program.slug, a.id);
  return { ok: true, message: level ? `Psikogram ${PSIKO_LEVEL_LABEL[level]} dipakai.` : "Psikogram tidak dipakai." };
}
