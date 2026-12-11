// Soal kecermatan buatan guru dalam file Excel (.xlsx): template unduhan, baca unggahan, dan ekspor soal tes.
//
// Lembar "Soal" (satu baris = satu soal):
//   Kolom | Kunci A | Kunci B | Kunci C | Kunci D | Kunci E | Soal | Jawaban (boleh kosong)
// - Kunci cukup diisi di baris pertama tiap kolom (baris berikutnya boleh kosong).
// - Kunci 1 karakter (angka/huruf) atau nama simbol (mis. s:bintang) = jenis "hilang": soal berisi 4 dari 5
//   kunci, jawaban = huruf kunci yang tidak ada.
// - Kunci berisi beberapa huruf (mis. AOEND) = jenis "kelompok": soal berisi huruf kelompok itu dengan urutan
//   diacak, jawaban = huruf kelompoknya.
// - Jawaban kosong = dihitung otomatis dari kunci. Diisi (A–E) = dipakai apa adanya (untuk variasi soal lain).
// - Soal dipisah spasi bila berisi simbol (s:bulat s:kotak …); selain itu tiap karakter = satu bagian.

import { KC_LIMITS, LABELS, SYMBOLS, type KcColumn, type KcItem } from "./kecermatan";
import type { SheetSpec } from "./xlsx-tulis";

export const KC_HEADER = ["Kolom", "Kunci A", "Kunci B", "Kunci C", "Kunci D", "Kunci E", "Soal", "Jawaban (boleh kosong)"];

/** Satu kunci tunggal: 1 karakter atau kode simbol "s:nama". */
const isSingle = (k: string) => [...k].length === 1 || k.startsWith("s:");
const sorted = (s: string) => [...s].sort().join("");

/** Pecah teks soal menjadi bagian yang ditampilkan. */
export function splitSoal(soal: string): string[] {
  const t = soal.trim();
  if (/[\s,;]/.test(t)) return t.split(/[\s,;]+/).filter(Boolean);
  return [...t];
}

/** Jawaban otomatis dari kunci, atau pesan kesalahan. */
export function kcAnswer(key: string[], shown: string[]): { answer: string } | { error: string } {
  if (key.every(isSingle)) {
    if (new Set(shown).size !== shown.length) return { error: "ada karakter yang sama dua kali" };
    const asing = shown.find((s) => !key.includes(s));
    if (asing) return { error: `"${asing}" tidak ada di kunci` };
    const hilang = key.map((k, i) => (shown.includes(k) ? -1 : i)).filter((i) => i >= 0);
    if (hilang.length !== 1) return { error: `harus tepat 1 kunci yang hilang (sekarang ${hilang.length})` };
    return { answer: LABELS[hilang[0]] };
  }
  const s = sorted(shown.join(""));
  const hits = key.map((k, i) => (sorted(k) === s ? i : -1)).filter((i) => i >= 0);
  if (hits.length !== 1) return { error: hits.length ? "cocok dengan lebih dari satu kelompok" : "tidak cocok dengan kelompok mana pun" };
  return { answer: LABELS[hits[0]] };
}

export function kindOf(key: string[]): string {
  if (!key.every(isSingle)) return "KELOMPOK";
  if (key.every((k) => /^\d$/.test(k))) return "ANGKA";
  if (key.every((k) => k.startsWith("s:"))) return "SIMBOL";
  if (key.every((k) => /^\p{L}$/u.test(k))) return "HURUF";
  return "CAMPUR";
}

export type KcSheetResult = { columns: KcColumn[]; errors: string[]; skipped: string[] };

