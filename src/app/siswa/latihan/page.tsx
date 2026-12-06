import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { SUBJECTS, SUBJECT_LABEL } from "@/lib/jadwal";
import { listStudentAssessments, loadStudentSchedule } from "@/lib/kuis-db";
import { formatScore } from "@/lib/penilaian";
import { Notice } from "@/components/ui";
import { PageHeader, SUBJECT_COLOR, SiswaShell } from "@/components/siswa-shell";

export const metadata: Metadata = { title: "Simulasi cepat" };

// Simulasi Cepat (dari aplikasi lama): latihan singkat, soal diambil acak dari bank soal tiap kali mulai.
// Hanya soal program siswa sendiri, dan hanya selama masa paketnya.

export default async function LatihanSiswa() {
  const user = await requireRole("SISWA");
  const schedule = await loadStudentSchedule(user.id);
  const header = <PageHeader title="Simulasi cepat" />;

  if (!schedule || schedule.missing.length) {
    return (
      <SiswaShell active="beranda" header={header}>
        <Notice tone="info">Simulasi cepat muncul setelah admin mengatur paket, kelas, dan tanggal mulaimu.</Notice>
      </SiswaShell>
    );
  }

  const list = (await listStudentAssessments(user.id, schedule)).filter((a) => a.kind === "SIMULASI");
  const open = list.filter((a) => a.availability.state === "terbuka");
  const state = list[0]?.availability.state;

  return (
    <SiswaShell active="beranda" header={header}>
      <p className="text-sm leading-relaxed text-muted">
        Latihan singkat untuk mengasah kecepatan. Soalnya diambil acak setiap kali mulai, jadi boleh diulang sesering
        mungkin. Nilainya tidak masuk rapor, tetapi ikut dihitung untuk bagian &ldquo;Yang perlu dilatih lagi&rdquo;.
      </p>
      {open.length === 0 ? (
        <Notice tone="info">
          {state === "terkunci"
            ? "Simulasi cepat terbuka mulai tanggal mulai kelasmu."
            : state === "berakhir"
              ? "Masa belajar paketmu sudah berakhir."
              : "Belum ada simulasi cepat untuk programmu."}
        </Notice>
      ) : (
        SUBJECTS.filter((s) => open.some((a) => a.subject === s)).map((s) => (
          <section key={s} className="flex flex-col gap-2.5">
            <h2 className={`text-sm font-extrabold tracking-wide uppercase ${SUBJECT_COLOR[s]}`}>{SUBJECT_LABEL[s]}</h2>
            {open
              .filter((a) => a.subject === s)
              .map((a) => (
                <Link
                  key={a.id}
                  href={a.inProgressId ? `/siswa/kerjakan/${a.inProgressId}` : `/siswa/kuis/${a.id}`}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-white px-3.5 py-3 transition hover:border-brand-600"
                >
                  <span className="flex min-w-0 grow flex-col gap-0.5">
                    <strong className="text-sm leading-snug">{a.title}</strong>
                    <span className="text-xs text-muted">
                      {a.questionCount} soal acak · {a.durationMinutes} menit
                      {a.attemptsUsed > 0 && ` · ${a.attemptsUsed}x berlatih`}
                      {a.best != null && ` · terbaik ${formatScore(a.best)}`}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      a.inProgressId ? "bg-warn-50 text-warn-800" : "bg-brand-50 text-brand-600"
                    }`}
                  >
                    {a.inProgressId ? "Lanjutkan" : "Mulai"}
                  </span>
                </Link>
              ))}
          </section>
        ))
      )}
    </SiswaShell>
  );
}
