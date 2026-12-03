"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { POLICY_VERSION } from "@/lib/consent";
import { BCRYPT_COST } from "@/lib/password";
import { StaffSchema, fieldErrors, type FormState } from "@/lib/validation";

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
