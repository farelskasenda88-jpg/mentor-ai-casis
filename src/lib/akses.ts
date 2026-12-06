import "server-only";
import { db } from "./db";
import { isAdminRole, type CurrentUser } from "./auth";

// Hak akses staf (admin dan pelatih) terhadap data program dan siswa.
// Admin: semua. Pelatih: hanya kelas yang dipegangnya (diatur admin di halaman kelas),
// supaya data siswa hanya terlihat oleh yang memang membutuhkannya (UU PDP).

export async function canManageProgram(user: CurrentUser, programId: string): Promise<boolean> {
  if (isAdminRole(user.role)) return true;
  if (user.role !== "PELATIH") return false;
  const n = await db.classGroup.count({ where: { programId, coaches: { some: { id: user.id } } } });
  return n > 0;
}

export async function canSeeClass(user: CurrentUser, classGroupId: string): Promise<boolean> {
  if (isAdminRole(user.role)) return true;
  if (user.role !== "PELATIH") return false;
  const n = await db.classGroup.count({ where: { id: classGroupId, coaches: { some: { id: user.id } } } });
  return n > 0;
}

export async function canSeeEnrollment(user: CurrentUser, enrollmentId: string): Promise<boolean> {
  if (isAdminRole(user.role)) return true;
  if (user.role !== "PELATIH") return false;
  const n = await db.enrollment.count({
    where: { id: enrollmentId, classGroup: { coaches: { some: { id: user.id } } } },
  });
  return n > 0;
}

/** Halaman program untuk staf: admin semua program, pelatih hanya program kelas yang dipegangnya. */
export async function loadProgramForStaff(slug: string, user: CurrentUser) {
  const program = await db.program.findUnique({ where: { slug } });
  if (!program || !(await canManageProgram(user, program.id))) return null;
  return program;
}
