import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/consent";
import { formatDateId, parseDateOnly } from "@/lib/date";
import { DAYS_PER_STUDY_MONTH, dateKey, todayDate, type ScheduledSession } from "@/lib/jadwal";
import { calendarUrls, sessionsByDate, weekDates } from "@/lib/kalender";
import { currentStudyMonth, formatDayLong, matriculationProgress, sessionStatus, whenLabel } from "@/lib/siswa";
import { isReady, loadPrimarySchedule } from "@/lib/siswa-db";
import { Notice } from "@/components/ui";
import { KalenderBulan, KalenderNav, TautanKalender, type CalendarView } from "@/components/kalender";
import { PageHeader, SessionRow, SiswaShell } from "@/components/siswa-shell";

export const metadata: Metadata = { title: "Jadwal" };

// Jadwal siswa dalam bentuk kalender (bulanan dan mingguan), semua tanggal dan jam WITA.
// Di bawahnya: tautan langganan pribadi supaya jadwal muncul di Google Calendar / kalender iPhone.

const BASE = "/siswa/jadwal";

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
  const view: CalendarView = params.tampilan === "minggu" ? "minggu" : "bulan";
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

  return (
    <SiswaShell
      active="jadwal"
      header={
        <PageHeader title="Jadwal">
          <KalenderNav base={BASE} view={view} selected={selected} today={today} />
        </PageHeader>
      }
    >
      {view === "bulan" ? (
        <>
          <KalenderBulan base={BASE} selected={selected} today={today} listFor={listFor} inRange={inAccess} />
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

      <TautanKalender
        urls={urls}
        title="Jadwal di HP kamu"
        intro="Tambahkan jadwal ini ke Google Calendar atau kalender iPhone. Jadwal ikut berubah otomatis dan HP akan mengingatkan sebelum pelajaran dimulai."
        privacy="Tautan ini khusus untukmu. Jangan dibagikan. Isinya hanya jadwal belajar, tanpa nama atau nilai."
      />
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
