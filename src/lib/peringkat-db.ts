import "server-only";
import { db } from "./db";
import { isAdminRole, type CurrentUser } from "./auth";
import { programRanking } from "./dasbor-db";

/** Pilihan program & kelas untuk halaman peringkat sesuai hak akses, plus data peringkatnya. */
export async function loadRanking(user: CurrentUser, programSlug?: string, classId?: string) {
  const isAdmin = isAdminRole(user.role);
  const coachScope = isAdmin ? {} : { coaches: { some: { id: user.id } } };
  const programs = await db.program.findMany({
    where: isAdmin ? {} : { classGroups: { some: coachScope } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, slug: true, name: true, placementPassScore: true, _count: { select: { enrollments: true } } },
  });
  const program =
    programs.find((p) => p.slug === programSlug) ?? programs.find((p) => p._count.enrollments > 0) ?? programs[0];
  if (!program) return { programs, program: null, classes: [], classId: undefined, rows: [] };
  const classes = await db.classGroup.findMany({
    where: { programId: program.id, ...coachScope },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  const kelas = classes.find((c) => c.id === classId)?.id;
  const rows = await programRanking(program, user, kelas);
  return { programs, program, classes, classId: kelas, rows };
}
