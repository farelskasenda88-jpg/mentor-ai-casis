import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/consent";
import { parseDateOnly } from "@/lib/date";
import { SUBJECT_LABEL, dateKey, todayDate } from "@/lib/jadwal";
import { loadTeachingSchedule } from "@/lib/jadwal-db";
import { calendarUrls, sessionsByDate, weekDates, type TeachingSession } from "@/lib/kalender";
import { formatDayLong, formatTime } from "@/lib/siswa";
import { AppShell } from "@/components/app-shell";
import { KalenderBulan, KalenderNav, TautanKalender, type CalendarView } from "@/components/kalender";
import { KIND_LABEL, SUBJECT_COLOR } from "@/components/siswa-shell";
import { Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Kalender mengajar" };

// Kalender mengajar (HANYA MELIHAT): jadwal semua kelas yang dipegang guru, dihitung otomatis dari
// jam kelas + silabus + tanggal mulai siswa yang diatur admin. Admin melihat semua kelas aktif.

const BASE = "/pelatih/jadwal";

export default async function KalenderMengajar({
  searchParams,
}: {
  searchParams: Promise<{ tampilan?: string; tgl?: string }>;
}) {
  const user = await requireRole("PELATIH", "ADMIN");
  const today = todayDate();
  const params = await searchParams;
  const view: CalendarView = params.tampilan === "minggu" ? "minggu" : "bulan";
  const selected = parseDateOnly(params.tgl ?? "") ?? today;

  const { classes, sessions } = await loadTeachingSchedule(user);
  const byDate = sessionsByDate(sessions) as Map<string, TeachingSession[]>;
  const listFor = (d: Date) => byDate.get(dateKey(d)) ?? [];

  const me = await db.user.findUnique({ where: { id: user.id }, select: { calendarToken: true } });
  const urls = me?.calendarToken ? calendarUrls(appUrl(), me.calendarToken) : null;
  const back = user.role === "PELATIH" ? "/pelatih" : "/admin";

  return (
    <AppShell user={user} wide>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-extrabold">Kalender mengajar</h1>
        <Link href={back} className="text-sm font-semibold text-brand-600 underline">
          ← Kembali
        </Link>
      </div>
      <p className="text-sm text-muted">
        {user.role === "PELATIH" ? "Jadwal kelas yang Anda pegang" : "Jadwal semua kelas aktif"}
        {classes.length > 0 && `: ${classes.map((c) => `${c.name} (${c.students} siswa)`).join(", ")}`}. Jadwal dihitung
        otomatis dari jam kelas, silabus, dan tanggal mulai siswa yang diatur admin. Semua jam WITA.
      </p>

      {classes.length === 0 ? (
        <Notice tone="info">Anda belum memegang kelas. Minta admin menambahkan Anda sebagai guru di halaman kelas.</Notice>
      ) : sessions.length === 0 ? (
        <Notice tone="info">
          Belum ada pertemuan terjadwal. Jadwal muncul setelah kelas punya jam kelas, dan siswanya punya paket dan
          tanggal mulai.
        </Notice>
      ) : null}

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <KalenderNav base={BASE} view={view} selected={selected} today={today} />
          {view === "bulan" && <KalenderBulan base={BASE} selected={selected} today={today} listFor={listFor} />}
        </div>
        <div className="flex flex-col gap-3">
          {(view === "bulan" ? [selected] : weekDates(selected)).map((d) => (
            <DayList key={dateKey(d)} day={d} today={today} list={listFor(d)} />
          ))}
        </div>
      </div>
      <div className="max-w-xl">
        <LinkCard urls={urls} />
      </div>
    </AppShell>
  );
}

function LinkCard({ urls }: { urls: ReturnType<typeof calendarUrls> | null }) {
  return (
    <TautanKalender
      urls={urls}
      title="Jadwal mengajar di HP"
      intro="Tambahkan jadwal mengajar ke Google Calendar atau kalender iPhone. Jadwal ikut berubah otomatis bila admin mengubah jam kelas."
      privacy="Tautan ini khusus untuk Anda. Jangan dibagikan. Isinya jadwal, nama kelas, dan jumlah siswa, tanpa nama siswa."
    />
  );
}

function DayList({ day, today, list }: { day: Date; today: Date; list: TeachingSession[] }) {
  const isToday = day.getTime() === today.getTime();
  return (
    <div className="flex flex-col gap-2">
      <h2 className={`pt-1 text-xs font-bold ${isToday ? "text-brand-600" : "text-muted"}`}>
        {isToday ? "Hari ini · " : ""}
        {formatDayLong(day)}
      </h2>
      {list.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-white px-3.5 py-3 text-sm text-muted">
          Tidak ada jadwal mengajar.
        </p>
      ) : (
        list.map((x) => (
          <div key={x.key} className="flex items-start gap-3 rounded-2xl border border-line bg-white px-3.5 py-3">
            <span className="w-14 shrink-0 text-xs leading-snug font-bold text-muted">
              {formatTime(x.startTime)}
              {x.endTime && `\n–${formatTime(x.endTime)}`}
            </span>
            <span className="flex min-w-0 grow flex-col gap-0.5">
              <span className={`text-[11px] font-extrabold tracking-wide uppercase ${SUBJECT_COLOR[x.subject]}`}>
                {SUBJECT_LABEL[x.subject]}
                {x.kind !== "MATERI" && ` · ${KIND_LABEL[x.kind]}`}
              </span>
              <strong className="text-sm leading-snug">
                {x.topic}
                {x.parts > 1 && (
                  <span className="font-semibold text-muted">
                    {" "}
                    ({x.part}/{x.parts})
                  </span>
                )}
              </strong>
              {x.subtopic && <span className="line-clamp-1 text-xs text-muted">{x.subtopic}</span>}
              <span className="text-xs text-muted">
                {x.className} · {x.students} siswa · tingkat {x.levels.toSorted().join("/")}
                {x.room && ` · ${x.room}`}
              </span>
            </span>
          </div>
        ))
      )}
    </div>
  );
}
