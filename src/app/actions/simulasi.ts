"use server";

// Server Action Simulasi Cepat (fitur dari aplikasi lama): admin/pelatih membuat dan mengatur latihan singkat.
// Soal tidak dipilih saat membuat: tiap kali siswa mulai, sistem mengambil soal acak dari bank soal
// bidang + kategori yang dipilih, sehingga soal baru di bank langsung ikut terpakai.

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { canManageProgram } from "@/lib/akses";
import { SUBJECTS } from "@/lib/jadwal";
import { fieldErrors, type FormState } from "@/lib/validation";

const int = (min: number, max: number, msg: string) =>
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

const Base = z.object({
  title: z.string().trim().min(3, { error: "Judul minimal 3 huruf." }).max(100),
  drawCategory: z
    .string()
    .trim()
    .max(60)
    .transform((v) => v || null),
  drawCount: int(1, 100, "Jumlah soal 1–100."),
  durationMinutes: int(1, 180, "Durasi 1–180 menit."),
  showReview: z.literal("on").optional(),
});

const CreateSchema = Base.extend({ programId: z.string().min(1), subject: z.enum(SUBJECTS) });
const UpdateSchema = Base.extend({ id: z.string().min(1) });

const read = (f: FormData, keys: string[]) => Object.fromEntries(keys.map((k) => [k, f.get(k) ?? (k === "showReview" ? undefined : "")]));

function refresh(slug: string) {
  revalidatePath(`/admin/program/${slug}/simulasi`);
}

export async function createSimulasi(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const parsed = CreateSchema.safeParse(
    read(formData, ["programId", "subject", "title", "drawCategory", "drawCount", "durationMinutes", "showReview"]),
  );
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { programId, showReview, ...data } = parsed.data;
  const program = await db.program.findUnique({ where: { id: programId } });
  if (!program || !(await canManageProgram(user, programId))) return { message: "Program tidak ditemukan." };
  const pool = await db.question.count({
    where: { programId, subject: data.subject, active: true, ...(data.drawCategory ? { category: data.drawCategory } : {}) },
  });
  await db.assessment.create({
    data: { ...data, programId, kind: "SIMULASI", maxAttempts: 0, shuffle: true, showReview: !!showReview },
  });
  refresh(program.slug);
  return {
    ok: true,
    message: pool
      ? `Simulasi dibuat. Bank soal berisi ${pool} soal aktif untuk pilihan ini.`
      : "Simulasi dibuat, tetapi bank soal untuk pilihan ini masih kosong; siswa belum melihatnya sampai soal diimpor.",
  };
}

export async function updateSimulasi(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const parsed = UpdateSchema.safeParse(read(formData, ["id", "title", "drawCategory", "drawCount", "durationMinutes", "showReview"]));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { id, showReview, ...data } = parsed.data;
  const a = await db.assessment.findUnique({ where: { id }, include: { program: true } });
  if (!a || a.kind !== "SIMULASI" || !(await canManageProgram(user, a.programId))) return { message: "Simulasi tidak ditemukan." };
  await db.assessment.update({ where: { id }, data: { ...data, showReview: !!showReview } });
  refresh(a.program.slug);
  return { ok: true, message: "Disimpan." };
}

export async function toggleSimulasi(formData: FormData): Promise<void> {
  const user = await requireRole("ADMIN", "PELATIH");
  const id = String(formData.get("id") ?? "");
  const a = await db.assessment.findUnique({ where: { id }, include: { program: true } });
  if (!a || a.kind !== "SIMULASI" || !(await canManageProgram(user, a.programId))) return;
  await db.assessment.update({ where: { id }, data: { active: !a.active } });
  refresh(a.program.slug);
}
