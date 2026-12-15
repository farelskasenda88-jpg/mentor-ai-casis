"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireRole, requireRoleAllowingInitialPassword } from "@/lib/auth";
import { logActivity } from "@/lib/aktivitas";
import { canManageStaff } from "@/lib/peran";
import { BCRYPT_COST } from "@/lib/password";
import { createSession, deleteAllSessionsFor } from "@/lib/session";
import {
  findPasswordReset,
  issuePasswordReset,
  resetEmailUrl,
  resetText,
  resetWhatsappUrl,
  RESET_HOURS,
  SELF_RESET_COOLDOWN_MIN,
  SELF_RESET_DAILY_CAP,
} from "@/lib/atur-sandi";
import { emailEnabled, sendEmail } from "@/lib/email";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { hashToken } from "@/lib/tokens";
import { fieldErrors, NewPasswordSchema, type FormState } from "@/lib/validation";

const ROLE_TEXT = { SISWA: "siswa", WALI: "orang tua/wali", PELATIH: "guru", ADMIN: "admin", SUPERADMIN: "super admin" } as const;

export type ResetLinkState =
  | (NonNullable<FormState> & { url?: string; waUrl?: string; mailUrl?: string; who?: string })
  | undefined;

/** Admin membuat tautan atur ulang sandi untuk akun lain berdasarkan nomor HP atau email. */
export async function createResetLink(_prev: ResetLinkState, formData: FormData): Promise<ResetLinkState> {
  const admin = await requireRole("ADMIN");
  const raw = String(formData.get("phone") ?? "").trim();
  const isEmail = raw.includes("@");
  const phone = isEmail ? null : normalizePhone(raw);
  if (!isEmail && !phone) {
    return { errors: { phone: ["Nomor HP atau email tidak valid. Contoh: 0812 3456 7890 atau nama@gmail.com"] } };
  }
  const target = await db.user.findUnique({
    where: phone ? { phone } : { email: raw.toLowerCase() },
    select: { id: true, name: true, role: true, status: true, phone: true, email: true },
  });
  // Akun Super Admin disembunyikan dari admin lain: diperlakukan seperti tidak ada.
  if (!target || (target.role === "SUPERADMIN" && admin.role !== "SUPERADMIN")) {
    return { errors: { phone: [isEmail ? "Tidak ada akun dengan email ini." : "Tidak ada akun dengan nomor HP ini."] } };
  }
  if (target.id === admin.id) {
    return { message: "Untuk akun Anda sendiri, pakai menu Ganti kata sandi (setelah masuk)." };
  }
  if ((target.role === "ADMIN" || target.role === "SUPERADMIN") && !canManageStaff(admin, target)) {
    return { message: "Tautan atur ulang sandi untuk akun admin hanya bisa dibuat oleh Super Admin." };
  }
  if (target.status === "NONAKTIF") {
    return { message: "Akun ini nonaktif. Aktifkan dulu akunnya sebelum membuat tautan." };
  }
  const url = await issuePasswordReset(target.id, admin.id);
  await logActivity(admin, "sandi.tautan", `Membuat tautan atur ulang sandi untuk ${target.name} (${ROLE_TEXT[target.role]})`);
  return {
    ok: true,
    url,
    waUrl: resetWhatsappUrl(target.phone, target.name, url),
    // Email hanya bila akun memang mencantumkan email; dikirim dari aplikasi email admin (gratis).
    mailUrl: target.email ? resetEmailUrl(target.email, target.name, url) : undefined,
    who: `${target.name} (${ROLE_TEXT[target.role]}, ${formatPhone(target.phone)})`,
    message: `Tautan dibuat, berlaku ${RESET_HOURS} jam dan sekali pakai.`,
  };
}

const EmailSchema = z.object({ email: z.email({ error: "Email tidak valid. Contoh: nama@gmail.com" }) });

/**
 * Halaman publik "Lupa kata sandi": siswa mengetik email akunnya, tautan atur ulang terkirim otomatis.
 * Tidak memakai requireRole karena penggunanya memang belum bisa masuk (sama seperti login).
 * Jawaban selalu sama, baik email terdaftar maupun tidak, supaya orang lain tidak bisa menebak
 * email siapa yang terdaftar (perlindungan data siswa, UU PDP).
 */
