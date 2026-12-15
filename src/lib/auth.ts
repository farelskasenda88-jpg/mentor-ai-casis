import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { readSession } from "./session";

export type CurrentUser = {
  id: string;
  name: string;
  role: Role;
  status: "AKTIF" | "MENUNGGU_PERSETUJUAN_WALI" | "NONAKTIF";
  /** Akun dibuat admin dengan sandi awal: harus ganti sandi dulu sebelum memakai aplikasi. */
  mustChangePassword: boolean;
};

/** Pengguna yang sedang login (dibaca sekali per permintaan). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await readSession();
  if (!session) return null;
  const { id, name, role, status, mustChangePassword } = session.user;
  if (status === "NONAKTIF") return null;
  return { id, name, role, status, mustChangePassword };
});

/** Halaman awal untuk tiap peran. */
export function homePathFor(user: Pick<CurrentUser, "role" | "status">): string {
  if (user.role === "SISWA" && user.status === "MENUNGGU_PERSETUJUAN_WALI") {
    return "/daftar/menunggu";
  }
  switch (user.role) {
    case "SISWA":
      return "/siswa";
    case "WALI":
      return "/wali";
    case "PELATIH":
      return "/pelatih";
    case "ADMIN":
    case "SUPERADMIN":
      return "/admin";
  }
}

/** Admin operasional atau Super Admin (pemilik). */
export function isAdminRole(role: Role): boolean {
  return role === "ADMIN" || role === "SUPERADMIN";
}

/**
 * Wajib login dengan salah satu peran yang diizinkan, dan akun harus aktif.
 * Dipakai di setiap layout/halaman terlindungi DAN di setiap Server Action.
 * Super Admin (pemilik) boleh masuk ke semua yang boleh untuk ADMIN;
 * requireRole("SUPERADMIN") hanya untuk pemilik (mis. mengelola akun admin).
 */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await requireRoleAllowingInitialPassword(...roles);
  if (user.mustChangePassword) redirect(CHANGE_PASSWORD_PATH);
  return user;
}

/** Halaman ganti sandi yang wajib dibuka bila akun masih memakai sandi awal dari admin. */
export const CHANGE_PASSWORD_PATH = "/akun/sandi?wajib=1";

/**
 * Sama seperti requireRole, tetapi TIDAK memaksa ganti sandi awal.
 * Hanya untuk halaman & aksi ganti sandi itu sendiri (kalau tidak, terjadi putaran pengalihan).
 */
export async function requireRoleAllowingInitialPassword(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  const allowed = roles.includes(user.role) || (user.role === "SUPERADMIN" && roles.includes("ADMIN"));
  if (!allowed) redirect(homePathFor(user));
  if (user.status !== "AKTIF") redirect(homePathFor(user));
  return user;
}
