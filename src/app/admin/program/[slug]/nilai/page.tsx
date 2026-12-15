import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { isAdminRole, requireRole } from "@/lib/auth";
import { loadProgramForStaff } from "@/lib/akses";
import { formatScore } from "@/lib/penilaian";
import { programSummary, type StudentSummary } from "@/lib/rekap-db";
import { applyPlacement } from "@/app/actions/nilai";
import { AppShell } from "@/components/app-shell";
import { ProgramNav } from "@/components/program-nav";
import { Card, Notice, toneCls } from "@/components/ui";
import { PassScoreForm } from "../../../tangan-forms";

export const metadata: Metadata = { title: "Rekap nilai" };

export default async function RekapNilaiPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ kelas?: string }>;
}) {
  const user = await requireRole("ADMIN", "PELATIH");
  const program = await loadProgramForStaff((await params).slug, user);
  if (!program) notFound();
  const isAdmin = isAdminRole(user.role);
  const classes = await db.classGroup.findMany({
    where: { programId: program.id, ...(isAdmin ? {} : { coaches: { some: { id: user.id } } }) },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  const asked = (await searchParams).kelas;
  const kelas = classes.find((c) => c.id === asked)?.id;
  const rows = await programSummary(program.id, program.placementPassScore, user, kelas);
  const ready = rows.filter((r) => r.placement.status === "siap" && r.level === "C" && !r.placedAt);

  return (
    <AppShell user={user} wide>
      <ProgramNav slug={program.slug} name={program.name} active="nilai" isAdmin={isAdmin} />

      <div className="grid gap-4 md:grid-cols-3">
        <Card tone="nilai" className="flex flex-col gap-2 md:col-span-2">
          <h2 className="font-bold">Penempatan Kelas A/B</h2>
          <p className="text-sm text-muted">
            Sistem <strong>mengusulkan</strong> tingkat dari rata-rata nilai try out penempatan bulan 1 (akademik,
            psikotes, dan tes kesamaptaan yang diinput guru). Rata-rata ≥ {program.placementPassScore} diusulkan Kelas A,
            di bawahnya Kelas B. {isAdmin ? "Admin menekan tombol untuk menetapkan" : "Admin yang menetapkan"}; jadwal dan
            penekanan materi siswa langsung menyesuaikan.
          </p>
          {ready.length > 0 && (
            <Notice tone="warn">{ready.length} siswa sudah punya usulan dan menunggu ditetapkan.</Notice>
          )}
        </Card>
        {isAdmin && (
          <Card className="flex flex-col gap-2">
            <PassScoreForm programId={program.id} value={program.placementPassScore} />
            <p className="text-xs text-muted">Silabus 2027 memakai ambang lulus 61.</p>
          </Card>
        )}
      </div>

      {classes.length > 1 && (
        <nav aria-label="Pilih kelas" className="flex flex-wrap gap-2">
          <Link
            href="?"
            className={`flex h-10 items-center rounded-full border px-4 text-sm font-semibold ${!kelas ? "border-brand-600 bg-brand-50 text-brand-600" : "border-line bg-white"}`}
          >
            Semua kelas
          </Link>
          {classes.map((c) => (
            <Link
              key={c.id}
              href={`?kelas=${c.id}`}
              className={`flex h-10 items-center rounded-full border px-4 text-sm font-semibold ${kelas === c.id ? "border-brand-600 bg-brand-50 text-brand-600" : "border-line bg-white"}`}
            >
              {c.name}
            </Link>
          ))}
        </nav>
      )}

      <div className={`overflow-hidden rounded-2xl border border-line bg-white ${toneCls("nilai")}`}>
        <h2 className="px-4 pt-4 pb-2 font-bold">Siswa · {rows.length}</h2>
        {rows.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted">Belum ada siswa.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-surface text-xs tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-2.5">SISWA</th>
                  <th className="px-3 py-2.5">TINGKAT</th>
                  <th className="px-3 py-2.5">RATA² TRY OUT</th>
                  <th className="px-3 py-2.5">RATA² KUIS</th>
                  <th className="px-3 py-2.5">TITIK LEMAH</th>
                  <th className="px-3 py-2.5">USULAN PENEMPATAN</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.enrollmentId} className="border-t border-line align-top">
                    <td className="px-3 py-2.5">
                      <Link href={`/admin/nilai/${r.enrollmentId}`} className="font-semibold text-brand-600 underline">
                        {r.name}
                      </Link>
                      <div className="text-xs text-muted">
                        {r.className ?? "Belum ada kelas"} · {r.attempts} pengerjaan
                        {r.needsGrading > 0 && <span className="text-warn-800"> · {r.needsGrading} essay belum dinilai</span>}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-bold">{r.level}</td>
                    <td className="px-3 py-2.5">{formatScore(r.tryoutAverage)}</td>
                    <td className="px-3 py-2.5">{formatScore(r.quizAverage)}</td>
                    <td className="px-3 py-2.5 text-xs">{r.weakest ?? "–"}</td>
                    <td className="px-3 py-2.5">
                      <PlacementCell row={r} isAdmin={isAdmin} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}

function PlacementCell({ row: r, isAdmin }: { row: StudentSummary; isAdmin: boolean }) {
  const p = r.placement;
  if (p.status !== "siap")
    return (
      <span className="text-xs text-muted">
        {p.parts.length === 0 ? "Silabus belum punya try out penempatan." : `Menunggu: ${p.missing.join(", ")}`}
      </span>
    );
  return (
    <div className="flex flex-col gap-1.5">
      <span>
        Rata-rata <strong>{formatScore(p.average)}</strong> → usul <strong>Kelas {p.level}</strong>
      </span>
      {isAdmin && (
        <div className="flex gap-2">
          {(["A", "B"] as const).map((lv) => (
            <form key={lv} action={applyPlacement}>
              <input type="hidden" name="enrollmentId" value={r.enrollmentId} />
              <input type="hidden" name="level" value={lv} />
              <button
                disabled={r.level === lv}
                className={`h-10 rounded-lg px-3 text-xs font-bold disabled:opacity-50 ${
                  lv === p.level ? "bg-brand-600 text-white" : "border border-[#c9d2e3] bg-white text-ink"
                }`}
              >
                {r.level === lv ? `Sudah Kelas ${lv}` : `Tetapkan ${lv}`}
              </button>
            </form>
          ))}
        </div>
      )}
    </div>
  );
}
