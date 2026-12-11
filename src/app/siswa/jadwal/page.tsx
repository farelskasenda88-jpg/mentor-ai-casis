import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/consent";
import { formatDateId, parseDateOnly } from "@/lib/date";
import { DAYS_PER_STUDY_MONTH, addDays, dateKey, todayDate, type ScheduledSession, type Subject } from "@/lib/jadwal";
import {
  calendarUrls,
  formatMonthYear,
  monthGrid,
  sessionsByDate,
  shiftMonth,
  weekDates,
} from "@/lib/kalender";
import {
  currentStudyMonth,
  formatDayLong,
  formatRange,
  matriculationProgress,
  sessionStatus,
  whenLabel,
} from "@/lib/siswa";
import { isReady, loadPrimarySchedule } from "@/lib/siswa-db";
import { disableCalendarLink, resetCalendarLink } from "@/app/actions/kalender";
import { Notice } from "@/components/ui";
import { SalinTautan } from "@/components/salin-tautan";
import { PageHeader, SessionRow, SiswaShell } from "@/components/siswa-shell";

export const metadata: Metadata = { title: "Jadwal" };

// Jadwal siswa dalam bentuk kalender (bulanan dan mingguan), semua tanggal dan jam WITA.
// Di bawahnya: tautan langganan pribadi supaya jadwal muncul di Google Calendar / kalender iPhone.

const DOT: Record<Subject, string> = {
  AKADEMIK: "bg-[#c98a00]",
  PSIKOTES: "bg-brand-600",
  JASMANI: "bg-danger-600",
  TAMBAHAN: "bg-ok-700",
};
const LEGEND: [Subject, string][] = [
  ["AKADEMIK", "Akademik"],
  ["PSIKOTES", "Psikotes"],
  ["JASMANI", "Jasmani"],
  ["TAMBAHAN", "Tambahan"],
];
const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

type View = "bulan" | "minggu";
const href = (view: View, d: Date) => `/siswa/jadwal?tampilan=${view}&tgl=${dateKey(d)}`;

