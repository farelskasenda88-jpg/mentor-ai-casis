// Perhitungan tampilan siswa (langkah 3 "Mata").
// Tanpa akses database supaya mudah diuji. Semua tanggal = tanggal kalender WITA (Date UTC tengah malam).

import { TIME_ZONE } from "./date";
import { DAYS_PER_STUDY_MONTH, accessState, addDays, type ScheduledSession } from "./jadwal";

const DAY_MS = 86_400_000;

export const LEVEL_LABEL = { C: "Kelas C (Dasar)", A: "Kelas A (Unggulan)", B: "Kelas B (Penguatan)" } as const;

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

/** "Hari ke-11 dari 182" dan persentase kemajuan masa belajar. */
export function studyProgress(start: Date, lastDay: Date, today: Date) {
  const total = daysBetween(start, lastDay) + 1;
  const raw = daysBetween(start, today) + 1;
  const day = Math.min(Math.max(raw, 0), total);
  return { day, total, percent: Math.round((day / total) * 100), notStarted: raw < 1, ended: raw > total };
}

export type SessionStatus = "hari-ini" | "terbuka" | "terkunci" | "berakhir" | "belum-terjadwal";

export function sessionStatus(s: Pick<ScheduledSession, "date">, today: Date, lastDay: Date): SessionStatus {
  if (!s.date) return "belum-terjadwal";
  const state = accessState(s, today, lastDay);
  if (state === "terbuka") return s.date.getTime() === today.getTime() ? "hari-ini" : "terbuka";
  return state;
}

/** Bulan belajar yang sedang berjalan (1 bulan belajar = 4 minggu; paket padat 2 minggu), dibatasi 1..jumlah bulan. */
export function currentStudyMonth(start: Date, today: Date, months: number, daysPerMonth = DAYS_PER_STUDY_MONTH): number {
  const m = Math.floor(daysBetween(start, today) / daysPerMonth) + 1;
  return Math.min(Math.max(m, 1), Math.max(months, 1));
}

export type WeekState = "selesai" | "berjalan" | "terkunci";

export type StudyWeek = {
  week: number; // minggu ke- dalam bulan belajar (1..4)
  from: Date;
  to: Date;
  state: WeekState;
  sessions: ScheduledSession[];
};

/**
 * Membagi pertemuan satu bulan belajar menjadi minggu-minggu (4 minggu; paket padat 2 minggu).
 * Pertemuan matrikulasi tidak ikut di sini (ditampilkan terpisah).
 */
export function weeksOfMonth(
  sessions: ScheduledSession[],
  start: Date,
  lastDay: Date,
  month: number,
  today: Date,
  daysPerMonth = DAYS_PER_STUDY_MONTH,
): StudyWeek[] {
  const monthStart = addDays(start, (month - 1) * daysPerMonth);
  const weeks: StudyWeek[] = [];
  for (let w = 0; w < daysPerMonth / 7; w++) {
    const from = addDays(monthStart, w * 7);
    if (from > lastDay) break;
    const end = addDays(from, 6);
    const to = end > lastDay ? lastDay : end;
    const list = sessions.filter(
      (s) => s.month === month && s.phase !== "MATRIKULASI" && s.date && s.date >= from && s.date <= to,
    );
    const state: WeekState = to < today ? "selesai" : from > today ? "terkunci" : "berjalan";
    weeks.push({ week: w + 1, from, to, state, sessions: list });
  }
  return weeks;
}

/** Jam pertemuan untuk ditampilkan; pertemuan matrikulasi tidak punya jam tetap (belajar mandiri). */
export function whenLabel(s: Pick<ScheduledSession, "startTime" | "phase">): string {
  return s.startTime ? formatTime(s.startTime) : s.phase === "MATRIKULASI" ? "Kejar" : "";
}

/** Ringkasan matrikulasi: berapa pertemuan yang sudah terbuka dan kapan masa kejar selesai. */
export function matriculationProgress(sessions: ScheduledSession[], today: Date) {
  const list = sessions.filter((s) => s.phase === "MATRIKULASI" && s.date);
  if (!list.length) return null;
  const opened = list.filter((s) => s.date! <= today).length;
  const until = list.reduce((d, s) => (s.date! > d ? s.date! : d), list[0].date!);
  return { total: list.length, opened, until, done: today > until };
}

/** Try out berikutnya (hari ini atau sesudahnya). */
export function nextTryout(sessions: ScheduledSession[], today: Date): ScheduledSession | null {
  return sessions.find((s) => s.kind === "TRYOUT" && s.date && s.date >= today) ?? null;
}

/** Sapaan sesuai jam di WITA. */
export function greeting(now: Date = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", hourCycle: "h23" }).format(now),
  );
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 19) return "Selamat sore";
  return "Selamat malam";
}

/** "Sen, 7 Des" */
export function formatShort(d: Date): string {
  return new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(d);
}

/** "Kamis, 3 Des" */
export function formatDayLong(d: Date): string {
  return new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "long", day: "numeric", month: "short" }).format(d);
}

/** "23–29 Nov" atau "30 Nov–6 Des" */
export function formatRange(from: Date, to: Date): string {
  const day = (d: Date) => d.getUTCDate();
  const mon = (d: Date) => new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", month: "short" }).format(d);
  return from.getUTCMonth() === to.getUTCMonth()
    ? `${day(from)}–${day(to)} ${mon(to)}`
    : `${day(from)} ${mon(from)}–${day(to)} ${mon(to)}`;
}

/** "08:00" -> "08.00" (penulisan jam Indonesia). */
export function formatTime(t: string | null): string {
  return t ? t.replace(":", ".") : "";
}

/** Alamat halaman materi satu pertemuan. Kunci pertemuan = `${itemId}:${part}`. */
export function materiHref(key: string): string {
  return `/siswa/materi/${encodeURIComponent(key)}`;
}