export async function requestResetByEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!emailEnabled()) return { message: "Pengiriman email belum aktif. Hubungi admin lewat WhatsApp." };
  const parsed = EmailSchema.safeParse({ email: String(formData.get("email") ?? "").trim() });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const email = parsed.data.email.toLowerCase();
  const done: FormState = {
    ok: true,
    message: `Jika email ini terdaftar, tautan untuk membuat kata sandi baru sudah dikirim. Cek kotak masuk dan folder Spam. Tautan berlaku ${RESET_HOURS} jam.`,
  };

  const now = Date.now();
  const sentToday = await db.passwordReset.count({
    where: { createdById: null, createdAt: { gt: new Date(now - 24 * 60 * 60 * 1000) } },
  });
  if (sentToday >= SELF_RESET_DAILY_CAP) {
    return { message: "Pengiriman email hari ini sedang penuh. Silakan hubungi admin lewat WhatsApp." };
  }

  const user = await db.user.findUnique({ where: { email }, select: { id: true, name: true, role: true, status: true } });
  // Akun admin tidak bisa atur ulang sendiri lewat email (minta ke Super Admin), demi keamanan panel admin.
  if (!user || user.status === "NONAKTIF" || user.role === "ADMIN" || user.role === "SUPERADMIN") return done;
  const recent = await db.passwordReset.count({
    where: { userId: user.id, createdById: null, createdAt: { gt: new Date(now - SELF_RESET_COOLDOWN_MIN * 60_000) } },
  });
  if (recent > 0) return done;

  const url = await issuePasswordReset(user.id, null);
  await sendEmail({
    to: email,
    subject: "Tautan kata sandi baru Mentor AI (Rumah Binlat)",
    text:
      resetText(user.name, url) +
      "\n\nJika Anda tidak meminta kata sandi baru, abaikan email ini. Kata sandi lama tetap berlaku.\n\nRumah Binlat",
  });
  return done;
}

const ResetSchema = NewPasswordSchema.extend({ confirm: z.string() }).refine((d) => d.password === d.confirm, {
  path: ["confirm"],
  error: "Ulangi kata sandi yang sama.",
});

/** Pemilik akun membuat sandi baru dari tautan atur ulang. Semua sesi lama dikeluarkan. */
export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const reset = await findPasswordReset(token);
  if (!reset) return { message: "Tautan sudah tidak berlaku atau sudah dipakai. Minta tautan baru ke admin." };
  const parsed = ResetSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const passwordHash = await bcrypt.hash(parsed.data.password, BCRYPT_COST);
  // Tandai terpakai dulu (dijaga usedAt null) agar tautan tidak bisa dipakai dua kali bersamaan.
  const claimed = await db.passwordReset.updateMany({
    where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (claimed.count !== 1) return { message: "Tautan sudah dipakai. Minta tautan baru ke admin." };
  await db.user.update({
    where: { id: reset.userId },
    data: { passwordHash, failedLogins: 0, lockedUntil: null, mustChangePassword: false },
  });
  await deleteAllSessionsFor(reset.userId);
  redirect("/masuk?sandi=baru");
}

const ChangeSchema = NewPasswordSchema.extend({ current: z.string().min(1, { error: "Isi kata sandi lama." }), confirm: z.string() }).refine(
  (d) => d.password === d.confirm,
  { path: ["confirm"], error: "Ulangi kata sandi baru yang sama." },
);

/** Pengguna yang sudah masuk mengganti sandinya sendiri. Perangkat lain ikut dikeluarkan. */
export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRoleAllowingInitialPassword("SISWA", "WALI", "PELATIH", "ADMIN");
  const parsed = ChangeSchema.safeParse({
    current: formData.get("current"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const row = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!row || !(await bcrypt.compare(parsed.data.current, row.passwordHash))) {
    return { errors: { current: ["Kata sandi lama salah."] } };
  }
  if (parsed.data.current === parsed.data.password) {
    return { errors: { password: ["Kata sandi baru harus berbeda dari yang lama."] } };
  }
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(parsed.data.password, BCRYPT_COST), mustChangePassword: false },
  });
  await db.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { expiresAt: new Date() } });
  await deleteAllSessionsFor(user.id);
  await createSession(user.id);
  return { ok: true, message: "Kata sandi sudah diganti. Perangkat lain yang memakai akun ini sudah dikeluarkan." };
}
