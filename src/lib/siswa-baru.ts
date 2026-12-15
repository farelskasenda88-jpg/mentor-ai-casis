// Menambah siswa oleh admin (satu per satu atau impor Excel/CSV): baca baris, cek isian, buat sandi awal.
// Tanpa database supaya mudah diuji.

import { randomInt } from "node:crypto";
import { isMinor, parseDateOnly } from "./date";
import { normalizePhone } from "./phone";

export const STUDENT_IMPORT_MAX = 300;

export const STUDENT_TEMPLATE_HEADER = [
  "Nama lengkap",
  "Nomor HP",
  "Email (boleh kosong)",
  "Tanggal lahir (TTTT-BB-HH)",
  "Nama orang tua/wali (wajib jika < 18 th)",
  "HP orang tua/wali (wajib jika < 18 th)",
  "Hubungan (ayah/ibu/wali)",
];

export type StudentDraft = {
  row: number;
  name: string;
  phone: string;
  email: string | null;
  birthDate: Date;
  minor: boolean;
  guardian: { name: string; phone: string; relationship: string | null } | null;
};

// Huruf & angka yang tidak mudah tertukar (tanpa 0/O, 1/l/I).
const LETTERS = "abcdefghjkmnpqrstuvwxyz";
const DIGITS = "23456789";

/** Sandi awal acak yang mudah dibacakan/diketik, mis. "kmrt-4827-pqa". Siswa wajib menggantinya saat pertama masuk. */
export function generateInitialPassword(): string {
  const pick = (set: string, n: number) => Array.from({ length: n }, () => set[randomInt(set.length)]).join("");
  return `${pick(LETTERS, 4)}-${pick(DIGITS, 4)}-${pick(LETTERS, 3)}`;
}

/**
 * Tanggal lahir dari Excel/CSV: "2009-05-14", "14/05/2009", "14-05-2009", "14.05.2009",
 * atau angka tanggal Excel (mis. 39947). Hasil: tanggal kalender (UTC tengah malam) atau null.
 */
export function parseBirthDate(raw: string): Date | null {
  const v = raw.trim();
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return parseDateOnly(v.slice(0, 10));
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);
  if (dmy) return parseDateOnly(`${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`);
  if (/^\d{4,5}(\.0+)?$/.test(v)) {
    // Nomor seri tanggal Excel: hari sejak 30 Des 1899.
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(Number(v)) * 86_400_000);
    return d.getUTCFullYear() > 1930 && d.getUTCFullYear() < 2100 ? d : null;
  }
  return null;
}

function validDate(d: Date, now: Date) {
  return d.getTime() < now.getTime() && d.getUTCFullYear() >= 1940;
}

export type ParseResult = { drafts: StudentDraft[]; errors: string[] };

/**
 * Membaca tabel (baris pertama = judul kolom). Baris kosong dilewati.
 * Semua kesalahan dikumpulkan supaya admin bisa memperbaiki sekaligus.
 */
export function parseStudentRows(table: string[][], now: Date = new Date()): ParseResult {
  const errors: string[] = [];
  const drafts: StudentDraft[] = [];
  const seenPhone = new Map<string, number>();
  const seenEmail = new Map<string, number>();

  const body = table.slice(1);
  body.forEach((cells, i) => {
    const row = i + 2; // nomor baris di Excel (baris 1 = judul)
    const c = (k: number) => (cells[k] ?? "").trim();
    if (cells.every((x) => !(x ?? "").trim())) return;

    const name = c(0).replace(/\s+/g, " ");
    const phone = normalizePhone(c(1));
    const emailRaw = c(2).toLowerCase();
    const birthDate = parseBirthDate(c(3));
    let ok = true;
    const err = (m: string) => {
      errors.push(`Baris ${row}: ${m}`);
      ok = false;
    };

    if (name.length < 3 || name.length > 100) err("nama minimal 3 huruf.");
    if (!phone) err(`nomor HP "${c(1)}" tidak valid.`);
    else if (seenPhone.has(phone)) err(`nomor HP sama dengan baris ${seenPhone.get(phone)}.`);
    if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) err(`email "${c(2)}" tidak valid.`);
    else if (emailRaw && seenEmail.has(emailRaw)) err(`email sama dengan baris ${seenEmail.get(emailRaw)}.`);
    if (!birthDate || !validDate(birthDate, now))
      err(`tanggal lahir "${c(3)}" tidak dikenali. Contoh: 2009-05-14 atau 14/05/2009.`);

    let guardian: StudentDraft["guardian"] = null;
    const minor = birthDate ? isMinor(birthDate, now) : false;
    if (minor) {
      const gName = c(4).replace(/\s+/g, " ");
      const gPhone = normalizePhone(c(5));
      if (gName.length < 3 || !gPhone) err("di bawah 18 tahun: isi nama dan HP orang tua/wali.");
      else if (gPhone === phone) err("HP orang tua harus berbeda dari HP siswa.");
      else guardian = { name: gName, phone: gPhone, relationship: c(6).slice(0, 30) || null };
    }

    if (phone) seenPhone.set(phone, row);
    if (emailRaw) seenEmail.set(emailRaw, row);
    if (ok && phone && birthDate)
      drafts.push({ row, name, phone, email: emailRaw || null, birthDate, minor, guardian });
  });

  if (!drafts.length && !errors.length) errors.push("File tidak berisi data siswa (baris 2 dan seterusnya kosong).");
  if (drafts.length + errors.length > STUDENT_IMPORT_MAX)
    errors.push(`Maksimal ${STUDENT_IMPORT_MAX} siswa per file. Pecah menjadi beberapa file.`);
  return { drafts, errors };
}

/** Slug alamat program dari nama, mis. "SMA Taruna Nusantara" -> "sma-taruna-nusantara". */
export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/g, "") || "program"
  );
}
