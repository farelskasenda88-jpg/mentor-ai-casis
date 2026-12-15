import "server-only";
import { db } from "./db";
import { isAdminRole, type CurrentUser } from "./auth";
import { todayDate } from "./jadwal";
import type { Prisma } from "@/generated/prisma/client";

/** Masih tampil: tanpa batas tanggal, atau batasnya hari ini/nanti (WITA). */
function stillShown(): Prisma.AnnouncementWhereInput {
  return { OR: [{ showUntil: null }, { showUntil: { gte: todayDate() } }] };
}

/**
 * Pengumuman untuk seorang siswa: yang untuk semua siswa, untuk program yang diikutinya,
 * atau untuk kelasnya. Terbaru lebih dulu.
 */
export async function listForStudent(studentId: string, take = 5) {
  const enrollments = await db.enrollment.findMany({
    where: { studentId },
    select: { programId: true, classGroupId: true },
  });
  const programIds = [...new Set(enrollments.map((e) => e.programId))];
  const classIds = enrollments.map((e) => e.classGroupId).filter((x): x is string => !!x);
  return db.announcement.findMany({
    where: {
      AND: [
        stillShown(),
        {
          OR: [
            { programId: null, classGroupId: null },
            { programId: { in: programIds }, classGroupId: null },
            { classGroupId: { in: classIds } },
          ],
        },
      ],
    },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, title: true, body: true, authorRole: true, authorName: true, createdAt: true },
  });
}

/** Pengumuman yang dikelola staf: admin melihat semua, guru hanya tulisannya sendiri. */
export async function listForStaff(user: CurrentUser) {
  return db.announcement.findMany({
    where: isAdminRole(user.role) ? {} : { authorId: user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      program: { select: { name: true } },
      classGroup: { select: { name: true, program: { select: { name: true } } } },
    },
  });
}

/** Pilihan sasaran di formulir: admin = semua/program/kelas, guru = kelas yang dipegangnya saja. */
export async function targetOptions(user: CurrentUser) {
  const admin = isAdminRole(user.role);
  const [programs, classes] = await Promise.all([
    admin
      ? db.program.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } })
      : Promise.resolve([]),
    db.classGroup.findMany({
      where: { active: true, ...(admin ? {} : { coaches: { some: { id: user.id } } }) },
      orderBy: [{ program: { sortOrder: "asc" } }, { name: "asc" }],
      select: { id: true, name: true, program: { select: { name: true } } },
    }),
  ]);
  return { admin, programs, classes };
}
