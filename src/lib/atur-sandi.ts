import "server-only";
import { db } from "./db";
import { hashToken, newToken } from "./tokens";
import { appUrl } from "./consent";
import { normalizePhone } from "./phone";

/** Tautan atur ulang sandi berlaku 24 jam dan hanya bisa dipakai sekali. */
export const RESET_HOURS = 24;

/** Membuat tautan baru; tautan lama milik akun yang sama yang belum dipakai langsung dimatikan. */
/** createdById = admin pembuat; null = diminta sendiri oleh pemilik akun (lewat email otomatis). */
export async function issuePasswordReset(userId: string, createdById: string | null): Promise<string> {
  const token = newToken();
  const now = new Date();
  await db.$transaction([
    db.passwordReset.updateMany({ where: { userId, usedAt: null }, data: { expiresAt: now } }),
    db.passwordReset.create({
      data: {
        userId,
        createdById,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + RESET_HOURS * 60 * 60 * 1000),
      },
    }),
  ]);
  return `${appUrl()}/atur-sandi/${token}`;
}

/** Mencari tautan yang masih berlaku (belum dipakai, belum kedaluwarsa, akun tidak nonaktif). */
export async function findPasswordReset(token: string) {
  if (!token || token.length > 100) return null;
  const reset = await db.passwordReset.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, name: true, role: true, status: true } } },
  });
  if (!reset || reset.usedAt || reset.expiresAt.getTime() <= Date.now()) return null;
  if (reset.user.status === "NONAKTIF") return null;
  return reset;
}

export function resetText(name: string, url: string): string {
  return (
    `Halo ${name}, ini tautan untuk membuat kata sandi baru akun Mentor AI (Rumah Binlat): ${url} ` +
    `Tautan berlaku ${RESET_HOURS} jam dan hanya bisa dipakai sekali. Jangan bagikan tautan ini ke orang lain.`
  );
}

/** Pesan WhatsApp siap kirim berisi tautan atur ulang sandi. */
export function resetWhatsappUrl(phone: string, name: string, url: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(resetText(name, url))}`;
}

/**
 * Email siap kirim (mailto:) berisi tautan atur ulang sandi. Dibuka di aplikasi email admin
 * (Gmail/HP), jadi tanpa biaya dan tanpa layanan email tambahan. Email otomatis menyusul nanti.
 */
export function resetEmailUrl(email: string, name: string, url: string): string {
  const subject = "Tautan kata sandi baru Mentor AI (Rumah Binlat)";
  const body =
    resetText(name, url) +
    "\n\nJika Anda tidak meminta kata sandi baru, abaikan email ini dan hubungi admin Rumah Binlat.";
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Nomor WhatsApp admin Rumah Binlat dari pemilik (15 Des 2026), dipakai bila ADMIN_WHATSAPP kosong. */
export const DEFAULT_ADMIN_WHATSAPP = "0813 4188 9769";

/** Nomor WhatsApp admin (variabel ADMIN_WHATSAPP; bila kosong memakai nomor bawaan di atas). */
export function adminWhatsapp(): string | null {
  const raw = process.env.ADMIN_WHATSAPP || DEFAULT_ADMIN_WHATSAPP;
  return raw ? normalizePhone(raw) : null;
}

/** Batas email lupa sandi otomatis: satu akun sekali per 10 menit, seluruh aplikasi 90 per hari (Resend gratis 100/hari). */
export const SELF_RESET_COOLDOWN_MIN = 10;
export const SELF_RESET_DAILY_CAP = 90;
