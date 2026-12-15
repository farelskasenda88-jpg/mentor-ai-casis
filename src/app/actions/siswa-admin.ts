"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logActivity } from "@/lib/aktivitas";
import { formatDateTimeWita } from "@/lib/date";
import { deleteAllSessionsFor } from "@/lib/session";
import type { FormState } from "@/lib/validation";
import { parseStudentRows, STUDENT_TEMPLATE_HEADER, type StudentDraft } from "@/lib/siswa-baru";
import { createStudents, type ConsentByAdmin, type CreatedStudent } from "@/lib/siswa-baru-db";
import { readXlsx } from "@/lib/xlsx";
import { parseCsv } from "@/lib/silabus";

const StatusSchema = z.object({
  userId: z.string().min(1),
  action: z.enum(["nonaktifkan", "aktifkan"]),
});

/**
 * Admin menonaktifkan atau mengaktifkan kembali akun SISWA.
 * Nonaktif = tidak bisa masuk, tetapi data & nilai tetap tersimpan (cocok untuk siswa berhenti).
 */
export async function setStudentStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("ADMIN");
  const parsed = StatusSchema.safeParse({ userId: formData.get("userId"), action: formData.get("action") });
  if (!parsed.success) return { message: "Permintaan tidak valid." };
  const { userId, action } = parsed.data;

  const student = await db.user.findFirst({
    where: { id: userId, role: "SISWA" },
    include: { guardians: { select: { status: true } } },
  });
  if (!student) return { message: "Siswa tidak ditemukan." };

  let status: "AKTIF" | "NONAKTIF" | "MENUNGGU_PERSETUJUAN_WALI" = "NONAKTIF";
  if (action === "aktifkan") {
    // Siswa di bawah umur yang orang tuanya belum setuju kembali ke status menunggu, bukan langsung aktif.
    const waitingConsent =
      student.guardians.length > 0 && !student.guardians.some((g) => g.status === "DISETUJUI");
    status = waitingConsent ? "MENUNGGU_PERSETUJUAN_WALI" : "AKTIF";
  }
  await db.user.update({
    where: { id: student.id },
    data: action === "aktifkan" ? { status, failedLogins: 0, lockedUntil: null } : { status },
  });
  if (action === "nonaktifkan") await deleteAllSessionsFor(student.id);

  await logActivity(
    admin,
    `siswa.${action}`,
    `${action === "nonaktifkan" ? "Menonaktifkan" : "Mengaktifkan kembali"} akun siswa ${student.name}`,
  );
  revalidatePath("/admin/siswa");
  revalidatePath("/admin");
  return {
    ok: true,
    message:
      action === "nonaktifkan"
        ? "Akun siswa dinonaktifkan. Data dan nilainya tetap tersimpan."
        : status === "AKTIF"
          ? "Akun siswa aktif kembali."
          : "Akun dibuka kembali, tetapi masih menunggu persetujuan orang tua.",
  };
}

const DeleteSchema = z.object({
  userId: z.string().min(1),
  confirm: z.string().trim(),
});

/**
 * Hapus PERMANEN akun siswa beserta pendaftaran program, nilai, dan data orang tua (UU PDP: hak hapus data).
 * Tidak bisa dibatalkan. Admin wajib mengetik HAPUS sebagai konfirmasi.
 * Riwayat aktivitas sengaja TIDAK menyimpan nama/nomor siswa, supaya data pribadinya benar-benar hilang.
 */
export async function deleteStudent(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("ADMIN");
  const parsed = DeleteSchema.safeParse({ userId: formData.get("userId"), confirm: formData.get("confirm") ?? "" });
  if (!parsed.success) return { message: "Permintaan tidak valid." };
  if (parsed.data.confirm.toUpperCase() !== "HAPUS") {
    return { message: "Ketik HAPUS (huruf besar) untuk memastikan." };
  }

  const student = await db.user.findFirst({
    where: { id: parsed.data.userId, role: "SISWA" },
    select: { id: true, createdAt: true, enrollments: { select: { program: { select: { name: true } } } } },
  });
  if (!student) return { message: "Siswa tidak ditemukan atau sudah dihapus." };

  // Sesi, tautan sandi, data orang tua, pendaftaran, dan nilai ikut terhapus (onDelete: Cascade).
  await db.user.delete({ where: { id: student.id } });

  const programs = [...new Set(student.enrollments.map((e) => e.program.name))].join(", ") || "tanpa program";
  await logActivity(
    admin,
    "siswa.hapus",
    `Menghapus permanen 1 akun siswa (${programs}, daftar ${formatDateTimeWita(student.createdAt)})`,
  );
  revalidatePath("/admin/siswa");
  revalidatePath("/admin");
  // Baris siswa sudah hilang dari daftar, jadi pesan berhasil ditampilkan di atas halaman.
  redirect("/admin/siswa?dihapus=1");
}

