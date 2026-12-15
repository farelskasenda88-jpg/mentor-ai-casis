import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { formatDateId } from "@/lib/date";
import { todayDate } from "@/lib/jadwal";
import { DELIVERY_LABEL } from "@/lib/paket";
import {
  matriculationProgress,
  whenLabel,
  LEVEL_LABEL,
  daysBetween,
  formatDayLong,
  formatShort,
  formatTime,
  greeting,
  nextTryout,
  sessionStatus,
  studyProgress,
} from "@/lib/siswa";
import { isReady, loadPrimarySchedule } from "@/lib/siswa-db";
import { listStudentAssessments } from "@/lib/kuis-db";
import { Logo, Notice } from "@/components/ui";
import { Icon, SessionRow, SiswaShell, TABS, TAB_COLOR } from "@/components/siswa-shell";
import { PengumumanCard } from "@/components/pengumuman";
import { listForStudent } from "@/lib/pengumuman-db";
import { InstallApp } from "@/components/pwa";
import { AdminWaButton } from "@/components/admin-wa";

export const metadata: Metadata = { title: "Beranda" };

export default async function BerandaSiswa() {
  const user = await requireRole("SISWA");
  const [s, announcements] = await Promise.all([loadPrimarySchedule(user.id), listForStudent(user.id)]);
  const today = todayDate();
  const ready = isReady(s);
  const progress = ready ? studyProgress(s.start, s.lastDay, today) : null;
  const todays = ready ? s.sessions.filter((x) => x.date?.getTime() === today.getTime()) : [];
  const upcoming = ready ? s.sessions.find((x) => x.date && x.date > today) : undefined;
  const tryout = ready && !progress!.ended ? nextTryout(s.sessions, today) : null;
  const matr = ready ? matriculationProgress(s.sessions, today) : null;
  const openQuizzes =
    ready && !progress!.ended
      ? (await listStudentAssessments(user.id, s)).filter(
          (a) => a.availability.state === "terbuka" && (a.inProgressId || a.attemptsUsed === 0),
        )
      : [];

  const header = (
    <header className="flex flex-col gap-3.5 bg-navy-900 px-5 pt-[max(18px,env(safe-area-inset-top))] pb-5 text-white">
      <div className="flex items-center gap-2.5">
        <Logo size={36} />
        <div className="flex min-w-0 grow flex-col">
          <span className="text-xs text-[#b8c2d6]">{greeting()},</span>
          <span className="truncate text-[17px] font-extrabold">{user.name}</span>
        </div>
      </div>
      {s && (
        <div className="flex flex-wrap gap-1.5">
          <Chip gold>Program {s.programName}</Chip>
          {s.durationMonths && (
            <Chip>
              Paket {s.durationMonths} bulan{s.deliveryMode && ` · ${DELIVERY_LABEL[s.deliveryMode]}`}
            </Chip>
          )}
          <Chip>{LEVEL_LABEL[s.level]}</Chip>
        </div>
      )}
      {progress && (
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-xs text-[#b8c2d6]">
            <span>Mulai {formatDateId(s!.start!)}</span>
            <span>
              {progress.notStarted
                ? "Belum mulai"
                : progress.ended
                  ? "Masa belajar selesai"
                  : `Hari ke-${progress.day} dari ${progress.total}`}
            </span>
          </div>
          <div
            className="h-2 rounded bg-navy-700"
            role="progressbar"
            aria-label="Kemajuan masa belajar"
            aria-valuenow={progress.percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-2 rounded bg-gold-400" style={{ width: `${Math.max(progress.percent, 2)}%` }} />
          </div>
        </div>
      )}
    </header>
  );

  return (
    <SiswaShell active="beranda" header={header}>
      {!s && (
        <Notice tone="info">
          Akunmu belum terdaftar di program mana pun. Admin Rumah Binlat akan memasukkanmu ke paket dan kelas.
        </Notice>
      )}
      {s && !ready && (
        <Notice tone="info">
          Admin belum mengatur {s.missing.join(", ")}. Jadwal dan materi akan muncul otomatis setelah diatur.
        </Notice>
      )}
      {s && !ready && (
        <AdminWaButton
          text={`Halo admin Mentor AI Rumah Binlat, saya ${user.name} sudah mendaftar di aplikasi. Mohon dibantu memilih paket dan kelas.`}
        />
      )}
      {progress?.notStarted && (
        <Notice tone="info">
          Kelasmu mulai <strong>{formatDateId(s!.start!)}</strong> ({daysBetween(today, s!.start!)} hari lagi). Materi
          pertama terbuka otomatis pada hari itu.
        </Notice>
      )}
      {progress?.ended && (
        <Notice tone="warn">
          Masa belajar paketmu sudah berakhir pada {formatDateId(s!.lastDay!)}.{" "}
          <Link href="/siswa/akun" className="font-bold underline">
            Lihat pilihan paket
          </Link>
        </Notice>
      )}

      <PengumumanCard
        items={announcements.map((a) => ({
          id: a.id,
          title: a.title,
          body: a.body,
          from: a.authorRole === "PELATIH" ? "GURU" : "ADMIN",
          date: a.createdAt,
        }))}
      />

      <MulaiDariSini />

      {matr && !matr.done && (
        <Link
          href="/siswa/jadwal"
          className="flex flex-col gap-1.5 rounded-2xl border-2 border-gold-400 bg-white px-4 py-3.5"
        >
          <strong className="text-sm">Matrikulasi: kejar materi yang terlewat</strong>
          <span className="text-xs text-muted">
            {matr.opened} dari {matr.total} pertemuan sudah terbuka · target selesai {formatDateId(matr.until)}. Kerjakan
            materi dan kuisnya supaya hasilmu setara dengan teman yang mulai lebih dulu.
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-line">
            <span
              className="block h-full rounded-full bg-gold-400"
              style={{ width: `${Math.round((matr.opened / matr.total) * 100)}%` }}
            />
          </span>
        </Link>
      )}

      {tryout && tryout.date && (
        <div className="flex items-center gap-3.5 rounded-2xl border border-line bg-white px-4 py-3.5">
          <div className="flex size-13 shrink-0 flex-col items-center justify-center rounded-xl bg-danger-50 text-danger-600">
            {tryout.date.getTime() === today.getTime() ? (
              <span className="text-xs font-extrabold">HARI INI</span>
            ) : (
              <>
                <span className="text-xl leading-none font-extrabold">{daysBetween(today, tryout.date)}</span>
                <span className="text-[10px] font-bold">HARI</span>
              </>
            )}
          </div>
          <div className="flex flex-col gap-0.5">
            <strong className="text-sm">{tryout.topic}</strong>
            <span className="text-xs text-muted">
              {formatDayLong(tryout.date)} ·{" "}
              {tryout.startTime ? `${formatTime(tryout.startTime)} WITA` : "matrikulasi, dikerjakan mandiri"}
              {/penempatan/i.test(tryout.topic) && " · menentukan Kelas A atau B"}
            </span>
          </div>
        </div>
      )}

      {ready && !progress!.ended && !progress!.notStarted && (
        <>
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-extrabold">Hari ini · {formatDayLong(today)}</h2>
            <Link href="/siswa/jadwal" className="text-[13px] font-bold text-brand-600">
              Lihat jadwal
            </Link>
          </div>
          {todays.length > 0 ? (
            <div className="flex flex-col gap-2.5">
              {todays.map((x) => (
                <SessionRow
                  key={x.key}
                  session={x}
                  status={sessionStatus(x, today, s.lastDay)}
                  when={whenLabel(x)}
                />
              ))}
            </div>
          ) : (
            <p className="rounded-2xl border border-line bg-white px-4 py-3.5 text-sm text-muted">
              Tidak ada pertemuan hari ini.
              {upcoming?.date && (
                <>
                  {" "}
                  Pertemuan berikutnya <strong className="text-ink">{formatShort(upcoming.date)}</strong> pukul{" "}
                  {formatTime(upcoming.startTime)}.
                </>
              )}
            </p>
          )}
        </>
      )}

      {openQuizzes.length > 0 && (
        <Link
          href="/siswa/nilai"
          className="flex items-center gap-3.5 rounded-2xl border border-gold-400 bg-white px-4 py-3.5"
        >
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-warn-50 text-xl font-extrabold text-warn-800">
            {openQuizzes.length}
          </div>
          <div className="flex grow flex-col gap-0.5">
            <strong className="text-sm">Kuis & try out menunggu dikerjakan</strong>
            <span className="text-xs text-muted">{openQuizzes.slice(0, 2).map((a) => a.title).join(" · ")}</span>
          </div>
        </Link>
      )}

      {ready && !progress!.notStarted && (
        <Link
          href="/siswa/laporan"
          className="flex items-center gap-3.5 rounded-2xl border border-line bg-white px-4 py-3.5 transition hover:border-brand-600"
        >
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Icon>
              <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
            </Icon>
          </div>
          <div className="flex grow flex-col gap-0.5">
            <strong className="text-sm">Laporan belajarku</strong>
            <span className="text-xs text-muted">Progres minggu ini dan peringkatmu di kelas</span>
          </div>
        </Link>
      )}

      <InstallApp />

      <div className="flex items-center gap-3 rounded-2xl bg-navy-900 px-4 py-3.5 text-white">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-navy-800 text-[#4cc3ea]">
          <Icon>
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z" />
          </Icon>
        </div>
        <div className="flex flex-col gap-0.5">
          <strong className="text-sm">Tanya Mentor AI</strong>
          <span className="text-xs text-[#b8c2d6]">Tutor AI dari materi Rumah Binlat · segera hadir</span>
        </div>
      </div>
    </SiswaShell>
  );
}

function Chip({ children, gold = false }: { children: React.ReactNode; gold?: boolean }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs ${
        gold ? "bg-gold-400 font-extrabold text-navy-900" : "bg-navy-800 font-semibold text-[#dce3f0]"
      }`}
    >
      {children}
    </span>
  );
}

const LANGKAH = [
  { id: "jadwal", text: "Lihat jadwal kelasmu hari ini" },
  { id: "materi", text: "Pelajari materi yang sudah terbuka" },
  { id: "nilai", text: "Kerjakan kuis & try out, lihat nilaimu" },
  { id: "akun", text: "Cek paket dan masa aktifmu" },
] as const;

/** Petunjuk "mulai dari sini": 4 langkah berwarna, warnanya sama dengan menu bawah. */
function MulaiDariSini() {
  return (
    <section aria-labelledby="judul-mulai" className="flex flex-col gap-2.5">
      <h2 id="judul-mulai" className="text-base font-extrabold">
        Mulai dari sini
      </h2>
      <div className="grid grid-cols-2 gap-2.5">
        {LANGKAH.map((l, i) => {
          const tab = TABS.find((t) => t.id === l.id)!;
          const c = TAB_COLOR[l.id];
          return (
            <Link
              key={l.id}
              href={tab.href}
              className={`flex flex-col gap-2 rounded-2xl px-3.5 py-3 transition active:scale-[0.98] ${c.box}`}
            >
              <span className="flex items-center justify-between">
                <span className="flex size-9 items-center justify-center rounded-xl bg-white/20">
                  <Icon>{tab.icon}</Icon>
                </span>
                <span className="text-2xl leading-none font-extrabold opacity-60">{i + 1}</span>
              </span>
              <strong className="text-[15px] leading-tight">{tab.label}</strong>
              <span className="text-xs leading-snug opacity-90">{l.text}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
