"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { createSession, deleteAllSessionsFor } from "@/lib/session";
import { requireRole } from "@/lib/auth";
import { findInvite, POLICY_VERSION } from "@/lib/consent";
import { BCRYPT_COST } from "@/lib/password";
import { ConsentSchema, NewPasswordSchema, fieldErrors, type FormState } from "@/lib/validation";

/** Wali menyetujui atau menolak lewat tautan persetujuan. */
export async function decideConsent(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = ConsentSchema.safeParse({
    token: formData.get("token"),
    decision: formData.get("decision"),
    consentProgram: formData.get("consentProgram") ?? undefined,
    consentData: formData.get("consentData") ?? undefined,
    consentPhoto: formData.get("consentPhoto") ?? undefined,
    password: formData.get("password") ?? "",
  });
  if (!parsed.success) return { message: "Data formulir tidak lengkap. Muat ulang halaman." };
  const input = parsed.data;

  const link = await findInvite(input.token);
  if (!link) {
    return { message: "Tautan sudah tidak berlaku. Minta anak Anda membuat tautan baru." };
  }

  if (input.decision === "tolak") {
    await db.guardianLink.update({
      where: { id: link.id },
      data: { status: "DITOLAK", decidedAt: new Date(), inviteTokenHash: null, inviteExpiresAt: null },
    });
    return { ok: true, message: "Terima kasih. Pendaftaran tidak disetujui dan akun anak tidak diaktifkan." };
  }

  if (!input.consentProgram || !input.consentData) {
    return {
      errors: { consent: ["Dua persetujuan pertama wajib dicentang agar akun anak bisa aktif."] },
    };
  }

  // Akun wali: pakai yang sudah ada (nomor HP sama) atau buat baru.
  const existing = await db.user.findUnique({ where: { phone: link.guardianPhone } });
  let guardianId: string;
  if (existing) {
    if (existing.role !== "WALI") {
      return { message: "Nomor HP wali sudah dipakai akun lain. Hubungi admin Rumah Binlat." };
    }
    const ok = await bcrypt.compare(input.password, existing.passwordHash);
    if (!ok) {
      return {
        errors: { password: ["Nomor ini sudah punya akun wali. Masukkan kata sandi akun wali Anda."] },
      };
    }
    guardianId = existing.id;
  } else {
    const pw = NewPasswordSchema.safeParse({ password: input.password });
    if (!pw.success) return { errors: fieldErrors(pw.error) };
    const created = await db.user.create({
      data: {
        name: link.guardianName,
        phone: link.guardianPhone,
        passwordHash: await bcrypt.hash(pw.data.password, BCRYPT_COST),
        role: "WALI",
      },
    });
    guardianId = created.id;
  }

  await db.$transaction([
    db.guardianLink.update({
      where: { id: link.id },
      data: {
        status: "DISETUJUI",
        method: "TAUTAN_WALI",
        guardianId,
        consentProgram: true,
        consentData: true,
        consentPhoto: Boolean(input.consentPhoto),
        policyVersion: POLICY_VERSION,
        decidedAt: new Date(),
        inviteTokenHash: null,
        inviteExpiresAt: null,
      },
    }),
    db.user.update({ where: { id: link.studentId }, data: { status: "AKTIF" } }),
  ]);

  await createSession(guardianId);
  redirect("/wali?disetujui=1");
}

/** Wali menarik persetujuan: akun anak dinonaktifkan dan dikeluarkan dari semua perangkat. */
export async function revokeConsent(formData: FormData) {
  const wali = await requireRole("WALI");
  const linkId = String(formData.get("linkId") ?? "");
  const link = await db.guardianLink.findFirst({
    where: { id: linkId, guardianId: wali.id, status: "DISETUJUI" },
  });
  if (!link) return;
  await db.$transaction([
    db.guardianLink.update({
      where: { id: link.id },
      data: { status: "DITARIK", revokedAt: new Date() },
    }),
    db.user.update({ where: { id: link.studentId }, data: { status: "NONAKTIF" } }),
  ]);
  await deleteAllSessionsFor(link.studentId);
  revalidatePath("/wali");
}
