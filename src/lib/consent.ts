import "server-only";
import { db } from "./db";
import { hashToken, newToken } from "./tokens";

export const POLICY_VERSION = "2026-12-draf-1";
const INVITE_DAYS = 7;

/** Membuat (atau memperbarui) tautan persetujuan wali. Mengembalikan URL lengkap. */
export async function issueGuardianInvite(linkId: string): Promise<string> {
  const token = newToken();
  await db.guardianLink.update({
    where: { id: linkId },
    data: {
      inviteTokenHash: hashToken(token),
      inviteExpiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  return `${appUrl()}/persetujuan/${token}`;
}

/** Mencari tautan persetujuan yang masih berlaku dari token di URL. */
export async function findInvite(token: string) {
  const link = await db.guardianLink.findUnique({
    where: { inviteTokenHash: hashToken(token) },
    include: {
      student: {
        select: {
          id: true,
          name: true,
          birthDate: true,
          status: true,
          enrollments: { select: { program: { select: { name: true } } } },
        },
      },
    },
  });
  if (!link || !link.inviteExpiresAt || link.inviteExpiresAt.getTime() < Date.now()) return null;
  if (link.status !== "MENUNGGU") return null;
  return link;
}

export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** Pesan WhatsApp siap kirim berisi tautan persetujuan (dikirim manual di versi 1). */
export function whatsappShareUrl(guardianPhone: string, studentName: string, inviteUrl: string) {
  const text =
    `Halo, ${studentName} mendaftar di Mentor AI (Rumah Binlat). ` +
    `Karena masih di bawah 18 tahun, mohon persetujuan Bapak/Ibu melalui tautan ini: ${inviteUrl} ` +
    `(berlaku 7 hari).`;
  return `https://wa.me/${guardianPhone}?text=${encodeURIComponent(text)}`;
}

/**
 * Pesan WhatsApp dari tim ke orang tua untuk meminta persetujuan (tanpa tautan).
 * Orang tua cukup membalas "SETUJU"; admin lalu mencentang persetujuan di panel admin.
 */
export function guardianWhatsappUrl(guardianPhone: string, studentName: string, programs: string) {
  const text =
    `Halo Bapak/Ibu, kami dari Rumah Binlat (Mentor AI). ${studentName} mendaftar ` +
    `${programs ? `program ${programs} ` : ""}di aplikasi belajar Mentor AI. Karena masih di bawah 18 tahun, ` +
    `kami mohon persetujuan Bapak/Ibu agar ${studentName} bisa belajar dan data belajarnya (nama, nilai, jadwal) ` +
    `kami simpan untuk keperluan bimbingan. Mohon balas "SETUJU" bila berkenan. Terima kasih.`;
  return `https://wa.me/${guardianPhone}?text=${encodeURIComponent(text)}`;
}
