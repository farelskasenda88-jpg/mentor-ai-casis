// Membaca template bank soal (Excel/CSV) menjadi daftar soal.
//
// Kompatibel dengan template lama Mentor AI di Google Drive (folder "BANK SOAL MENTOR AI"):
//   JenisGuruID, Tipe (1=PG, 2=Essay, 3=PG Kompleks, 4=Poin tiap pilihan), Pertanyaan, NamaFileGambar,
//   Opsi A, Gambar A, ... Opsi E, Gambar E, Jawaban, Pembahasan, [LinkVideo], Bobot, [Poin A..E]
// dan format lama "Soal, Pilihan A..E, Jawaban (A,B,C,D,E), Pembahasan".
// Urutan kolom bebas; judul kolom dikenali tanpa memedulikan huruf besar/kecil.
// Baris yang diawali "===" (mis. "=== ID REFERENCE GUIDE ===") menandai akhir data.

import { createHash } from "node:crypto";

export const LABELS = ["A", "B", "C", "D", "E"] as const;
export type OptionLabel = (typeof LABELS)[number];
export type QuestionType = "PG" | "PG_KOMPLEKS" | "POIN" | "ESSAY";

export type QuestionOption = { label: OptionLabel; text: string; image?: string | null; imageId?: string | null; points?: number | null };

export type QuestionDraft = {
  row: number; // nomor baris di file (untuk pesan kesalahan)
  legacyCategoryId: number | null;
  type: QuestionType;
  text: string;
  image: string | null; // nama file gambar soal
  options: QuestionOption[];
  answer: string | null; // "C" | "A,C" | teks essay | null (POIN)
  explanation: string | null;
  videoUrl: string | null;
  weight: number;
};

/** Nama kategori dari JenisGuruID template lama. */
export const LEGACY_CATEGORY: Record<number, string> = {
  1: "Psikotes",
  2: "Bahasa Indonesia",
  3: "Pengetahuan Umum",
  4: "Wawasan Kebangsaan",
  5: "Bahasa Inggris",
  6: "Penalaran Numerik",
  7: "Tes Intelegensi Umum (TIU)",
  8: "Tes Karakteristik Pribadi (TKP)",
  9: "Tes Wawasan Kebangsaan (TWK)",
  11: "Psikotes Kedinasan",
};

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

type ColumnMap = {
  category?: number;
  type?: number;
  text: number;
  image?: number;
  options: Partial<Record<OptionLabel, number>>;
  optionImages: Partial<Record<OptionLabel, number>>;
  points: Partial<Record<OptionLabel, number>>;
  answer?: number;
  explanation?: number;
  video?: number;
  weight?: number;
};

function mapColumns(header: string[]): ColumnMap | null {
  const h = header.map(norm);
  const find = (...names: string[]) => {
    const i = h.findIndex((x) => names.some((n) => x === n || x.startsWith(n + " ") || x.startsWith(n + "(")));
    return i < 0 ? undefined : i;
  };
  const text = find("pertanyaan", "soal");
  if (text === undefined) return null;
  const map: ColumnMap = {
    category: find("jenisguruid"),
    type: find("tipe"),
    text,
    image: find("namafilegambar", "gambar soal"),
    options: {},
    optionImages: {},
    points: {},
    answer: find("jawaban", "kunci"),
    explanation: find("pembahasan"),
    video: find("linkvideo", "link video", "video"),
    weight: find("bobot"),
  };
  for (const l of LABELS) {
    const lower = l.toLowerCase();
    const o = h.findIndex((x) => x === `opsi ${lower}` || x === `pilihan ${lower}`);
    if (o >= 0) map.options[l] = o;
    const g = h.findIndex((x) => x === `gambar ${lower}`);
    if (g >= 0) map.optionImages[l] = g;
    const p = h.findIndex((x) => x === `poin ${lower}`);
    if (p >= 0) map.points[l] = p;
  }
  if (!Object.keys(map.options).length) return null;
  return map;
}

