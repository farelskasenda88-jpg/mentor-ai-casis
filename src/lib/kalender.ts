// Tampilan kalender jadwal siswa + file langganan kalender (ICS) untuk Google Calendar / iPhone.
// Tanpa akses database supaya mudah diuji. Semua tanggal = tanggal kalender WITA (Date UTC tengah malam).
//
// Penjelasan singkat untuk pemilik usaha:
// - ICS adalah format kalender standar. Google Calendar dan kalender iPhone bisa "berlangganan" ke sebuah
//   alamat ICS, lalu mengambil ulang jadwal secara berkala (Google kira-kira tiap 12–24 jam).
// - Isi file hanya jadwal belajar (bidang, topik, jam). Nama, nomor HP, dan nilai siswa TIDAK ikut.

import { SUBJECT_LABEL, addDays, dateKey, weekdayOf, type ScheduledSession } from "./jadwal";

const KIND_TITLE = { MATERI: "", TRYOUT: "Try out · ", PEMBAHASAN: "Pembahasan · " } as const;

/** WITA = UTC+8 sepanjang tahun (tanpa jam musim panas). */
const WITA_OFFSET_HOURS = 8;

// ---------- tampilan kalender ----------

/** Senin dari minggu yang memuat tanggal ini. */
export function mondayOf(d: Date): Date {
  return addDays(d, 1 - weekdayOf(d));
}

/** 7 tanggal Senin–Minggu dari minggu yang memuat tanggal ini. */
export function weekDates(d: Date): Date[] {
  const mon = mondayOf(d);
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}

/** Kotak-kotak kalender satu bulan: baris per minggu (Senin–Minggu), termasuk tanggal bulan sebelah. */
export function monthGrid(year: number, month0: number): Date[][] {
  const first = new Date(Date.UTC(year, month0, 1));
  const last = new Date(Date.UTC(year, month0 + 1, 0));
  const rows: Date[][] = [];
  for (let mon = mondayOf(first); mon <= last; mon = addDays(mon, 7)) rows.push(weekDates(mon));
  return rows;
}

/** Tanggal 1 bulan sebelum/sesudah. */
export function shiftMonth(d: Date, months: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
}

/** Kelompokkan pertemuan per tanggal ("YYYY-MM-DD"); pertemuan tanpa tanggal dilewati. */
export function sessionsByDate(sessions: ScheduledSession[]): Map<string, ScheduledSession[]> {
  const map = new Map<string, ScheduledSession[]>();
  for (const s of sessions) {
    if (!s.date) continue;
    const k = dateKey(s.date);
    const list = map.get(k);
    if (list) list.push(s);
    else map.set(k, [s]);
  }
  for (const list of map.values())
    list.sort((a, b) => (a.startTime ?? "99").localeCompare(b.startTime ?? "99"));
  return map;
}

/** "Desember 2026" */
export function formatMonthYear(d: Date): string {
  return new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", month: "long", year: "numeric" }).format(d);
}

// ---------- file ICS ----------

/** Escape teks sesuai aturan ICS (RFC 5545). */
export function icsText(v: string): string {
  return v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Baris ICS maksimal 75 byte; sisanya dilipat ke baris berikut yang diawali spasi. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // baris lanjutan sudah memakai 1 byte untuk spasi
    if (size + n > limit) {
      out.push(cur);
      cur = "";
      size = 0;
    }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const pad = (n: number) => String(n).padStart(2, "0");

function icsDate(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}

/** Tanggal kalender + jam WITA ("08:00") -> waktu UTC format ICS, mis. 20261214T000000Z. */
export function witaToIcsUtc(date: Date, time: string): string {
  const [h, m] = time.split(":").map(Number);
  const t = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), h - WITA_OFFSET_HOURS, m));
  return `${icsDate(t)}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00Z`;
}

export function eventTitle(s: ScheduledSession): string {
  const parts = s.parts > 1 ? ` (${s.part}/${s.parts})` : "";
  return `${SUBJECT_LABEL[s.subject]}: ${KIND_TITLE[s.kind]}${s.topic}${parts}`;
}

/**
 * Susun file kalender ICS dari jadwal siswa.
 * - Pertemuan berjam -> acara berjam (UTC), dengan pengingat 30 menit sebelumnya (dipakai kalender iPhone;
 *   Google memakai pengingat bawaan kalender langganan).
 * - Pertemuan tanpa jam (matrikulasi) -> acara sepanjang hari.
 * - Hanya pertemuan sampai hari terakhir akses paket.
 */