/** Baca tabel dari lembar pertama file Excel. `errors` = file tidak bisa dipakai; `skipped` = baris dilewati. */
export function parseKcRows(rows: string[][]): KcSheetResult {
  const errors: string[] = [];
  const skipped: string[] = [];
  const cols = new Map<number, { key: string[] | null; items: KcItem[] }>();
  let last = 0;
  rows.forEach((raw, idx) => {
    const r = raw.map((c) => (c ?? "").trim());
    const baris = idx + 1;
    if (/^kolom$/i.test(r[0])) return; // baris judul
    if (r.every((c) => !c)) return;
    const n = r[0] ? Number(r[0].replace(/^kolom\s*/i, "")) : last;
    if (!Number.isInteger(n) || n < 1 || n > 99) {
      skipped.push(`Baris ${baris}: nomor kolom "${r[0]}" tidak sah`);
      return;
    }
    last = n;
    const col = cols.get(n) ?? { key: null, items: [] };
    cols.set(n, col);
    const keyCells = r.slice(1, 6);
    if (keyCells.some(Boolean)) {
      const key = keyCells.map((k) => (k.startsWith("s:") ? k : k.toUpperCase().replace(/\s+/g, "")));
      if (key.some((k) => !k)) {
        errors.push(`Kolom ${n}: kunci A–E harus terisi semua (baris ${baris})`);
        return;
      }
      if (new Set(key.map((k) => (isSingle(k) ? k : sorted(k)))).size !== 5) {
        errors.push(`Kolom ${n}: ada kunci yang sama (baris ${baris})`);
        return;
      }
      const bad = key.find((k) => k.startsWith("s:") && !SYMBOLS.includes(k));
      if (bad) {
        errors.push(`Kolom ${n}: simbol "${bad}" tidak dikenal. Pilihan: ${SYMBOLS.join(", ")}`);
        return;
      }
      if (col.key && col.key.join() !== key.join()) {
        errors.push(`Kolom ${n}: kunci ditulis dua kali dengan isi berbeda (baris ${baris})`);
        return;
      }
      col.key = key;
    }
    const soal = r[6] ?? "";
    if (!soal) return;
    if (!col.key) {
      errors.push(`Kolom ${n}: isi kunci A–E di baris pertama kolom ini (baris ${baris})`);
      return;
    }
    const shown = splitSoal(col.key.every((k) => !k.startsWith("s:")) ? soal.toUpperCase() : soal);
    if (shown.length < 2 || shown.length > 8) {
      skipped.push(`Kolom ${n} baris ${baris} (${soal}): soal harus 2–8 karakter`);
      return;
    }
    const given = (r[7] ?? "").toUpperCase();
    let answer: string;
    if (given) {
      if (!(LABELS as readonly string[]).includes(given)) {
        skipped.push(`Kolom ${n} baris ${baris} (${soal}): jawaban "${r[7]}" harus A–E`);
        return;
      }
      answer = given;
    } else {
      const a = kcAnswer(col.key, shown);
      if ("error" in a) {
        skipped.push(`Kolom ${n} baris ${baris} (${soal}): ${a.error}`);
        return;
      }
      answer = a.answer;
    }
    if (col.items.length >= KC_LIMITS.butir[1]) {
      skipped.push(`Kolom ${n} baris ${baris}: lebih dari ${KC_LIMITS.butir[1]} soal`);
      return;
    }
    col.items.push({ shown, answer });
  });
  const columns: KcColumn[] = [];
  for (const n of [...cols.keys()].sort((a, b) => a - b)) {
    const c = cols.get(n)!;
    if (!c.key) continue;
    if (!c.items.length) {
      errors.push(`Kolom ${n} belum punya soal`);
      continue;
    }
    columns.push({ kind: kindOf(c.key), key: c.key, items: c.items });
  }
  if (!columns.length && !errors.length) errors.push("Tidak ada soal yang terbaca. Pakai template soal kecermatan.");
  if (columns.length > KC_LIMITS.kolom[1]) errors.push(`Maksimal ${KC_LIMITS.kolom[1]} kolom.`);
  return { columns, errors, skipped };
}

const joinShown = (shown: string[]) => (shown.some((s) => s.length > 1) ? shown.join(" ") : shown.join(""));

/** Baris Excel dari soal (untuk ekspor; bisa diunggah ulang). */
export function kcRows(columns: KcColumn[]): string[][] {
  const out = [KC_HEADER];
  columns.forEach((c, k) =>
    c.items.forEach((it, i) => out.push([String(k + 1), ...(i === 0 ? c.key : ["", "", "", "", ""]), joinShown(it.shown), it.answer])),
  );
  return out;
}

const CONTOH: KcColumn[] = [
  {
    kind: "ANGKA",
    key: ["6", "1", "2", "7", "3"],
    items: [
      { shown: ["7", "1", "2", "6"], answer: "E" },
      { shown: ["3", "6", "7", "2"], answer: "B" },
      { shown: ["1", "3", "2", "7"], answer: "A" },
    ],
  },
  {
    kind: "KELOMPOK",
    key: ["AOEND", "LVHTD", "NEVDY", "WRHTP", "DNWTR"],
    items: [
      { shown: [..."NDTWR"], answer: "E" },
      { shown: [..."VNDEY"], answer: "C" },
    ],
  },
  {
    kind: "SIMBOL",
    key: ["s:bulat", "s:kotak", "s:bintang", "s:hati", "s:segitiga"],
    items: [{ shown: ["s:kotak", "s:hati", "s:segitiga", "s:bulat"], answer: "C" }],
  },
];

const PETUNJUK: string[][] = [
  ["Bagian", "Cara mengisi"],
  ["Kolom", "Nomor kolom tes (1, 2, 3, …). Satu baris = satu soal. Maksimal 20 kolom, 100 soal per kolom."],
  ["Kunci A–E", "Isi di baris PERTAMA tiap kolom saja. 1 angka/huruf per sel, atau nama simbol (s:bulat), atau kelompok huruf (AOEND)."],
  ["Soal", "Jenis hilang: tulis 4 karakter kunci (mis. 7126) → jawaban = kunci yang tidak ada. Jenis kelompok: tulis huruf kelompok yang diacak (mis. NDTWR)."],
  ["Soal simbol", "Tulis nama simbol dipisah spasi: s:kotak s:hati s:segitiga s:bulat"],
  ["Jawaban", "Boleh kosong: dihitung otomatis dari kunci. Isi A–E hanya untuk soal dengan aturan lain."],
  ["Simbol tersedia", SYMBOLS.join(", ")],
  ["Contoh", "Lembar Soal berisi 3 kolom contoh (angka, kelompok huruf, simbol). Hapus contoh dan isi soal Anda."],
  ["Unggah", "Panel Kuis & Try Out → Buat → Bentuk soal: Tes kecermatan → Sumber soal: Unggah Excel."],
];

export function kcTemplateSheets(columns: KcColumn[] = CONTOH): SheetSpec[] {
  return [
    { name: "Soal", rows: kcRows(columns), freezeHeader: true, widths: [8, 10, 10, 10, 10, 10, 34, 12] },
    { name: "Petunjuk", rows: PETUNJUK, widths: [18, 120] },
  ];
}