/** "A dan C", "a, c", "A&C", "AC" -> ["A","C"]; huruf di luar A–E diabaikan. */
export function parseAnswerLabels(raw: string): OptionLabel[] {
  const cleaned = raw.toUpperCase().replace(/\bDAN\b/g, ",");
  const letters = cleaned.match(/\b[A-E]\b/g) ?? (/^[A-E]{1,5}$/.test(cleaned.trim()) ? cleaned.trim().split("") : []);
  return [...new Set(letters as OptionLabel[])].sort();
}

/** Isi kolom Jawaban yang memang kunci: "C", "a, c", "A dan C", "AC". */
function isPlainKey(raw: string): boolean {
  const t = raw.trim().toUpperCase();
  return /^[A-E]{1,5}$/.test(t) || /^[A-E](\s*(,|&|\/|DAN)\s*[A-E])*\.?$/.test(t);
}

/**
 * Isi kolom Tipe: angka (1–4) atau kata, mis. "PG", "Essay", "PG Kompleks", "Poin".
 * 1 = PG satu jawaban benar, 2 = essay, 3 = PG kompleks, 4 = poin tiap pilihan. Kosong = 1.
 */
export function typeFromCell(raw: string): number {
  const n = num(raw);
  if (n != null) return n;
  const t = norm(raw);
  if (!t) return 1;
  if (/essay|esai|uraian/.test(t)) return 2;
  if (/kompleks|centang semua|semua benar/.test(t)) return 3;
  if (/poin|skor|bobot pilihan/.test(t)) return 4;
  return 1;
}

function num(v: string | undefined): number | null {
  if (v === undefined) return null;
  const t = v.trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Nama file gambar dibandingkan tanpa ekstensi dan huruf besar/kecil: "Soal1.JPG" = "soal1" = "soal1.png". */
export function imageKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/^.*[\\/]/, "")
    .replace(/\.(jpe?g|png|gif|webp)$/i, "");
}

export type ParseResult = { ok: true; drafts: QuestionDraft[]; warnings: string[] } | { ok: false; errors: string[] };

