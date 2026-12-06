"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { POLICY_VERSION } from "@/lib/consent";
import { canManageStaff, creatableRoles } from "@/lib/peran";
import { logActivity } from "@/lib/aktivitas";
import { issuePasswordReset, resetWhatsappUrl, RESET_HOURS } from "@/lib/atur-sandi";
import { newToken } from "@/lib/tokens";
import { BCRYPT_COST } from "@/lib/password";
import { deleteAllSessionsFor } from "@/lib/session";
import { StaffPhoneSchema, StaffSchema, StaffStatusSchema, fieldErrors, type FormState } from "@/lib/validation";

const ManualConsentSchema = z.object({
  linkId: z.string().min(1),
  note: z
    .string()
    .trim()
    .max(300)
    .transform((v) => v || "Orang tua menyetujui lewat WhatsApp"),
  consentPhoto: z.literal("on").optional(),
});

/**
 * Admin mencatat bahwa orang tua sudah setuju (lewat WhatsApp, tertulis, atau tatap muka).
 * Catatan ini (siapa, kapan, cara) menjadi bukti persetujuan sesuai UU PDP.
 */
export async function recordManualConsent(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("ADMIN");
  const parsed = ManualConsentSchema.safeParse({
    linkId: formData.get("linkId"),
    note: formData.get("note") ?? "",
    consentPhoto: formData.get("consentPhoto") ?? undefined,
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const link = await db.guardianLink.findFirst({
    where: { id: parsed.data.linkId, status: { in: ["MENUNGGU", "DITOLAK", "DITARIK"] } },
    include: { student: { select: { name: true } } },
  });
  if (!link) return { message: "Data tidak ditemukan atau sudah diproses." };

  await db.$transaction([
    db.guardianLink.update({
      where: { id: link.id },
      data: {
        status: "DISETUJUI",
        method: "MANUAL_ADMIN",
        consentProgram: true,
        consentData: true,
        consentPhoto: Boolean(parsed.data.consentPhoto),
        policyVersion: POLICY_VERSION,
        decidedAt: new Date(),
        recordedById: admin.id,
        note: parsed.data.note,
        inviteTokenHash: null,
        inviteExpiresAt: null,
      },
    }),
    db.user.update({ where: { id: link.studentId }, data: { status: "AKTIF" } }),
  ]);
  await logActivity(admin, "persetujuan.catat", `Mencatat persetujuan orang tua untuk ${link.student.name} (${parsed.data.note})`);
  revalidatePath("/admin");
  return { ok: true, message: "Persetujuan tercatat dan akun siswa aktif." };
}

export type CreateStaffState = (NonNullable<FormState> & { url?: string; waUrl?: string }) | undefined;

/**
 * Admin membuat akun guru (Super Admin juga bisa membuat akun admin).
 * Tidak ada yang menentukan sandi orang lain: sistem membuat tautan "atur sandi" sekali pakai
 * yang dikirim ke WhatsApp pemilik akun.
 */
export async function createStaff(_prev: CreateStaffState, formData: FormData): Promise<CreateStaffState> {
  const actor = await requireRole("ADMIN");
  const parsed = StaffSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    role: formData.get("role"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  if (!creatableRoles(actor.role).includes(parsed.data.role)) {
    return { errors: { role: ["Hanya Super Admin (pemilik) yang bisa membuat akun admin."] } };
  }
  const exists = await db.user.findUnique({ where: { phone: parsed.data.phone } });
  if (exists) return { errors: { phone: ["Nomor HP ini sudah terdaftar."] } };
  const created = await db.user.create({
    data: {
      name: parsed.data.name,
      phone: parsed.data.phone,
      role: parsed.data.role,
      // Sandi acak yang tidak diketahui siapa pun; pemilik akun membuat sandinya sendiri lewat tautan.
      passwordHash: await bcrypt.hash(newToken(), BCRYPT_COST),
    },
  });
  const url = await issuePasswordReset(created.id, actor.id);
  const label = parsed.data.role === "ADMIN" ? "admin" : "guru";
  await logActivity(actor, "staf.buat", `Membuat akun ${label} ${created.name}`);
  revalidatePath("/admin");
  return {
    ok: true,
    url,
    waUrl: resetWhatsappUrl(created.phone, created.name, url),
    message: `Akun ${label} ${created.name} dibuat. Kirim tautan di bawah ke WhatsApp-nya agar ia membuat sandi sendiri (berlaku ${RESET_HOURS} jam, sekali pakai).`,
  };
}

/**
 * Admin mengganti nomor HP akun pelatih/admin (termasuk akun sendiri).
 * Dipakai mis. saat pindah dari nomor pribadi ke nomor admin resmi.
 * Kata sandi tidak berubah; login berikutnya memakai nomor baru.
 */
export async function updateStaffPhone(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireRole("ADMIN");
  const parsed = StaffPhoneSchema.safeParse({
    userId: formData.get("userId"),
    phone: formData.get("phone"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { userId, phone } = parsed.data;

  const target = await db.user.findFirst({ where: { id: userId, role: { in: ["SUPERADMIN", "ADMIN", "PELATIH"] } } });
  if (!target || (target.role === "SUPERADMIN" && actor.role !== "SUPERADMIN")) return { message: "Akun tidak ditemukan." };
  if (!canManageStaff(actor, target)) return { message: "Akun ini hanya bisa diubah oleh Super Admin." };
  if (target.phone === phone) return { errors: { phone: ["Nomor ini sama dengan nomor sekarang."] } };

  const taken = await db.user.findUnique({ where: { phone } });
  if (taken) return { errors: { phone: ["Nomor HP ini sudah dipakai akun lain."] } };

  try {
    await db.user.update({ where: { id: target.id }, data: { phone } });
  } catch {
    // Jaga-jaga bila nomor yang sama didaftarkan bersamaan (aturan unik di database).
    return { errors: { phone: ["Nomor HP ini sudah dipakai akun lain."] } };
  }
  await logActivity(actor, "staf.nomor", `Mengganti nomor HP akun ${target.name}`);
  revalidatePath("/admin");
  return { ok: true, message: "Nomor HP diganti. Mulai sekarang masuk dengan nomor baru." };
}

/**
 * Admin menonaktifkan atau mengaktifkan kembali akun pelatih/admin.
 * Akun nonaktif tidak bisa masuk dan langsung dikeluarkan dari semua perangkat.
 * Pengaman: admin tidak bisa menonaktifkan dirinya sendiri, dan admin aktif terakhir tidak bisa dinonaktifkan.
 */
export async function setStaffStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("ADMIN");
  const parsed = StaffStatusSchema.safeParse({
    userId: formData.get("userId"),
    action: formData.get("action"),
  });
  if (!parsed.success) return { message: "Permintaan tidak valid." };
  const { userId, action } = parsed.data;

  if (action === "nonaktifkan" && userId === admin.id) {
    return { message: "Anda tidak bisa menonaktifkan akun sendiri. Minta admin lain yang melakukannya." };
  }

  const result = await db.$transaction(
    async (tx) => {
      const target = await tx.user.findFirst({ where: { id: userId, role: { in: ["SUPERADMIN", "ADMIN", "PELATIH"] } } });
      if (!target || (target.role === "SUPERADMIN" && admin.role !== "SUPERADMIN"))
        return { ok: false as const, error: "Akun tidak ditemukan." };
      if (target.role === "SUPERADMIN") return { ok: false as const, error: "Akun Super Admin (pemilik) tidak bisa dinonaktifkan." };
      if (!canManageStaff(admin, target)) return { ok: false as const, error: "Akun admin hanya bisa diatur oleh Super Admin." };
      if (action === "aktifkan") {
        await tx.user.update({
          where: { id: target.id },
          data: { status: "AKTIF", failedLogins: 0, lockedUntil: null },
        });
        return { ok: true as const, name: target.name };
      }
      if (target.role === "ADMIN" && target.status === "AKTIF") {
        const activeAdmins = await tx.user.count({ where: { role: { in: ["ADMIN", "SUPERADMIN"] }, status: "AKTIF" } });
        if (activeAdmins <= 1) return { ok: false as const, error: "Ini admin aktif terakhir. Buat atau aktifkan admin lain dulu." };
      }
      await tx.user.update({ where: { id: target.id }, data: { status: "NONAKTIF" } });
      return { ok: true as const, name: target.name };
    },
    { isolationLevel: "Serializable" },
  );
  if (!result.ok) return { message: result.error };

  if (action === "nonaktifkan") await deleteAllSessionsFor(userId);
  await logActivity(admin, `staf.${action}`, `${action === "nonaktifkan" ? "Menonaktifkan" : "Mengaktifkan kembali"} akun ${result.name}`);
  revalidatePath("/admin");
  return { ok: true, message: action === "nonaktifkan" ? "Akun dinonaktifkan." : "Akun diaktifkan kembali." };
}