// ---------- Tambah siswa oleh admin (manual & impor Excel/CSV) ----------

export type AddStudentsState =
  | {
      ok?: boolean;
      message?: string;
      errors?: string[];
      skipped?: string[];
      created?: CreatedStudent[];
      programName?: string;
    }
  | undefined;

const MAX_STUDENT_FILE_BYTES = 2_000_000;

async function consentFromForm(formData: FormData, adminId: string): Promise<ConsentByAdmin> {
  if (formData.get("consent") !== "on") return null;
  const note = String(formData.get("consentNote") ?? "").trim().slice(0, 300);
  return { recordedById: adminId, note: note || "Persetujuan orang tua sudah diterima admin" };
}

async function finish(
  admin: Awaited<ReturnType<typeof requireRole>>,
  drafts: StudentDraft[],
  programId: string,
  formData: FormData,
  how: string,
): Promise<AddStudentsState> {
  const program = await db.program.findUnique({ where: { id: programId }, select: { id: true, name: true } });
  if (!program) return { message: "Pilih program." };
  let result;
  try {
    result = await createStudents(drafts, program.id, await consentFromForm(formData, admin.id));
  } catch (e) {
    console.error("Gagal membuat akun siswa", e);
    return { message: "Gagal menyimpan (mungkin ada nomor/email yang baru saja didaftarkan orang lain). Coba lagi." };
  }
  if (result.created.length) {
    const waiting = result.created.filter((c) => c.waiting).length;
    await logActivity(
      admin,
      "siswa.tambah",
      `Menambah ${result.created.length} siswa ${how} ke program ${program.name}${waiting ? ` (${waiting} menunggu persetujuan orang tua)` : ""}`,
    );
  }
  revalidatePath("/admin/siswa");
  revalidatePath("/admin");
  return { ok: result.created.length > 0, created: result.created, skipped: result.skipped, programName: program.name,
    message: result.created.length ? undefined : "Tidak ada akun baru yang dibuat." };
}

/** Admin menambah satu siswa. Sandi awal dibuat sistem dan ditampilkan sekali ke admin. */
export async function addStudent(_prev: AddStudentsState, formData: FormData): Promise<AddStudentsState> {
  const admin = await requireRole("ADMIN");
  const f = (k: string) => String(formData.get(k) ?? "");
  const { drafts, errors } = parseStudentRows([
    STUDENT_TEMPLATE_HEADER,
    [f("name"), f("phone"), f("email"), f("birthDate"), f("guardianName"), f("guardianPhone"), f("guardianRelationship")],
  ]);
  if (errors.length) return { errors: errors.map((e) => e.replace(/^Baris 2: /, "")) };
  return finish(admin, drafts.map((d) => ({ ...d, row: 0 })), f("programId"), formData, "secara manual");
}

/** Admin mengimpor banyak siswa sekaligus dari Excel (.xlsx) atau CSV, mis. data kontrak sekolah/dinas. */
export async function importStudents(_prev: AddStudentsState, formData: FormData): Promise<AddStudentsState> {
  const admin = await requireRole("ADMIN");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { message: "Pilih file Excel (.xlsx) atau CSV." };
  if (file.size > MAX_STUDENT_FILE_BYTES) return { message: "File terlalu besar (maks. 2 MB)." };
  const buf = Buffer.from(await file.arrayBuffer());
  let rows: string[][];
  try {
    rows = /\.csv$/i.test(file.name) ? parseCsv(buf.toString("utf8")) : readXlsx(buf);
  } catch (e) {
    return { message: `File tidak bisa dibaca: ${(e as Error).message} Simpan ulang sebagai .xlsx atau .csv.` };
  }
  const { drafts, errors } = parseStudentRows(rows);
  // Semua-atau-tidak-sama-sekali: perbaiki dulu semua baris yang salah supaya tidak ada siswa yang terlewat.
  if (errors.length) return { message: "Belum ada siswa yang diimpor. Perbaiki baris berikut lalu unggah ulang:", errors };
  return finish(admin, drafts, String(formData.get("programId") ?? ""), formData, `lewat impor file (${drafts.length} baris)`);
}