export function parseQuestionRows(rows: string[][]): ParseResult {
  if (!rows.length) return { ok: false, errors: ["File kosong."] };
  const map = mapColumns(rows[0]);
  if (!map)
    return {
      ok: false,
      errors: ['Judul kolom tidak dikenali. Minimal harus ada kolom "Pertanyaan" (atau "Soal") dan "Opsi A".'],
    };

  const drafts: QuestionDraft[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  const cell = (r: string[], i: number | undefined) => (i === undefined ? "" : (r[i] ?? "").trim());
  const shiftedRows: number[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const line = i + 1;
    if ((r[0] ?? "").trim().startsWith("===")) break; // panduan ID di bawah data
    const text = cell(r, map.text);
    if (!text) continue;

    const options: QuestionOption[] = [];
    let shiftedKey = "";
    for (const l of LABELS) {
      const t = cell(r, map.options[l]);
      // Satu huruf A–E di kolom gambar = kolom bergeser (kunci salah tempat), bukan nama gambar.
      const rawImg = cell(r, map.optionImages[l]);
      if (/^[A-E]$/i.test(rawImg)) shiftedKey = rawImg.toUpperCase();
      const img = rawImg && !/^[A-E]$/i.test(rawImg) ? rawImg : null;
      const pts = num(cell(r, map.points[l]));
      if (t || img) options.push({ label: l, text: t, image: img, points: pts });
    }
    const typeCode = typeFromCell(cell(r, map.type));
    const hasPoints = options.some((o) => o.points != null);
    let type: QuestionType =
      typeCode === 2 ? "ESSAY" : typeCode === 3 ? "PG_KOMPLEKS" : typeCode === 4 || hasPoints ? "POIN" : "PG";
    const rawAnswer = cell(r, map.answer);
    let answer: string | null = null;
    let explanation = cell(r, map.explanation) || null;

    if (type === "ESSAY") {
      answer = rawAnswer || null;
    } else {
      if (options.length < 2) {
        errors.push(`Baris ${line}: soal pilihan ganda butuh minimal 2 opsi.`);
        continue;
      }
      if (type === "POIN") {
        if (!hasPoints) {
          errors.push(`Baris ${line}: tipe 4 (poin) butuh angka di kolom "Poin A".."Poin E" untuk setiap pilihan yang terisi.`);
          continue;
        }
        const blank = options.filter((o) => o.points == null);
        if (blank.length) {
          blank.forEach((o) => (o.points = 0));
          warnings.push(`Baris ${line}: poin pilihan ${blank.map((o) => o.label).join(", ")} kosong, dianggap 0.`);
        }
      } else {
        // Baris bergeser satu kolom (kolom "Gambar E" tidak ada di baris itu): kunci ada di kolom gambar,
        // dan kolom Jawaban berisi kalimat pembahasan (yang bisa saja memuat huruf "B" atau "A, B").
        const shifted = !!shiftedKey && !!rawAnswer && !isPlainKey(rawAnswer);
        let labels = shifted ? [] : parseAnswerLabels(rawAnswer);
        // Kunci ditulis sebagai teks opsi (mis. "Tidak Setuju"): cocokkan dengan isi opsi.
        if (!labels.length && rawAnswer && !shifted) {
          const hit = options.find((o) => norm(o.text) === norm(rawAnswer));
          if (hit) labels = [hit.label];
        }
        if (!labels.length && shiftedKey) {
          labels = [shiftedKey as OptionLabel];
          if (rawAnswer) explanation = rawAnswer;
          shiftedRows.push(line);
        }
        const available = new Set(options.map((o) => o.label));
        if (!labels.length) {
          errors.push(`Baris ${line}: kolom Jawaban kosong atau tidak dikenali ("${rawAnswer}"). Isi huruf A–E.`);
          continue;
        }
        if (labels.some((l) => !available.has(l))) {
          errors.push(`Baris ${line}: jawaban ${labels.join(",")} merujuk opsi yang kosong.`);
          continue;
        }
        if (type === "PG" && labels.length > 1) type = "PG_KOMPLEKS";
        answer = labels.join(",");
      }
    }
    const placeholder = options.filter((o) => /^ubah$/i.test(o.text));
    if (placeholder.length) warnings.push(`Baris ${line}: ada opsi bertulisan "UBAH" (belum diisi); soal baru ini disimpan nonaktif.`);

    const weight = num(cell(r, map.weight));
    drafts.push({
      row: line,
      legacyCategoryId: num(cell(r, map.category)),
      type,
      text,
      image: cell(r, map.image) || null,
      options: type === "ESSAY" ? [] : options,
      answer,
      explanation,
      videoUrl: /^https?:\/\//i.test(cell(r, map.video)) ? cell(r, map.video) : null,
      weight: weight && weight > 0 ? Math.min(Math.round(weight), 100) : 1,
    });
  }
  if (shiftedRows.length)
    warnings.push(
      `${shiftedRows.length} baris kolomnya bergeser (mis. baris ${shiftedRows.slice(0, 3).join(", ")}): kunci diambil dari kolom gambar, isi kolom Jawaban dipakai sebagai pembahasan. Periksa beberapa soalnya.`,
    );
  if (errors.length) return { ok: false, errors: errors.slice(0, 30) };
  if (!drafts.length) return { ok: false, errors: ["Tidak ada soal yang terbaca di file."] };
  return { ok: true, drafts, warnings };
}

/** Sidik jari soal: teks soal + opsi (huruf kecil, spasi dirapikan). Soal yang sama tidak diimpor dua kali. */
export function fingerprint(d: Pick<QuestionDraft, "text" | "options">, category: string): string {
  const body = [category, d.text, ...d.options.map((o) => `${o.label}:${o.text}`)].map(norm).join("|");
  return createHash("sha256").update(body).digest("hex").slice(0, 40);
}

/** Semua nama file gambar yang dirujuk soal-soal. */
export function referencedImages(drafts: QuestionDraft[]): string[] {
  const names = new Set<string>();
  for (const d of drafts) {
    if (d.image) names.add(d.image);
    for (const o of d.options) if (o.image) names.add(o.image);
  }
  return [...names];
}
