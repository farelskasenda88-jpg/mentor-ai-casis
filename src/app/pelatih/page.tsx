import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { formatDateId } from "@/lib/date";
import { AppShell } from "@/components/app-shell";
import { Card, KPI_COLOR, Notice } from "@/components/ui";
import { PROGRAM_TAB_COLOR } from "@/components/program-nav";
import { ONLINE_MINUTES, onlineUsers, programRanking, workingNow } from "@/lib/dasbor-db";
import { formatScore } from "@/lib/penilaian";

export const metadata: Metadata = { title: "Guru" };

export default async function PelatihPage() {
  const user = await requireRole("PELATIH");
  const classes = await db.classGroup.findMany({
    where: { coaches: { some: { id: user.id } } },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { program: { select: { id: true, slug: true, name: true, placementPassScore: true } }, _count: { select: { enrollments: true } } },
  });
  const myClasses = { classGroup: { coaches: { some: { id: user.id } } } };
  const [ungraded, working, online, questionCount, assessmentCount] = await Promise.all([
    db.attempt.count({ where: { needsGrading: true, enrollment: myClasses } }),
    workingNow(myClasses),
    onlineUsers({ role: "SISWA", enrollments: { some: myClasses } }),
    db.question.count({ where: { active: true, program: { classGroups: { some: { coaches: { some: { id: user.id } } } } } } }),
    db.assessment.count({ where: { active: true, program: { classGroups: { some: { coaches: { some: { id: user.id } } } } } } }),
  ]);
  // Ringkasan nilai per kelas: rata-rata nilai gabungan dan siswa yang belum mengerjakan apa pun.
  const classStats = new Map(
    await Promise.all(
      classes.map(async (c) => {
        const rows = await programRanking(c.program, user, c.id);
        const scored = rows.filter((r) => r.overall != null);
        const avg = scored.length ? scored.reduce((a, r) => a + r.overall!, 0) / scored.length : null;
        return [c.id, { avg, notYet: rows.length - scored.length }] as const;
      }),
    ),
  );
  const totalStudents = classes.reduce((n, c) => n + c._count.enrollments, 0);

  return (
    <AppShell user={user} wide>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-extrabold">Kelas saya</h1>
        {classes.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Link href="/pengumuman" className="rounded-xl border-2 border-rb-red bg-white px-3 py-2 text-sm font-semibold text-rb-red hover:bg-danger-50">
              Pengumuman
            </Link>
            <Link href="/pelatih/jadwal" className="rounded-xl border-2 border-ok-700 bg-white px-3 py-2 text-sm font-semibold text-ok-700 hover:bg-ok-50">
              Kalender mengajar
            </Link>
            <Link href="/admin/peringkat" className="rounded-xl border-2 border-grape-600 bg-white px-3 py-2 text-sm font-semibold text-grape-600 hover:bg-grape-50">
              Peringkat siswa
            </Link>
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["Kelas dipegang", classes.length],
          ["Jumlah siswa", totalStudents],
          [`Siswa online (${ONLINE_MINUTES} mnt)`, online.length],
          ["Sedang mengerjakan", working.length],
          ["Kuis & try out aktif", assessmentCount],
        ].map(([label, value], i) => (
          <Card key={label} className={`flex flex-col gap-1 border-l-[6px] ${KPI_COLOR[i % KPI_COLOR.length]}`}>
            <span className="text-xs font-semibold text-muted">{label}</span>
            <strong className="text-2xl">{value}</strong>
          </Card>
        ))}
      </div>
      {working.length > 0 && (
        <Card tone="langsung" className="flex flex-col gap-2">
          <h2 className="font-bold">Sedang mengerjakan sekarang</h2>
          <ul className="flex flex-col divide-y divide-line text-sm">
            {working.map((w) => (
              <li key={w.id} className="flex flex-col py-2">
                <strong>{w.student.name}</strong>
                <span className="text-xs text-muted">
                  {w.assessment.title}
                  {w.enrollment.classGroup && ` · ${w.enrollment.classGroup.name}`} · sisa{" "}
                  {w.minutesLeft} menit
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {online.length > 0 && (
        <p className="text-sm text-muted">
          Siswa online: {online.slice(0, 30).map((o) => o.name).join(", ")}
          {online.length > 30 && ", …"}
        </p>
      )}
      <p className="text-xs text-muted">Bank soal program Anda berisi {questionCount} soal aktif.</p>
      {ungraded > 0 && <Notice tone="warn">{ungraded} pengerjaan berisi essay menunggu Anda nilai (buka Rekap nilai).</Notice>}
      {classes.length === 0 ? (
        <Notice tone="info">Anda belum memegang kelas. Minta admin menambahkan Anda di halaman kelas.</Notice>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {classes.map((c) => {
            const base = `/admin/program/${c.program.slug}`;
            return (
              <Card key={c.id} tone="daftar" className="flex flex-col gap-3">
                <div className="flex flex-col">
                  <strong className="text-lg">{c.name}</strong>
                  <span className="text-sm text-muted">
                    Program {c.program.name} ·{" "}
                    {c.mode === "ANGKATAN" ? `angkatan mulai ${c.startDate ? formatDateId(c.startDate) : "-"}` : "mandiri"} ·{" "}
                    {c._count.enrollments} siswa
                  </span>
                  <span className="text-sm">
                    Rata-rata nilai kelas: <strong>{formatScore(classStats.get(c.id)?.avg ?? null)}</strong>
                    {!!classStats.get(c.id)?.notYet && (
                      <span className="text-muted"> · {classStats.get(c.id)!.notYet} siswa belum mengerjakan kuis/try out</span>
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      [`${base}/nilai?kelas=${c.id}`, "Rekap nilai & nilai jasmani", "nilai"],
                      [`${base}/materi`, "Bahan belajar", "materi"],
                      [`${base}/soal`, "Bank soal", "soal"],
                      [`${base}/kuis`, "Kuis & try out", "kuis"],
                    ] as const
                  ).map(([href, label, tab]) => (
                    <Link
                      key={href}
                      href={href}
                      className={`flex h-11 items-center gap-2 rounded-xl border-2 px-3 text-sm font-bold ${PROGRAM_TAB_COLOR[tab].off}`}
                    >
                      <span aria-hidden className={`size-2.5 rounded-full ${PROGRAM_TAB_COLOR[tab].dot}`} />
                      {label}
                    </Link>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
