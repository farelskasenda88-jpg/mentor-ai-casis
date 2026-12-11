// Mesin jadwal otomatis Mentor AI (langkah 2 "Otak").
//
// Cara kerja singkat (untuk pemilik usaha):
// 1. Silabus dibagi per "bulan belajar" (1 bulan belajar = 4 minggu). Bulan 1 = Kelas C, bulan 2–6 = Modul 1–5.
// 2. Tiap kelas punya slot mingguan per bidang, mis. Akademik Senin–Sabtu 08.00, Psikotes Senin/Rabu/Jumat 10.15.
// 3. Pertemuan silabus diisikan berurutan ke slot-slot itu, mulai dari tanggal mulai siswa.
// 4. Materi, kuis, dan try out sebuah pertemuan TERBUKA mulai tanggal pertemuan itu (WITA) sampai akses paket berakhir.
//
// Aturan SEMENTARA (keputusan pemilik 11 Des 2026, akan disempurnakan bersama silabus sebenarnya):
// - Paket lebih panjang dari silabus (mis. 12 bulan, silabus 6 bulan): bulan sesudah silabus habis
//   MENGULANG Modul 1–5 sebagai "pendalaman" (lebih banyak latihan soal), dan bulan terakhir = "simulasi seleksi"
//   (semua try out diulang). Begitu silabus bulan 7–12 diimpor, isi asli itu yang dipakai.
// - Paket padat (pace 2): materi 2x lipat bulan paket; 1 bulan belajar = 2 minggu, tiap slot berisi 2 pertemuan.
// - Matrikulasi: siswa yang masuk kelas angkatan setelah kelas berjalan (joinedAt). Pertemuan yang terlewat
//   dibuka bertahap dalam 2 minggu per bulan yang tertinggal (maks. 3 bulan), tanpa jam tetap.
//
// Semua tanggal di sini adalah tanggal kalender (Date UTC tengah malam, sama seperti kolom @db.Date).
// File ini sengaja tanpa akses database supaya mudah diuji.

import { todayInWita } from "./date";

export const DAYS_PER_STUDY_MONTH = 28;
export const SUBJECTS = ["AKADEMIK", "PSIKOTES", "JASMANI", "TAMBAHAN"] as const;
export type Subject = (typeof SUBJECTS)[number];
export type SessionKind = "MATERI" | "TRYOUT" | "PEMBAHASAN";
export type Level = "C" | "A" | "B";

export const SUBJECT_LABEL: Record<Subject, string> = {
  AKADEMIK: "Akademik",
  PSIKOTES: "Psikotes",
  JASMANI: "Jasmani & Renang",
  TAMBAHAN: "Tambahan",
};
export const WEEKDAY_LABEL = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"] as const;

export type SyllabusItemInput = {
  id: string;
  month: number;
  subject: Subject;
  kind: SessionKind;
  position: number;
  module: string;
  topic: string;
  subtopic?: string | null;
  sessions: number;
  emphasisA?: string | null;
  emphasisB?: string | null;
};

export type SlotInput = {
  weekday: number; // 1 = Senin ... 7 = Minggu
  startTime: string; // "08:00"
  endTime: string;
  subject: Subject;
  level?: Level | null;
  room?: string | null;
};

/** Jenis pertemuan tambahan dari aturan sementara (null = pertemuan biasa sesuai silabus). */
export type SessionPhase = "PENDALAMAN" | "SIMULASI" | "MATRIKULASI";

export type ScheduledSession = {
  key: string; // `${itemId}:${part}` (+ `:u${bulan}` untuk pertemuan ulangan) — stabil, dipakai untuk menautkan materi/kuis
  itemId: string;
  part: number; // pertemuan ke- untuk materi ini
  parts: number; // jumlah pertemuan materi ini
  month: number;
  subject: Subject;
  kind: SessionKind;
  module: string;
  topic: string;
  subtopic: string | null;
  emphasis: string | null; // penekanan sesuai tingkat siswa (A/B)
  date: Date | null; // null = tidak kebagian slot (slot kurang)
  startTime: string | null;
  endTime: string | null;
  room: string | null;
  phase: SessionPhase | null;
};

// ---------- tanggal kalender ----------

export function addDays(d: Date, days: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days));
}

/** Tambah bulan kalender; tanggal 31 Jan + 1 bulan = 28/29 Feb (tidak meloncat ke Maret). */
export function addMonths(d: Date, months: number): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), lastDay)));
}

/** 1 = Senin ... 7 = Minggu. */
export function weekdayOf(d: Date): number {
  const w = d.getUTCDay();
  return w === 0 ? 7 : w;
}

/** Tanggal hari ini di WITA sebagai tanggal kalender. */
export function todayDate(now: Date = new Date()): Date {
  const t = todayInWita(now);
  return new Date(Date.UTC(t.year, t.month - 1, t.day));
}