export function buildIcs(input: {
  sessions: ScheduledSession[];
  lastDay: Date;
  uidPrefix: string;
  appUrl: string;
  now?: Date;
  calName?: string;
  /** Halaman yang ditautkan di keterangan acara; kosong = halaman materi pertemuan itu. */
  linkPath?: string;
}): string {
  const stamp = (input.now ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PT Rumah Binlat Indonesia//Mentor AI//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${input.calName ?? "Jadwal Mentor AI"}`,
    "X-WR-TIMEZONE:Asia/Makassar",
    "X-WR-CALDESC:Jadwal belajar Rumah Binlat (diperbarui otomatis)",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  for (const s of input.sessions) {
    if (!s.date || s.date > input.lastDay) continue;
    lines.push("BEGIN:VEVENT", `UID:${input.uidPrefix}-${s.key.replace(/[^A-Za-z0-9:_-]/g, "")}@mentoraicasis.com`);
    lines.push(`DTSTAMP:${stamp}`);
    if (s.startTime) {
      lines.push(`DTSTART:${witaToIcsUtc(s.date, s.startTime)}`);
      lines.push(`DTEND:${witaToIcsUtc(s.date, s.endTime && s.endTime > s.startTime ? s.endTime : s.startTime)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${icsDate(s.date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(s.date, 1))}`);
    }
    lines.push(`SUMMARY:${icsText(eventTitle(s))}`);
    const desc = [
      s.subtopic,
      s.emphasis ? `Penekanan: ${s.emphasis}` : null,
      s.phase === "MATRIKULASI" ? "Matrikulasi: kejar materi yang terlewat (tanpa jam tetap)." : null,
      `Buka di Mentor AI: ${input.appUrl}${input.linkPath ?? `/siswa/materi/${encodeURIComponent(s.key)}`}`,
    ].filter(Boolean);
    lines.push(`DESCRIPTION:${icsText(desc.join("\n"))}`);
    if (s.room) lines.push(`LOCATION:${icsText(s.room)}`);
    if (s.startTime) {
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Jadwal Mentor AI", "TRIGGER:-PT30M", "END:VALARM");
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** Alamat langganan. https untuk Google, webcal:// untuk iPhone (langsung membuka "Berlangganan"). */
export function calendarUrls(appUrl: string, token: string) {
  const https = `${appUrl}/kalender/${token}.ics`;
  const webcal = https.replace(/^https?:\/\//, "webcal://");
  return {
    https,
    webcal,
    google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`,
  };
}

// ---------- kalender mengajar (guru) ----------

/**
 * Satu pertemuan yang diajar guru: gabungan pertemuan semua siswa di kelas yang sama,
 * di tanggal + jam + bidang + materi yang sama. Kelas mandiri bisa punya beberapa materi di jam yang sama
 * (siswa mulai di tanggal berbeda), jadi tiap materi tampil sendiri dengan jumlah siswanya.
 */
export type TeachingSession = ScheduledSession & {
  classId: string;
  className: string;
  students: number;
  levels: string[];
};

export function teachingSessions(
  perStudent: { classId: string; className: string; level: string; sessions: ScheduledSession[] }[],
): TeachingSession[] {
  const map = new Map<string, TeachingSession>();
  for (const st of perStudent) {
    for (const s of st.sessions) {
      // Matrikulasi = belajar mandiri tanpa jam, bukan jam mengajar guru.
      if (!s.date || s.phase === "MATRIKULASI") continue;
      const k = [st.classId, dateKey(s.date), s.startTime, s.subject, s.itemId, s.part].join("|");
      const cur = map.get(k);
      if (cur) {
        cur.students += 1;
        if (!cur.levels.includes(st.level)) cur.levels.push(st.level);
      } else {
        map.set(k, {
          ...s,
          key: `${st.classId}-${s.key}`,
          emphasis: null,
          classId: st.classId,
          className: st.className,
          students: 1,
          levels: [st.level],
        });
      }
    }
  }
  return [...map.values()].sort(
    (a, b) =>
      a.date!.getTime() - b.date!.getTime() ||
      (a.startTime ?? "99").localeCompare(b.startTime ?? "99") ||
      a.className.localeCompare(b.className),
  );
}

/** File ICS kalender mengajar: judul memuat nama kelas dan jumlah siswa, tanpa nama siswa. */
export function buildTeachingIcs(input: { sessions: TeachingSession[]; appUrl: string; now?: Date }): string {
  const far = new Date(Date.UTC(9999, 0, 1));
  return buildIcs({
    sessions: input.sessions.map((s) => ({
      ...s,
      topic: `${s.topic} · ${s.className}`,
      subtopic: [s.subtopic, `${s.students} siswa${s.levels.length ? ` (tingkat ${s.levels.sort().join("/")})` : ""}`]
        .filter(Boolean)
        .join("\n"),
    })),
    lastDay: far,
    uidPrefix: "guru",
    appUrl: input.appUrl,
    now: input.now,
    calName: "Jadwal Mengajar Mentor AI",
    linkPath: "/pelatih/jadwal",
  });
}
