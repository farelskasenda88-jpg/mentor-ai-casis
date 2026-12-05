// Membaca file CSV silabus (template impor) menjadi baris-baris SyllabusItem.
//
// Kolom wajib (baris pertama = judul kolom, urutan bebas):
//   bulan, bidang, jenis, modul, materi, pertemuan
// Kolom opsional:
//   sub_materi, capaian, penekanan_a, penekanan_b
//
// bulan     : 1 = Kelas C, 2..6 = Modul 1..5 (Kelas A/B), dst.
// bidang    : Akademik | Psikotes | Jasmani | Tambahan
// jenis     : Materi | Tryout | Pembahasan
// pertemuan : jumlah pertemuan untuk materi ini (1–30)
// Urutan baris = urutan pertemuan di jadwal.

import type { SessionKind, Subject } from "./jadwal";

/** Pemisah koma atau titik koma (Excel versi Indonesia sering memakai titik koma). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export type SyllabusRow = {
  month: number;
  subject: Subject;
  kind: SessionKind;
  position: number;
  module: string;
  topic: string;
  subtopic: string | null;
  sessions: number;
  outcome: string | null;
  emphasisA: string | null;
  emphasisB: string | null;
};

const SUBJECT_MAP: Record<string, Subject> = {
  akademik: "AKADEMIK",
  psikotes: "PSIKOTES",
  jasmani: "JASMANI",
  "jasmani & renang": "JASMANI",
  "jasmani dan renang": "JASMANI",
  tambahan: "TAMBAHAN",
};
const KIND_MAP: Record<string, SessionKind> = {
  materi: "MATERI",
  tryout: "TRYOUT",
  "try out": "TRYOUT",
  pembahasan: "PEMBAHASAN",
};

export const SYLLABUS_HEADERS = [
  "bulan",
  "bidang",
  "jenis",
  "modul",
  "materi",
  "sub_materi",
  "pertemuan",
  "capaian",
  "penekanan_a",
  "penekanan_b",
] as const;
const REQUIRED = ["bulan", "bidang", "jenis", "modul", "materi", "pertemuan"] as const;

export type ParseResult = { ok: true; rows: SyllabusRow[] } | { ok: false; errors: string[] };

export function parseSyllabusCsv(text: string): ParseResult {
  const table = parseCsv(text);
  if (table.length < 2) return { ok: false, errors: ["File kosong atau hanya berisi judul kolom."] };
  const header = table[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const missing = REQUIRED.filter((h) => !header.includes(h));
  if (missing.length) return { ok: false, errors: [`Kolom wajib tidak ada: ${missing.join(", ")}.`] };
  const col = (r: string[], name: string) => {
    const i = header.indexOf(name);
    return i < 0 ? "" : (r[i] ?? "").trim();
  };
  const opt = (r: string[], name: string) => col(r, name) || null;

  const errors: string[] = [];
  const rows: SyllabusRow[] = [];
  table.slice(1).forEach((r, idx) => {
    const line = idx + 2;
    const month = Number(col(r, "bulan"));
    const subject = SUBJECT_MAP[col(r, "bidang").toLowerCase()];
    const kind = KIND_MAP[col(r, "jenis").toLowerCase()];
    const sessions = Number(col(r, "pertemuan"));
    const topic = col(r, "materi");
    const moduleName = col(r, "modul");
    const problems: string[] = [];
    if (!Number.isInteger(month) || month < 1 || month > 12) problems.push("bulan harus 1–12");
    if (!subject) problems.push("bidang harus Akademik/Psikotes/Jasmani/Tambahan");
    if (!kind) problems.push("jenis harus Materi/Tryout/Pembahasan");
    if (!Number.isInteger(sessions) || sessions < 0 || sessions > 30) problems.push("pertemuan harus 0–30");
    if (!topic) problems.push("materi kosong");
    if (!moduleName) problems.push("modul kosong");
    if (problems.length) {
      if (errors.length < 10) errors.push(`Baris ${line}: ${problems.join(", ")}.`);
      return;
    }
    if (sessions === 0) return; // materi tidak dipakai di program ini
    rows.push({
      month,
      subject,
      kind,
      position: rows.length + 1,
      module: moduleName,
      topic,
      subtopic: opt(r, "sub_materi"),
      sessions,
      outcome: opt(r, "capaian"),
      emphasisA: opt(r, "penekanan_a"),
      emphasisB: opt(r, "penekanan_b"),
    });
  });
  if (errors.length) return { ok: false, errors };
  if (rows.length === 0) return { ok: false, errors: ["Tidak ada baris silabus yang terbaca."] };
  return { ok: true, rows };
}

function esc(v: string | number | null): string {
  const s = v == null ? "" : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const SUBJECT_OUT: Record<Subject, string> = {
  AKADEMIK: "Akademik",
  PSIKOTES: "Psikotes",
  JASMANI: "Jasmani",
  TAMBAHAN: "Tambahan",
};
const KIND_OUT: Record<SessionKind, string> = { MATERI: "Materi", TRYOUT: "Tryout", PEMBAHASAN: "Pembahasan" };

/** Kebalikan dari parseSyllabusCsv, untuk tombol "Unduh silabus (CSV)". */
export function toSyllabusCsv(rows: Omit<SyllabusRow, "position">[]): string {
  const lines = [SYLLABUS_HEADERS.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.month,
        SUBJECT_OUT[r.subject],
        KIND_OUT[r.kind],
        r.module,
        r.topic,
        r.subtopic,
        r.sessions,
        r.outcome,
        r.emphasisA,
        r.emphasisB,
      ]
        .map(esc)
        .join(","),
    );
  }
  return lines.join("\n") + "\n";
}