export function sameDate(a: Date, b: Date): boolean {
  return a.getTime() === b.getTime();
}

/** Hari terakhir akses: mulai 6 Jan + 6 bulan → 5 Jul. */
export function accessUntil(startDate: Date, durationMonths: number): Date {
  return addDays(addMonths(startDate, durationMonths), -1);
}

/** Kunci tanggal "YYYY-MM-DD". */
export function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// ---------- jadwal ----------

function levelForMonth(month: number, level: Level): Level {
  return month === 1 ? "C" : level;
}

function emphasisFor(item: SyllabusItemInput, level: Level): string | null {
  if (level === "A") return item.emphasisA ?? null;
  if (level === "B") return item.emphasisB ?? null;
  return null;
}

/**
 * Isi sebuah bulan belajar: bulan silabus aslinya, atau ulangan (pendalaman/simulasi) bila silabus sudah habis.
 * Contoh silabus 6 bulan, paket 12 bulan: bulan 7–11 = ulang bulan 2–6, bulan 12 = simulasi (semua try out).
 */
export function monthSource(
  month: number,
  syllabusMonths: number,
  totalMonths: number,
): { month: number; phase: null } | { month: number; phase: "PENDALAMAN" } | { month: null; phase: "SIMULASI" } {
  if (month <= syllabusMonths) return { month, phase: null };
  if (month === totalMonths) return { month: null, phase: "SIMULASI" };
  const cycle = Math.max(1, syllabusMonths - 1); // bulan 1 (Kelas C) tidak diulang
  const src = syllabusMonths <= 1 ? 1 : 2 + ((month - syllabusMonths - 1) % cycle);
  return { month: src, phase: "PENDALAMAN" };
}

/**
 * Menyusun jadwal pertemuan seorang siswa.
 * - startDate: tanggal mulai siswa (angkatan = tanggal mulai kelas).
 * - durationMonths: lama paket. Paket N bulan berisi bulan belajar 1..N (paket 1 bulan = Kelas C saja).
 * - level: tingkat siswa sekarang. Bulan 1 selalu Kelas C.
 * - pace: 2 = paket padat (bulan belajar 2 minggu, 2 pertemuan per slot, isi = 2x bulan paket).
 * - joinedAt: tanggal siswa masuk kelas angkatan yang sudah berjalan (matrikulasi).
 */
export function buildSchedule(input: {
  startDate: Date;
  durationMonths: number;
  level: Level;
  items: SyllabusItemInput[];
  slots: SlotInput[];
  pace?: 1 | 2;
  joinedAt?: Date | null;
}): ScheduledSession[] {
  const { startDate, durationMonths, level, items, slots } = input;
  const pace = input.pace ?? 1;
  const daysPerMonth = DAYS_PER_STUDY_MONTH / pace;
  const lastDay = accessUntil(startDate, durationMonths);
  const syllabusMonths = items.reduce((n, i) => Math.max(n, i.month), 0);
  const totalMonths = durationMonths * pace;
  const out: ScheduledSession[] = [];

  for (let month = 1; month <= totalMonths && syllabusMonths > 0; month++) {
    const from = addDays(startDate, (month - 1) * daysPerMonth);
    if (from > lastDay) break;
    const lvl = levelForMonth(month, level);
    const usable = slots.filter((s) => !s.level || s.level === lvl);
    const src = monthSource(month, syllabusMonths, totalMonths);

    for (const subject of SUBJECTS) {
      const monthItems = items
        .filter((i) =>
          i.subject === subject && (src.month === null ? i.kind !== "MATERI" : i.month === src.month),
        )
        .sort((a, b) => a.month - b.month || a.position - b.position);
      if (monthItems.length === 0) continue;

      // Semua kesempatan slot bidang ini dalam bulan belajar, urut tanggal lalu jam.
      const subjectSlots = usable
        .filter((s) => s.subject === subject)
        .sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime));
      const occurrences: { date: Date; slot: SlotInput }[] = [];
      for (let day = 0; day < daysPerMonth; day++) {
        const date = addDays(from, day);
        if (date > lastDay) break;
        for (const slot of subjectSlots) if (slot.weekday === weekdayOf(date)) occurrences.push({ date, slot });
      }

      let next = 0;
      for (const item of monthItems) {
        for (let part = 1; part <= item.sessions; part++) {
          const occ = occurrences[Math.floor(next++ / pace)];
          out.push({
            key: src.phase ? `${item.id}:${part}:u${month}` : `${item.id}:${part}`,
            itemId: item.id,
            part,
            parts: item.sessions,
            month,
            subject,
            kind: item.kind,
            module: item.module,
            topic: item.topic,
            subtopic: item.subtopic ?? null,
            emphasis: emphasisFor(item, lvl),
            date: occ?.date ?? null,
            startTime: occ?.slot.startTime ?? null,
            endTime: occ?.slot.endTime ?? null,
            room: occ?.slot.room ?? null,
            phase: src.phase,
          });
        }
      }
    }
  }

  if (input.joinedAt) applyMatriculation(out, startDate, input.joinedAt);

  return out.sort((a, b) => {
    if (!a.date || !b.date) return a.date ? -1 : b.date ? 1 : 0;
    return a.date.getTime() - b.date.getTime() || (a.startTime ?? "").localeCompare(b.startTime ?? "");
  });
}

