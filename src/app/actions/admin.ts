"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { POLICY_VERSION } from "@/lib/consent";
import { BCRYPT_COST } from "@/lib/password";
import { deleteAllSessionsFor } from "@/lib/session";
import { StaffPhoneSchema, StaffSchema, StaffStatusSchema, fieldErrors, type FormState } from "@/lib/validation";

const ManualConsentSchema = z.object({
  linkId: z.string().min(1),
  note: z.string().trim().min(5, { error: "Tulis bukti persetujuan, mis. 'Formulir bertanda tangan, 3 Des 2026'." }),
  consentPhoto: z.literal("on").optional(),
});

/** Admin mencatat persetujuan wali yang diberikan secara tertulis/tatap muka. */
export async function recordManualConsent(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("ADMIN");
  const parsed = ManualConsentSchema.safeParse({
    linkId: formData.get("linkId"),
    note: formData.get("note"),
    consentPhoto: formData.get("consentPhoto") ?? undefined,
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const link = await db.guardianLink.findFirst({
    where: { id: parsed.data.linkId, status: { in: ["MENUNGGU", "DITOLAK", "DITARIK"] } },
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
  revalidatePath("/admin");
  return { ok: true, message: "Persetujuan tercatat dan akun siswa aktif." };
}

/** Admin membuat akun pelatih atau admin lain. */
export async function createStaff(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("ADMIN");
  const parsed = StaffSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    role: formData.get("role"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const exists = await db.user.findUnique({ where: { phone: parsed.data.phone } });
  if (exists) return { errors: { phone: ["Nomor HP ini sudah terdaftar."] } };
  await db.user.create({
    data: {
      name: parsed.data.name,
      phone: parsed.data.phone,
      role: parsed.data.role,
      passwordHash: await bcrypt.hash(parsed.data.password, BCRYPT_COST),
    },
  });
  revalidatePath("/admin");
  return { ok: true, message: `Akun ${parsed.data.role === "ADMIN" ? "admin" : "pelatih"} dibuat.` };
}

/**
 * Admin mengganti nomor HP akun pelatih/admin (termasuk akun sendiri).
 * Dipakai mis. saat pindah dari nomor pribadi ke nomor admin resmi.
 * Kata sandi tidak berubah; login berikutnya memakai nomor baru.
 */
export async function updateStaffPhone(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("ADMIN");
  const parsed = StaffPhoneSchema.safeParse({
    userId: formData.get("userId"),
    phone: formData.get("phone"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { userId, phone } = parsed.data;

  const target = await db.user.findFirst({ where: { id: userId, role: { in: ["ADMIN", "PELATIH"] } } });
  if (!target) return { message: "Akun tidak ditemukan." };
  if (target.phone === phone) return { errors: { phone: ["Nomor ini sama dengan nomor sekarang."] } };

  const taken = await db.user.findUnique({ where: { phone } });
  if (taken) return { errors: { phone: ["Nomor HP ini sudah dipakai akun lain."] } };

  try {
    await db.user.update({ where: { id: target.id }, data: { phone } });
  } catch {
    // Jaga-jaga bila nomor yang sama didaftarkan bersamaan (aturan unik di database).
    return { errors: { phone: ["Nomor HP ini sudah dipakai akun lain."] } };
  }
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
      const target = await tx.user.findFirst({ where: { id: userId, role: { in: ["ADMIN", "PELATIH"] } } });
      if (!target) return "Akun tidak ditemukan.";
      if (action === "aktifkan") {
        await tx.user.update({
          where: { id: target.id },
          data: { status: "AKTIF", failedLogins: 0, lockedUntil: null },
        });
        return null;
      }
      if (target.role === "ADMIN" && target.status === "AKTIF") {
        const activeAdmins = await tx.user.count({ where: { role: "ADMIN", status: "AKTIF" } });
        if (activeAdmins <= 1) return "Ini admin aktif terakhir. Buat atau aktifkan admin lain dulu.";
      }
      await tx.user.update({ where: { id: target.id }, data: { status: "NONAKTIF" } });
      return null;
    },
    { isolationLevel: "Serializable" },
  );
  if (result) return { message: result };

  if (action === "nonaktifkan") await deleteAllSessionsFor(userId);
  revalidatePath("/admin");
  return { ok: true, message: action === "nonaktifkan" ? "Akun dinonaktifkan." : "Akun diaktifkan kembali." };
}