export default async function JadwalSiswa({
  searchParams,
}: {
  searchParams: Promise<{ tampilan?: string; tgl?: string }>;
}) {
  const user = await requireRole("SISWA");
  const s = await loadPrimarySchedule(user.id);
  const today = todayDate();

  if (!isReady(s)) {
    return (
      <SiswaShell active="jadwal" header={<PageHeader title="Jadwal" />}>
        <Notice tone="info">
          {s
            ? `Admin belum mengatur ${s.missing.join(", ")}. Jadwal akan muncul otomatis setelah diatur.`
            : "Akunmu belum terdaftar di program mana pun."}
        </Notice>
      </SiswaShell>
    );
  }

  const params = await searchParams;
  const view: View = params.tampilan === "minggu" ? "minggu" : "bulan";
  const fallback = today < s.start ? s.start : today > s.lastDay ? s.lastDay : today;
  const selected = parseDateOnly(params.tgl ?? "") ?? fallback;
  const byDate = sessionsByDate(s.sessions);
  const listFor = (d: Date) => byDate.get(dateKey(d)) ?? [];
  const inAccess = (d: Date) => d >= s.start && d <= s.lastDay;

  const perMonth = s.intensive ? DAYS_PER_STUDY_MONTH / 2 : DAYS_PER_STUDY_MONTH;
  const months = [...new Set(s.sessions.map((x) => x.month))];
  const studyMonth = currentStudyMonth(s.start, today, Math.max(...months, 1), perMonth);
  const matr = matriculationProgress(s.sessions, today);
  const unscheduled = s.sessions.filter((x) => !x.date).length;

  const me = await db.user.findUnique({ where: { id: user.id }, select: { calendarToken: true } });
  const urls = me?.calendarToken ? calendarUrls(appUrl(), me.calendarToken) : null;

  const week = weekDates(selected);
  const prev = view === "bulan" ? shiftMonth(selected, -1) : addDays(selected, -7);
  const next = view === "bulan" ? shiftMonth(selected, 1) : addDays(selected, 7);
  const title = view === "bulan" ? formatMonthYear(selected) : formatRange(week[0], week[6]);

  return (
    <SiswaShell
      active="jadwal"
      header={
        <PageHeader title="Jadwal">
          <div className="flex items-center gap-2">
            <div role="tablist" aria-label="Tampilan" className="flex rounded-full bg-[#eef1f6] p-1 text-xs font-bold">
              {(["bulan", "minggu"] as const).map((v) => (
                <Link
                  key={v}
                  role="tab"
                  aria-selected={v === view}
                  href={href(v, selected)}
                  className={`rounded-full px-3 py-1.5 ${v === view ? "bg-navy-900 text-white" : "text-muted"}`}
                >
                  {v === "bulan" ? "Bulanan" : "Mingguan"}
                </Link>
              ))}
            </div>
            <Link
              href={href(view, today)}
              className="ml-auto rounded-full border border-line px-3 py-1.5 text-xs font-bold text-brand-600"
            >
              Hari ini
            </Link>
          </div>
          <div className="flex items-center justify-between">
            <Link href={href(view, prev)} aria-label="Sebelumnya" className="rounded-full px-3 py-1 text-lg font-bold">
              ‹
            </Link>
            <strong className="text-sm capitalize">{title}</strong>
            <Link href={href(view, next)} aria-label="Berikutnya" className="rounded-full px-3 py-1 text-lg font-bold">
              ›
            </Link>
          </div>
        </PageHeader>
      }
    >
      {view === "bulan" ? (
        <>
          <section aria-label={`Kalender ${formatMonthYear(selected)}`} className="rounded-2xl border border-line bg-white p-2">
            <div className="grid grid-cols-7 text-center text-[11px] font-bold text-muted">
              {WEEKDAYS.map((w) => (
                <span key={w} className="py-1">
                  {w}
                </span>
              ))}
            </div>
            {monthGrid(selected.getUTCFullYear(), selected.getUTCMonth()).map((row) => (
              <div key={dateKey(row[0])} className="grid grid-cols-7">
                {row.map((d) => {
                  const list = listFor(d);
                  const subjects = [...new Set(list.map((x) => x.subject))];
                  const outside = d.getUTCMonth() !== selected.getUTCMonth();
                  const isToday = d.getTime() === today.getTime();
                  const isSel = d.getTime() === selected.getTime();
                  const tryout = list.some((x) => x.kind === "TRYOUT");
                  return (
                    <Link
                      key={dateKey(d)}
                      href={href("bulan", d)}
                      aria-label={`${formatDayLong(d)}, ${list.length} pertemuan`}
                      aria-current={isSel ? "date" : undefined}
                      className={`m-0.5 flex min-h-12 flex-col items-center gap-1 rounded-lg py-1 text-sm ${
                        isSel ? "bg-navy-900 text-white" : isToday ? "bg-brand-50 font-extrabold text-brand-600" : ""
                      } ${outside || !inAccess(d) ? "opacity-40" : ""}`}
                    >
                      <span className="leading-none font-semibold">{d.getUTCDate()}</span>
                      <span className="flex gap-0.5">
                        {subjects.map((sub) => (
                          <span key={sub} className={`size-1.5 rounded-full ${DOT[sub]}`} />
                        ))}
                      </span>
                      {tryout && (
                        <span className="rounded bg-gold-400 px-1 text-[9px] leading-tight font-extrabold text-navy-900">
                          TO
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
            <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 pt-2 text-[11px] text-muted">
              {LEGEND.map(([sub, label]) => (
                <span key={sub} className="flex items-center gap-1">
                  <span className={`size-2 rounded-full ${DOT[sub]}`} />
                  {label}
                </span>
              ))}
              <span className="flex items-center gap-1">
                <span className="rounded bg-gold-400 px-1 text-[9px] font-extrabold text-navy-900">TO</span>
                Try out
              </span>
            </div>
          </section>
          <DayList day={selected} today={today} lastDay={s.lastDay} list={listFor(selected)} />
        </>
      ) : (
        week.map((d) => <DayList key={dateKey(d)} day={d} today={today} lastDay={s.lastDay} list={listFor(d)} />)
      )}

      {matr && !matr.done && (
        <Notice tone="warn">
          Matrikulasi (kejar materi yang terlewat): {matr.opened} dari {matr.total} pertemuan sudah terbuka, selesai{" "}
          {formatDateId(matr.until)}. Pertemuan ini tampil di kalender tanpa jam tetap.
        </Notice>
      )}
      {unscheduled > 0 && (
        <Notice tone="warn">
          {unscheduled} pertemuan belum kebagian jam di jadwal kelas. Beri tahu admin agar jam kelas ditambah.
        </Notice>
      )}
      {studyMonth === 1 && s.level === "C" && months.length > 1 && (
        <Notice tone="warn">
          Mulai bulan 2 (Modul 1–5) kamu belajar di Kelas A atau B sesuai hasil try out penempatan. Materi
          menyesuaikan setelah admin menetapkan kelasmu.
        </Notice>
      )}

      <CalendarLink urls={urls} />
    </SiswaShell>
  );
}

function DayList({
  day,
  today,
  lastDay,
  list,
}: {
  day: Date;
  today: Date;
  lastDay: Date;
  list: ScheduledSession[];
}) {
  const isToday = day.getTime() === today.getTime();
  return (
    <div className="flex flex-col gap-2">
      <h2 className={`pt-1 text-xs font-bold ${isToday ? "text-brand-600" : "text-muted"}`}>
        {isToday ? "Hari ini · " : ""}
        {formatDayLong(day)}
      </h2>
      {list.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-3.5 py-3 text-sm text-muted">Tidak ada pertemuan.</p>
      ) : (
        list.map((x) => (
          <SessionRow key={x.key} session={x} status={sessionStatus(x, today, lastDay)} when={whenLabel(x)} />
        ))
      )}
    </div>
  );
}

function CalendarLink({ urls }: { urls: ReturnType<typeof calendarUrls> | null }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-gold-400 bg-white px-3.5 py-4">
      <div>
        <h2 className="text-base font-extrabold">Jadwal di HP kamu</h2>
        <p className="text-sm text-muted">
          Tambahkan jadwal ini ke Google Calendar atau kalender iPhone. Jadwal ikut berubah otomatis dan HP akan
          mengingatkan sebelum pelajaran dimulai.
        </p>
      </div>

      {!urls ? (
        <form action={resetCalendarLink}>
          <button className="h-12 w-full rounded-xl bg-brand-600 px-5 text-base font-bold text-white hover:bg-[#164286]">
            Buat tautan kalender pribadi
          </button>
        </form>
      ) : (
        <>
          <a
            href={urls.google}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-12 items-center justify-center rounded-xl bg-brand-600 px-5 text-base font-bold text-white hover:bg-[#164286]"
          >
            Tambahkan ke Google Calendar
          </a>
          <a
            href={urls.webcal}
            className="flex h-12 items-center justify-center rounded-xl border border-[#c9d2e3] bg-white px-5 text-base font-bold hover:bg-surface"
          >
            Tambahkan ke kalender iPhone
          </a>

          <details className="text-sm">
            <summary className="cursor-pointer font-bold text-brand-600">Cara memasang (baca dulu)</summary>
            <div className="mt-2 flex flex-col gap-2 leading-relaxed text-muted">
              <p>
                <strong className="text-ink">Google Calendar (Android/laptop):</strong> tekan tombol biru, masuk ke akun
                Google, lalu pilih <em>Tambahkan</em>. Jika di HP Android tidak berhasil, buka tautan dari laptop atau
                Chrome mode desktop, atau salin tautan di bawah lalu tempel di Google Calendar web: Setelan → Tambahkan
                kalender → Dari URL. Setelah itu jadwal juga muncul di aplikasi Google Calendar di HP.
              </p>
              <p>
                <strong className="text-ink">iPhone:</strong> tekan tombol kedua, lalu pilih <em>Berlangganan</em>.
                Bisa juga lewat Pengaturan → Kalender → Akun → Tambah Akun → Lainnya → Tambah Kalender Langganan, lalu
                tempel tautan di bawah.
              </p>
              <p>
                Google memperbarui kalender langganan kira-kira sekali sehari, jadi perubahan jadwal bisa terlambat
                muncul. Jadwal yang paling baru selalu ada di halaman ini.
              </p>
            </div>
          </details>

          <SalinTautan url={urls.https} />
          <p className="text-xs leading-relaxed text-muted">
            Tautan ini khusus untukmu. Jangan dibagikan. Isinya hanya jadwal belajar, tanpa nama atau nilai. Jika
            tautan terlanjur tersebar, tekan <em>Ganti tautan</em>: tautan lama langsung mati dan kamu perlu memasang
            ulang tautan baru.
          </p>
          <div className="flex gap-2">
            <form action={resetCalendarLink} className="grow">
              <button className="h-10 w-full rounded-xl border border-[#c9d2e3] bg-white text-sm font-bold hover:bg-surface">
                Ganti tautan
              </button>
            </form>
            <form action={disableCalendarLink} className="grow">
              <button className="h-10 w-full rounded-xl border border-danger-600 bg-white text-sm font-bold text-danger-600 hover:bg-danger-50">
                Matikan tautan
              </button>
            </form>
          </div>
        </>
      )}
    </section>
  );
}