/** Batas keterlambatan masuk kelas angkatan (3 bulan belajar). */
export const MAX_LATE_DAYS = 3 * DAYS_PER_STUDY_MONTH;
/** Waktu kejar matrikulasi per bulan belajar yang tertinggal. */
export const MATRICULATION_DAYS_PER_MONTH = 14;

/** Jumlah bulan belajar yang tertinggal (dibulatkan ke atas, minimal 1) bila masuk setelah kelas mulai. */
export function lateMonths(startDate: Date, joinedAt: Date): number {
  const days = Math.round((joinedAt.getTime() - startDate.getTime()) / 86_400_000);
  return days <= 0 ? 0 : Math.ceil(days / DAYS_PER_STUDY_MONTH);
}

/**
 * Matrikulasi: pertemuan yang tanggalnya sebelum siswa bergabung dipindah ke masa kejar
 * (2 minggu per bulan tertinggal, dimulai hari bergabung), dibuka bertahap secara merata, tanpa jam tetap.
 */
function applyMatriculation(sessions: ScheduledSession[], startDate: Date, joinedAt: Date) {
  const months = lateMonths(startDate, joinedAt);
  if (!months) return;
  const missed = sessions
    .filter((s) => s.date && s.date < joinedAt)
    .sort((a, b) => a.date!.getTime() - b.date!.getTime() || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  const window = months * MATRICULATION_DAYS_PER_MONTH;
  missed.forEach((s, i) => {
    s.date = addDays(joinedAt, Math.floor((i * window) / missed.length));
    s.startTime = null;
    s.endTime = null;
    s.room = null;
    s.phase = "MATRIKULASI";
  });
}

export type AccessState = "terkunci" | "terbuka" | "berakhir";

/**
 * Aturan buka konten: materi/kuis/try out sebuah pertemuan terbuka mulai tanggal pertemuannya (WITA)
 * dan tetap terbuka sampai hari terakhir akses paket.
 */
export function accessState(session: Pick<ScheduledSession, "date">, today: Date, lastDay: Date): AccessState {
  if (today > lastDay) return "berakhir";
  if (!session.date || session.date > today) return "terkunci";
  return "terbuka";
}

/** Ringkasan jumlah pertemuan per bulan dan bidang, untuk pratinjau admin. */
export function summarize(sessions: ScheduledSession[]) {
  const rows = new Map<number, Record<Subject, { total: number; unscheduled: number }>>();
  for (const s of sessions) {
    if (!rows.has(s.month))
      rows.set(
        s.month,
        Object.fromEntries(SUBJECTS.map((k) => [k, { total: 0, unscheduled: 0 }])) as Record<
          Subject,
          { total: number; unscheduled: number }
        >,
      );
    const cell = rows.get(s.month)![s.subject];
    cell.total++;
    if (!s.date) cell.unscheduled++;
  }
  return [...rows.entries()].sort((a, b) => a[0] - b[0]);
}

export function monthLabel(month: number, phase?: SessionPhase | null): string {
  if (phase === "SIMULASI") return `Bulan ${month} · Simulasi seleksi`;
  if (phase === "PENDALAMAN") return `Bulan ${month} · Pendalaman`;
  return month === 1 ? "Bulan 1 · Kelas C" : `Bulan ${month} · Modul ${month - 1}`;
}

export const PHASE_LABEL: Record<SessionPhase, string> = {
  PENDALAMAN: "Pendalaman",
  SIMULASI: "Simulasi seleksi",
  MATRIKULASI: "Matrikulasi",
};

export function parseTime(v: string): string | null {
  const m = /^(\d{1,2})[.:](\d{2})$/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

/**
 * Pola mingguan bawaan 12 blok/minggu sesuai silabus Polri 2027
 * (Akademik 6x, Psikotes 3x, Jasmani 3x). Jam hanya contoh; admin bisa mengubahnya per kelas.
 */
export const DEFAULT_WEEKLY_SLOTS: SlotInput[] = [
  ...[1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    startTime: "08:00",
    endTime: "10:00",
    subject: "AKADEMIK" as const,
  })),
  ...[1, 3, 5].map((weekday) => ({ weekday, startTime: "10:15", endTime: "12:15", subject: "PSIKOTES" as const })),
  ...[2, 4, 6].map((weekday) => ({ weekday, startTime: "06:00", endTime: "08:00", subject: "JASMANI" as const })),
];
