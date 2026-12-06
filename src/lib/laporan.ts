// Perhitungan laporan belajar & peringkat (tanpa database supaya mudah diuji).
import { addDays, type ScheduledSession } from "./jadwal";

export type RankInput = { tryoutAverage: number | null; quizAverage: number | null };

/**
 * Nilai gabungan untuk peringkat: rata-rata dari rata-rata try out dan rata-rata kuis.
 * Bila baru ada salah satu, pakai yang ada. Belum mengerjakan apa pun = null (tidak diberi peringkat).
 */
export function overallScore(r: RankInput): number | null {
  const parts = [r.tryoutAverage, r.quizAverage].filter((x): x is number => x != null);
  if (!parts.length) return null;
  return Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) / 100;
}

export type Ranked<T> = T & { overall: number | null; rank: number | null };

/** Urutkan dari nilai tertinggi. Nilai sama = peringkat sama (1, 2, 2, 4). */
export function rankRows<T extends RankInput>(rows: T[]): Ranked<T>[] {
  const withScore = rows.map((r) => ({ ...r, overall: overallScore(r), rank: null as number | null }));
  const scored = withScore.filter((r) => r.overall != null).sort((a, b) => b.overall! - a.overall!);
  scored.forEach((r, i) => {
    r.rank = i > 0 && scored[i - 1].overall === r.overall ? scored[i - 1].rank : i + 1;
  });
  return [...scored, ...withScore.filter((r) => r.overall == null)];
}

/** Rentang minggu berjalan Senin–Minggu (tanggal kalender WITA). */
export function weekRange(today: Date): { from: Date; to: Date } {
  const dow = today.getUTCDay() === 0 ? 7 : today.getUTCDay(); // 1 = Senin
  const from = addDays(today, 1 - dow);
  return { from, to: addDays(from, 6) };
}

/** Pertemuan yang sudah lewat/terbuka dibanding total jadwal, plus pertemuan minggu ini. */
export function sessionProgress(sessions: ScheduledSession[], today: Date) {
  const scheduled = sessions.filter((s) => s.date);
  const passed = scheduled.filter((s) => s.date! <= today).length;
  const { from, to } = weekRange(today);
  const week = scheduled.filter((s) => s.date! >= from && s.date! <= to);
  return {
    passed,
    total: sessions.length,
    percent: sessions.length ? Math.round((passed / sessions.length) * 100) : 0,
    week: { from, to, total: week.length, passed: week.filter((s) => s.date! <= today).length },
  };
}

/** Baris CSV aman untuk Excel (tanda kutip, koma, baris baru, dan rumus yang disisipkan). */
export function csvCell(v: string | number | null | undefined): string {
  if (v == null) return "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // cegah rumus berbahaya saat dibuka di Excel
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  // BOM agar Excel membaca huruf dengan benar.
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
