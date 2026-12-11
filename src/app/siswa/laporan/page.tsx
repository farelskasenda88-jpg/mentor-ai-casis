import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { todayDate } from "@/lib/jadwal";
import { listStudentAssessments, loadStudentSchedule } from "@/lib/kuis-db";
import { myRank } from "@/lib/dasbor-db";
import { sessionProgress } from "@/lib/laporan";
import { formatScore } from "@/lib/penilaian";
import { formatRange, studyProgress } from "@/lib/siswa";
import { Card, Notice } from "@/components/ui";
import { PageHeader, SiswaShell } from "@/components/siswa-shell";

export const metadata: Metadata = { title: "Laporan belajarku" };

const WITA_OFFSET_MS = 8 * 60 * 60 * 1000;

function Bar({ percent, label }: { percent: number; label: string }) {
  return (
    <div className="h-2.5 rounded bg-[#e6eaf2]" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-2.5 rounded bg-brand-600" style={{ width: `${Math.min(100, Math.max(percent, 2))}%` }} />
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl bg-surface px-3 py-2.5">
      <span className="text-[11px] font-semibold text-muted">{label}</span>
      <strong className="text-lg leading-tight">{value}</strong>
      {sub && <span className="text-[11px] text-muted">{sub}</span>}
    </div>
  );
}

export default async function LaporanSiswa() {
  const user = await requireRole("SISWA");
  const s = await loadStudentSchedule(user.id);
  const header = (
    <PageHeader title="Laporan belajarku">
      <p className="text-sm text-muted">Kemajuan belajarmu dan posisimu di kelas. Hanya kamu yang melihat halaman ini.</p>
    </PageHeader>
  );
  if (!s || !s.start || !s.lastDay || s.missing.length) {
    return (
      <SiswaShell active="nilai" header={header}>
        <Notice tone="info">Laporan muncul setelah admin mengatur paket, kelas, dan tanggal mulaimu.</Notice>
      </SiswaShell>
    );
  }

  const today = todayDate();
  const study = studyProgress(s.start, s.lastDay, today);
  const sessions = sessionProgress(s.sessions, today);
  const weekStartUtc = new Date(sessions.week.from.getTime() - WITA_OFFSET_MS);
  const enrollment = await db.enrollment.findUnique({
    where: { id: s.enrollmentId },
    select: { id: true, programId: true, classGroupId: true },
  });
  const [list, weekAttempts, rank] = await Promise.all([
    listStudentAssessments(user.id, s),
    db.attempt.count({
      where: { studentId: user.id, enrollmentId: s.enrollmentId, submittedAt: { gte: weekStartUtc } },
    }),
    enrollment ? myRank(user, enrollment) : null,
  ]);
  const opened = list.filter((a) => a.availability.state === "terbuka" || a.availability.state === "berakhir");
  const done = opened.filter((a) => a.attemptsUsed > 0 && !a.inProgressId);
  const pending = opened.filter((a) => a.availability.state === "terbuka" && a.attemptsUsed === 0);

  return (
    <SiswaShell active="nilai" header={header}>
      <Card className="flex flex-col gap-3">
        <h2 className="font-extrabold">Peringkatku di {s.className ? `kelas ${s.className}` : `program ${s.programName}`}</h2>
        {rank?.rank ? (
          <>
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-extrabold text-brand-600">#{rank.rank}</span>
              <span className="text-sm text-muted">dari {rank.rankedCount} siswa yang sudah mengerjakan</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Nilai gabunganmu" value={formatScore(rank.overall)} />
              <Stat label="Rata-rata kelas" value={formatScore(rank.classAvg)} />
              <Stat
                label="Selisih"
                value={
                  rank.overall != null && rank.classAvg != null
                    ? `${rank.overall >= rank.classAvg ? "+" : ""}${formatScore(Math.round((rank.overall - rank.classAvg) * 10) / 10)}`
                    : "–"
                }
              />
            </div>
            <p className="text-xs text-muted">
              Try out {formatScore(rank.tryoutAverage)} · kuis {formatScore(rank.quizAverage)}. Peringkat dihitung dari
              nilai terakhir tiap kuis dan try out. Nama dan nilai teman tidak ditampilkan.
            </p>
            {rank.weakest && (
              <Notice tone="warn">
                Bagian yang perlu kamu perkuat: <strong>{rank.weakest}</strong>.
              </Notice>
            )}
          </>
        ) : (
          <p className="text-sm text-muted">
            Kerjakan kuis atau try out pertamamu untuk mendapat peringkat
            {rank?.rankedCount ? ` (${rank.rankedCount} teman sudah punya peringkat)` : ""}.
          </p>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-extrabold">Minggu ini · {formatRange(sessions.week.from, sessions.week.to)}</h2>
        <div className="grid grid-cols-2 gap-2">
          <Stat
            label="Pertemuan berjalan"
            value={`${sessions.week.passed} / ${sessions.week.total}`}
            sub={sessions.week.total ? "sudah terbuka minggu ini" : "tidak ada jadwal minggu ini"}
          />
          <Stat label="Kuis & try out dikumpulkan" value={String(weekAttempts)} sub="sejak Senin" />
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-extrabold">Kemajuan sejak mulai</h2>
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-xs text-muted">
            <span>Masa belajar</span>
            <span>
              {study.notStarted ? "Belum mulai" : study.ended ? "Selesai" : `Hari ke-${study.day} dari ${study.total}`}
            </span>
          </div>
          <Bar percent={study.percent} label="Kemajuan masa belajar" />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-xs text-muted">
            <span>Materi yang sudah terbuka</span>
            <span>
              {sessions.passed} dari {sessions.total} pertemuan ({sessions.percent}%)
            </span>
          </div>
          <Bar percent={sessions.percent} label="Pertemuan yang sudah terbuka" />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-xs text-muted">
            <span>Kuis & try out dikerjakan</span>
            <span>
              {done.length} dari {opened.length} yang sudah terbuka
            </span>
          </div>
          <Bar percent={opened.length ? Math.round((done.length / opened.length) * 100) : 0} label="Kuis yang dikerjakan" />
        </div>
        {pending.length > 0 && (
          <Link href="/siswa/nilai" className="text-sm font-bold text-brand-600 underline">
            {pending.length} kuis/try out belum kamu kerjakan →
          </Link>
        )}
      </Card>
    </SiswaShell>
  );
}
