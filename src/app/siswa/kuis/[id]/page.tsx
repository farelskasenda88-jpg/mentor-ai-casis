import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { SUBJECT_LABEL } from "@/lib/jadwal";
import { listStudentAssessments, loadStudentSchedule } from "@/lib/kuis-db";
import { formatScore } from "@/lib/penilaian";
import { formatDayLong } from "@/lib/siswa";
import { startQuiz } from "@/app/actions/kuis";
import { Button, Card, Notice } from "@/components/ui";
import { Icon, SiswaShell } from "@/components/siswa-shell";
import { KcChar } from "@/components/kc-char";
import { kcJenisLabel, kcTotalItems } from "@/lib/kecermatan";

export const metadata: Metadata = { title: "Kuis" };

export default async function KuisIntro({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pesan?: string }>;
}) {
  const user = await requireRole("SISWA");
  const { id } = await params;
  const { pesan } = await searchParams;
  const schedule = await loadStudentSchedule(user.id);
  if (!schedule || schedule.missing.length) notFound();
  const a = (await listStudentAssessments(user.id, schedule)).find((x) => x.id === id);
  if (!a) notFound();
  const av = a.availability;
  const left = a.maxAttempts === 0 ? null : a.maxAttempts - a.attemptsUsed;
  const kelompok = !!a.kecermatan?.paket?.some((c) => c.kind === "KELOMPOK");
  const canStart = av.state === "terbuka" && (left == null || left > 0 || !!a.inProgressId);

  const header = (
    <header className="flex flex-col gap-2 bg-navy-900 px-5 pt-[max(14px,env(safe-area-inset-top))] pb-5 text-white">
      <Link href="/siswa/nilai" className="flex h-11 w-fit items-center gap-1 text-sm font-semibold text-[#b8c2d6]">
        <Icon size={18}>
          <path d="M15 18l-6-6 6-6" />
        </Icon>
        Kuis & nilai
      </Link>
      <span className="text-xs font-bold tracking-wide text-gold-400 uppercase">
        {SUBJECT_LABEL[a.subject]} · {a.kecermatan ? "Tes kecermatan" : a.kind === "TRYOUT" ? "Try out" : "Kuis"}
      </span>
      <h1 className="text-xl leading-snug font-extrabold">{a.title}</h1>
    </header>
  );

  return (
    <SiswaShell active="nilai" header={header}>
      {pesan && <Notice tone="warn">{pesan}</Notice>}
      {a.kecermatan ? (
        <Card className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Kolom" value={String(a.kecermatan.kolom)} />
          <Stat label="Waktu/kolom" value={`${a.kecermatan.detik} dtk`} />
          <Stat label="Kesempatan" value={left == null ? "Bebas" : `${Math.max(left, 0)} lagi`} />
        </Card>
      ) : (
      <Card className="grid grid-cols-3 gap-2 text-center">
        <Stat label="Soal" value={String(a.questionCount)} />
        <Stat label="Waktu" value={`${a.durationMinutes} mnt`} />
        <Stat label="Kesempatan" value={left == null ? "Bebas" : `${Math.max(left, 0)} lagi`} />
      </Card>
      )}
      {a.kecermatan ? (
        <Card className="flex flex-col gap-2 text-sm leading-relaxed">
          <h2 className="font-extrabold">Cara mengerjakan</h2>
          {kelompok ? (
            <>
              <p>
                {kcJenisLabel(a.kecermatan)}. Setiap kolom punya <strong>5 kelompok huruf</strong> berlabel A–E. Tiap
                soal berisi huruf-huruf <strong>salah satu kelompok</strong> dengan urutan diacak; tekan huruf
                kelompoknya.
              </p>
              <div className="flex flex-col gap-2 rounded-xl bg-surface p-3">
                <span className="text-xs font-bold text-muted">CONTOH</span>
                <div className="grid grid-cols-5 text-center font-mono text-sm font-bold">
                  {["KDUQO", "PSMFE", "CKRUF", "LSITD", "WLRFE"].map((g, i) => (
                    <span key={i} className="flex flex-col items-center gap-0.5">
                      {g}
                      <span className="text-xs text-brand-600">{"ABCDE"[i]}</span>
                    </span>
                  ))}
                </div>
                <span>
                  Soal: <strong className="font-mono">SDTIL</strong> → hurufnya sama dengan LSITD = <strong>D</strong>
                </span>
              </div>
            </>
          ) : (
            <>
              <p>
                {kcJenisLabel(a.kecermatan)}. Setiap kolom punya <strong>kunci 5 karakter</strong> berlabel A–E. Tiap
                soal menampilkan 4 karakter; tekan huruf dari karakter yang <strong>hilang</strong>.
              </p>
          <div className="flex flex-col gap-2 rounded-xl bg-surface p-3">
            <span className="text-xs font-bold text-muted">CONTOH</span>
            <div className="grid grid-cols-5 text-center">
              {["7", "s:bintang", "K", "3", "s:bulat"].map((ch, i) => (
                <span key={i} className="flex flex-col items-center gap-0.5">
                  <KcChar value={ch} size={22} />
                  <span className="text-xs font-bold text-brand-600">{"ABCDE"[i]}</span>
                </span>
              ))}
            </div>
            <span className="flex items-center gap-2">
              Soal:
              {["s:bulat", "7", "3", "K"].map((ch, i) => (
                <KcChar key={i} value={ch} size={22} />
              ))}
              → yang hilang ★ = <strong>B</strong>
            </span>
          </div>
            </>
          )}
          <ul className="list-disc pl-5">
            <li>
              {a.kecermatan.kolom} kolom, {kcTotalItems(a.kecermatan)} soal, waktu {a.kecermatan.detik} detik per kolom (total{" "}
              {Math.ceil((a.kecermatan.kolom * a.kecermatan.detik) / 60)} menit). Kolom berganti otomatis.
            </li>
            <li>Kerjakan secepat dan seteliti mungkin. Soal tidak bisa diulang atau dilewati.</li>
            <li>Nilai: kecepatan, ketelitian, keajegan (ritme rata antarkolom), dan ketahanan (tidak menurun di akhir), lengkap dengan grafik per kolom.</li>
            <li>Waktu berjalan sejak tombol Mulai ditekan. Siapkan sinyal stabil dan jangan pindah aplikasi.</li>
          </ul>
        </Card>
      ) : (
      <Card className="flex flex-col gap-1.5 text-sm leading-relaxed">
        <h2 className="font-extrabold">Sebelum mulai</h2>
        <ul className="list-disc pl-5">
          <li>Waktu berjalan sejak tombol Mulai ditekan dan tidak berhenti walau aplikasi ditutup.</li>
          <li>Jawaban tersimpan otomatis. Bila sinyal putus, buka lagi dan lanjutkan.</li>
          <li>Saat waktu habis, jawaban yang sudah tersimpan langsung dinilai.</li>
          {a.kind === "TRYOUT" && <li>Kerjakan sendiri seperti ujian sungguhan supaya nilaimu jujur menggambarkan kemampuanmu.</li>}
        </ul>
      </Card>
      )}
      {a.latest != null && (
        <Card className="flex items-center justify-between">
          <span className="text-sm">Nilai terakhirmu</span>
          <strong className="text-xl">{formatScore(a.latest)}</strong>
        </Card>
      )}
      {canStart ? (
        <form action={startQuiz}>
          <input type="hidden" name="assessmentId" value={a.id} />
          <Button variant="gold" className="w-full">
            {a.inProgressId ? "Lanjutkan mengerjakan" : "Mulai sekarang"}
          </Button>
        </form>
      ) : (
        <Notice tone="info">
          {av.state === "terkunci"
            ? `Terbuka ${av.opensOn ? formatDayLong(av.opensOn) : "setelah dijadwalkan"} pukul 00.00 WITA.`
            : av.state === "berakhir"
              ? "Masa belajar paketmu sudah berakhir."
              : "Kesempatan mengerjakan sudah habis."}
        </Notice>
      )}
      {a.lastAttemptId && (
        <Link href={`/siswa/hasil/${a.lastAttemptId}`} className="text-center text-sm font-bold text-brand-600">
          Lihat hasil terakhir
        </Link>
      )}
    </SiswaShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <strong className="text-lg">{value}</strong>
      <span className="text-xs text-muted">{label}</span>
    </div>
  );
}
