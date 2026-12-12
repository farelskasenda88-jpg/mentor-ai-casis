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
