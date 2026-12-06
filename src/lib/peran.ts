// Nama peran yang tampil di layar. Peran PELATIH di database tampil sebagai "Guru".
export const ROLE_LABEL = {
  SISWA: "Siswa",
  WALI: "Orang tua / wali",
  PELATIH: "Guru",
  ADMIN: "Admin",
  SUPERADMIN: "Super Admin",
} as const;

type R = keyof typeof ROLE_LABEL;

/**
 * Boleh mengelola akun staf lain (ganti nomor HP, nonaktifkan, buat tautan atur ulang sandi)?
 * - Super Admin (pemilik): semua akun guru dan admin.
 * - Admin operasional: hanya akun guru (dan nomor HP akunnya sendiri).
 * Akun Super Admin hanya bisa diubah oleh pemiliknya sendiri.
 */
export function canManageStaff(actor: { id: string; role: R }, target: { id: string; role: R }): boolean {
  if (target.role === "SUPERADMIN") return actor.id === target.id;
  if (actor.role === "SUPERADMIN") return true;
  if (actor.role === "ADMIN") return target.role === "PELATIH" || actor.id === target.id;
  return false;
}

/** Peran yang boleh dibuat oleh seorang admin. */
export function creatableRoles(actorRole: R): ("PELATIH" | "ADMIN")[] {
  return actorRole === "SUPERADMIN" ? ["PELATIH", "ADMIN"] : actorRole === "ADMIN" ? ["PELATIH"] : [];
}
