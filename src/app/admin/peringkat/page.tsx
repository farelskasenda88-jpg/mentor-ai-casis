import type { Metadata } from "next";
import Link from "next/link";
import { isAdminRole, requireRole } from "@/lib/auth";
import { formatScore } from "@/lib/penilaian";
import { loadRanking } from "@/lib/peringkat-db";
import { AppShell } from "@/components/app-shell";
import { Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Peringkat siswa" };

const pill = (on: boolean) =>
  `flex h-10 items-center rounded-full border px-4 text-sm font-semibold ${on ? "border-brand-600 bg-brand-50 text-brand-600" : "border-line bg-white"}`;

export default async function PeringkatPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; kelas?: string }>;
}) {
  const user = await requireRole("ADMIN", "PELATIH");
  const sp = await searchParams;
  const { programs, program, classes, classId, rows } = await loadRanking(user, sp.program, sp.kelas);
  const isAdmin = isAdminRole(user.role);
  const qs = (p: string, k?: string) => `?program=${p}${k ? `&kelas=${k}` : ""}`;

  return (
    <AppShell user={user} wide>
      <Link href={isAdmin ? "/admin" : "/pelatih"} className="text-sm font-semibold text-brand-600 underline">
        ← {isAdmin ? "Panel admin" : "Kelas saya"}
      </Link>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-extrabold">Peringkat siswa</h1>
        {program && rows.length > 0 && (
          <a
            href={`/admin/peringkat/unduh${qs(program.slug, classId)}`}
            className="flex h-10 items-center rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white"
          >
            Unduh untuk Excel (CSV)
          </a>
        )}
      </div>
      <p className="text-sm text-muted">
        Nilai gabungan = rata-rata dari rata-rata try out (termasuk nilai tes dari guru) dan rata-rata kuis, memakai nilai
        terakhir tiap kuis (bila diulang, yang dipakai pengerjaan terakhir). Siswa hanya melihat peringkatnya sendiri di aplikasi, tidak melihat nama atau nilai teman.
      </p>

      {programs.length > 1 && (
        <nav aria-label="Pilih program" className="flex flex-wrap gap-2">
          {programs.map((p) => (
            <Link key={p.id} href={qs(p.slug)} className={pill(p.id === program?.id)}>
              {p.name} ({p._count.enrollments})
            </Link>
          ))}
        </nav>
      )}
      {classes.length > 1 && program && (
        <nav aria-label="Pilih kelas" className="flex flex-wrap gap-2">
          <Link href={qs(program.slug)} className={pill(!classId)}>
            Semua kelas
          </Link>
          {classes.map((c) => (
            <Link key={c.id} href={qs(program.slug, c.id)} className={pill(classId === c.id)}>
              {c.name}
            </Link>
          ))}
        </nav>
      )}

      {rows.length === 0 ? (
        <Notice tone="info">Belum ada siswa di pilihan ini.</Notice>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-surface text-xs tracking-wide text-muted">
              <tr>
                <th className="px-4 py-2.5">PERINGKAT</th>
                <th className="px-4 py-2.5">NAMA</th>
                <th className="px-4 py-2.5">KELAS</th>
                <th className="px-4 py-2.5">TINGKAT</th>
                <th className="px-4 py-2.5">TRY OUT</th>
                <th className="px-4 py-2.5">KUIS</th>
                <th className="px-4 py-2.5">GABUNGAN</th>
                <th className="px-4 py-2.5">PENGERJAAN</th>
                <th className="px-4 py-2.5">TITIK LEMAH</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.enrollmentId} className="border-t border-line">
                  <td className="px-4 py-2.5 font-extrabold">{r.rank ?? "–"}</td>
                  <td className="px-4 py-2.5 font-semibold">
                    <Link href={`/admin/nilai/${r.enrollmentId}`} className="text-brand-600 underline">
                      {r.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">{r.className ?? "-"}</td>
                  <td className="px-4 py-2.5">{r.level}</td>
                  <td className="px-4 py-2.5">{formatScore(r.tryoutAverage)}</td>
                  <td className="px-4 py-2.5">{formatScore(r.quizAverage)}</td>
                  <td className="px-4 py-2.5 font-bold">{formatScore(r.overall)}</td>
                  <td className="px-4 py-2.5">{r.attempts}</td>
                  <td className="px-4 py-2.5 text-muted">{r.weakest ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
