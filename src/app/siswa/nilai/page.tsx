import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { SUBJECT_LABEL } from "@/lib/jadwal";
import { enrollmentRecap, listStudentAssessments, loadStudentSchedule, type StudentAssessmentRow } from "@/lib/kuis-db";
import { formatScore } from "@/lib/penilaian";
import { formatShort } from "@/lib/siswa";
import { Card, Notice } from "@/components/ui";
import { LockIcon, PageHeader, SUBJECT_COLOR, SiswaShell } from "@/components/siswa-shell";

export const metadata: Metadata = { title: "Kuis & nilai" };

const KIND = { KUIS: "Kuis", TRYOUT: "Try out", MANUAL: "Tes dari guru" } as const;

export default async function NilaiSiswa() {
  const user = await requireRole("SISWA");
  const schedule = await loadStudentSchedule(user.id);
  const header = (
    <PageHeader title="Kuis & nilai">
      <Link href="/siswa/laporan" className="text-sm font-bold text-brand-600">
        Lihat laporan belajar & peringkatku →
      </Link>
    </PageHeader>
  );

  if (!schedule || schedule.missing.length) {
    return (
      <SiswaShell active="nilai" header={header}>
        <Notice tone="info">Kuis dan try out muncul otomatis setelah admin mengatur paket, kelas, dan tanggal mulaimu.</Notice>
      </SiswaShell>
    );
  }

  const [list, recap] = await Promise.all([
    listStudentAssessments(user.id, schedule),
    enrollmentRecap(schedule.enrollmentId),
  ]);
  const canStart = (a: StudentAssessmentRow) => a.maxAttempts === 0 || a.attemptsUsed < a.maxAttempts || !!a.inProgressId;
  const open = list.filter((a) => a.availability.state === "terbuka" && canStart(a));
  const upcoming = list
    .filter((a) => a.availability.state === "terkunci" && a.availability.opensOn)
    .sort((x, y) => x.availability.opensOn!.getTime() - y.availability.opensOn!.getTime())
    .slice(0, 4);

  return (
    <SiswaShell active="nilai" header={header}>
      <section className="flex flex-col gap-2.5">
        <h2 className="text-base font-extrabold">Bisa dikerjakan sekarang</h2>
        {open.length === 0 ? (
          <p className="rounded-2xl border border-line bg-white px-4 py-3.5 text-sm text-muted">
            Belum ada kuis atau try out yang terbuka. Kuis terbuka otomatis setelah pertemuan materinya.
          </p>
        ) : (
          open.map((a) => (
            <Link
              key={a.id}
              href={a.inProgressId ? `/siswa/kerjakan/${a.inProgressId}` : `/siswa/kuis/${a.id}`}
              className="flex items-center gap-3 rounded-2xl border border-line bg-white px-3.5 py-3 transition hover:border-brand-600"
            >
              <span className="flex min-w-0 grow flex-col gap-0.5">
                <span className={`text-[11px] font-extrabold tracking-wide uppercase ${SUBJECT_COLOR[a.subject]}`}>
                  {SUBJECT_LABEL[a.subject]} · {KIND[a.kind]}
                </span>
                <strong className="text-sm leading-snug">{a.title}</strong>
                <span className="text-xs text-muted">
                  {a.questionCount} soal · {a.durationMinutes} menit
                  {a.latest != null && ` · nilai terakhir ${formatScore(a.latest)}`}
                </span>
              </span>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  a.inProgressId ? "bg-warn-50 text-warn-800" : "bg-brand-50 text-brand-600"
                }`}
              >
                {a.inProgressId ? "Lanjutkan" : a.attemptsUsed ? "Ulangi" : "Mulai"}
              </span>
            </Link>
          ))
        )}
        {upcoming.map((a) => (
          <div key={a.id} className="flex items-center gap-3 rounded-2xl border border-dashed border-[#c9d2e3] bg-[#f9fafc] px-3.5 py-3 text-muted">
            <LockIcon />
            <span className="flex min-w-0 grow flex-col">
              <strong className="text-sm text-[#33405a]">{a.title}</strong>
              <span className="text-xs">Terbuka {formatShort(a.availability.opensOn!)}</span>
            </span>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-extrabold">Rekap nilai</h2>
          {recap.tryoutAverage != null && (
            <span className="text-xs text-muted">
              Rata-rata try out <strong className="text-ink">{formatScore(recap.tryoutAverage)}</strong>
            </span>
          )}
        </div>
        {recap.rows.length === 0 ? (
          <p className="rounded-2xl border border-line bg-white px-4 py-3.5 text-sm text-muted">Belum ada nilai.</p>
        ) : (
          <Card className="flex flex-col divide-y divide-line p-0">
            {recap.rows.map((r) => {
              const body = (
                <>
                  <span className="flex min-w-0 grow flex-col">
                    <span className="text-[11px] font-bold text-muted uppercase">
                      {SUBJECT_LABEL[r.subject]} · {KIND[r.kind]}
                    </span>
                    <span className="text-sm font-semibold">{r.title}</span>
                    {r.needsGrading && <span className="text-xs text-warn-800">Essay sedang dinilai guru</span>}
                  </span>
                  <strong className={`text-lg ${r.score != null && r.score < 61 ? "text-danger-600" : "text-ok-700"}`}>
                    {formatScore(r.score)}
                  </strong>
                </>
              );
              return r.attemptId ? (
                <Link key={r.key} href={`/siswa/hasil/${r.attemptId}`} className="flex items-center gap-3 px-4 py-3">
                  {body}
                </Link>
              ) : (
                <div key={r.key} className="flex items-center gap-3 px-4 py-3">
                  {body}
                </div>
              );
            })}
          </Card>
        )}
      </section>

      {recap.weak.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <h2 className="text-base font-extrabold">Yang perlu dilatih lagi</h2>
          <Card className="flex flex-col gap-2.5">
            {recap.weak.slice(0, 5).map((w) => (
              <div key={w.category} className="flex flex-col gap-1">
                <span className="flex justify-between text-sm">
                  <span>{w.category}</span>
                  <strong className={w.percent < 61 ? "text-danger-600" : "text-ok-700"}>{w.percent}%</strong>
                </span>
                <span className="h-2 rounded bg-surface">
                  <span
                    className={`block h-2 rounded ${w.percent < 61 ? "bg-danger-600" : "bg-ok-700"}`}
                    style={{ width: `${Math.max(w.percent, 2)}%` }}
                  />
                </span>
              </div>
            ))}
            <p className="text-xs text-muted">Persentase poin benar per jenis soal dari semua kuis dan try out-mu.</p>
          </Card>
        </section>
      )}
    </SiswaShell>
  );
}
