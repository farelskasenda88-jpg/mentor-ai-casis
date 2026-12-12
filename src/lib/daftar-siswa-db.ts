import "server-only";
import { db } from "./db";
import type { Prisma } from "@/generated/prisma/client";

// Daftar siswa untuk admin: siapa yang mendaftar, nomor HP, email, program, dan status akun.

export const STUDENT_STATUS_LABEL = {
  AKTIF: "Aktif",
  MENUNGGU_PERSETUJUAN_WALI: "Menunggu orang tua",
  NONAKTIF: "Nonaktif",
} as const;

export type StudentFilter = { cari?: string; program?: string; status?: string };

export async function loadStudents(f: StudentFilter) {
  const where: Prisma.UserWhereInput = { role: "SISWA" };
  const q = f.cari?.trim();
  if (q) {
    const digits = q.replace(/\D/g, "").replace(/^0/, "62");
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      ...(digits.length >= 4 ? [{ phone: { contains: digits } }] : []),
    ];
  }
  if (f.program) where.enrollments = { some: { program: { slug: f.program } } };
  if (f.status && f.status in STUDENT_STATUS_LABEL) where.status = f.status as keyof typeof STUDENT_STATUS_LABEL;

  const [students, programs] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 500,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        birthDate: true,
        status: true,
        createdAt: true,
        lastLoginAt: true,
        enrollments: {
          select: { program: { select: { name: true } }, package: { select: { name: true } }, classGroup: { select: { name: true } } },
        },
      },
    }),
    db.program.findMany({ orderBy: { sortOrder: "asc" }, select: { slug: true, name: true } }),
  ]);
  return { students, programs };
}
