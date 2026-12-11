// Tes kecermatan (sikap kerja psikotes Polri): kecepatan, ketelitian, keajegan, dan ketahanan kerja.
//
// Format baku (sama dengan latihan kecermatan di bahan Rumah Binlat): tiap KOLOM punya kunci 5 karakter berlabel
// A–E (angka, huruf, atau simbol). Setiap soal menampilkan 4 dari 5 karakter itu dengan urutan acak; siswa memilih
// huruf (A–E) dari karakter yang HILANG. Waktu dihitung per kolom (bawaan 60 detik, 50 soal per kolom, 10 kolom).
//
// Supaya server ringan saat ratusan siswa ujian bersamaan, soal TIDAK disimpan di database: soal dibuat di
// peramban dari angka acak (seed) milik tiap pengerjaan, dan server membuat ulang soal yang sama dari seed itu
// untuk menilai. Jawaban disimpan ringkas sebagai teks per kolom, mis. { k0: "ACEBD…", k1: "…" }.
//
// File ini dipakai di server DAN di peramban, jadi tidak boleh mengimpor apa pun dari server.

export const KC_JENIS = ["ANGKA", "HURUF", "SIMBOL", "CAMPUR"] as const;
export type KcJenis = (typeof KC_JENIS)[number];
export const KC_JENIS_LABEL: Record<KcJenis, string> = {
  ANGKA: "Angka hilang",
  HURUF: "Huruf hilang",
  SIMBOL: "Simbol hilang",
  CAMPUR: "Campuran (angka, huruf, simbol bergantian)",
};

export type KcConfig = {
  /** TETAP = soal tetap dari lembar latihan (lihat `paket`), selain itu dibuat acak dari seed. */
  jenis: KcJenis | "TETAP";
  /** jumlah kolom */
  kolom: number;
  /** detik per kolom */
  detik: number;
  /** soal per kolom (untuk soal tetap: jumlah soal terbanyak di satu kolom) */
  butir: number;
  /** Soal tetap per kolom, mis. diimpor dari lembar latihan di Drive. */
  paket?: KcColumn[];
  /** Nama sumber soal tetap, untuk ditampilkan. */
  sumber?: string;
};

export const KC_DEFAULT: KcConfig = { jenis: "CAMPUR", kolom: 10, detik: 60, butir: 50 };
export const KC_LIMITS = { kolom: [1, 20], detik: [15, 300], butir: [10, 100] } as const;

export const LABELS = ["A", "B", "C", "D", "E"] as const;

/** Nama aspek psikogram (harus sama dengan PSIKO_WEIGHTS di psikogram.ts). */
export const KC_ASPECTS = { cepat: "Kecepatan Kerja", teliti: "Ketelitian Kerja", tahan: "Ketahanan Kerja" } as const;

function asPaket(v: unknown): KcColumn[] | null {
  if (!Array.isArray(v) || !v.length || v.length > 20) return null;
  const out: KcColumn[] = [];
  for (const c of v) {
    if (!c || typeof c !== "object") return null;
    const { kind, key, items } = c as Record<string, unknown>;
    if (!Array.isArray(key) || key.length !== 5 || !key.every((k) => typeof k === "string")) return null;
    if (!Array.isArray(items) || !items.length || items.length > 100) return null;
    const list: KcItem[] = [];
    for (const it of items) {
      const { shown, answer } = (it ?? {}) as Record<string, unknown>;
      if (!Array.isArray(shown) || !shown.every((x) => typeof x === "string")) return null;
      if (typeof answer !== "string" || !(LABELS as readonly string[]).includes(answer)) return null;
      list.push({ shown: shown as string[], answer });
    }
    out.push({ kind: String(kind ?? "TETAP"), key: key as string[], items: list });
  }
  return out;
}

/** Baca konfigurasi dari kolom JSON Assessment.kecermatan. null = bukan tes kecermatan. */
export function asKcConfig(v: unknown): KcConfig | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const paket = asPaket(o.paket);
  if (paket) {
    const detik = typeof o.detik === "number" && Number.isInteger(o.detik) && o.detik >= KC_LIMITS.detik[0] && o.detik <= KC_LIMITS.detik[1] ? o.detik : KC_DEFAULT.detik;
    return {
      jenis: "TETAP",
      kolom: paket.length,
      detik,
      butir: Math.max(...paket.map((c) => c.items.length)),
      paket,
      sumber: typeof o.sumber === "string" ? o.sumber.slice(0, 120) : undefined,
    };
  }
  const int = (x: unknown, [lo, hi]: readonly [number, number], d: number) =>
    typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi ? x : d;
  return {
    jenis: KC_JENIS.includes(o.jenis as KcJenis) ? (o.jenis as KcJenis) : KC_DEFAULT.jenis,
    kolom: int(o.kolom, KC_LIMITS.kolom, KC_DEFAULT.kolom),
    detik: int(o.detik, KC_LIMITS.detik, KC_DEFAULT.detik),
    butir: int(o.butir, KC_LIMITS.butir, KC_DEFAULT.butir),
  };
}

/** Lama tes dalam milidetik (tanpa jeda antarkolom: kolom berikutnya langsung mulai). */
export function kcDurationMs(c: KcConfig): number {
  return c.kolom * c.detik * 1000;
}

// ---------- pembuat soal (deterministik dari seed) ----------

/** Pembangkit angka acak kecil & cepat (mulberry32). Hasil sama persis di server dan peramban. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIGITS = "0123456789".split("");
// Tanpa I, O, Q (mudah tertukar dengan 1, 0).
const LETTERS = "ABCDEFGHJKLMNPRSTUVWXYZ".split("");
/** Kode simbol; gambarnya (SVG buatan sendiri) ada di komponen layar ujian. */
export const SYMBOLS = [
  "bulat", "kotak", "segitiga", "bintang", "wajik", "silang", "tambah", "hati",
  "bulan", "segienam", "panah", "setengah", "cincin", "segitigaTurun", "petir", "daun",
].map((s) => `s:${s}`);

export type KcKind = "ANGKA" | "HURUF" | "SIMBOL";

/** Jenis karakter tiap kolom. CAMPUR = bergantian angka, huruf, simbol. */
export function columnKind(c: KcConfig, kolom: number): KcKind {
  if (c.jenis !== "CAMPUR" && c.jenis !== "TETAP") return c.jenis;
  return (["ANGKA", "HURUF", "SIMBOL"] as const)[kolom % 3];
}

function pickDistinct<T>(pool: T[], n: number, r: () => number): T[] {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

export type KcItem = { shown: string[]; answer: string };
/** kind: ANGKA/HURUF/SIMBOL (acak) atau jenis lembar soal tetap (mis. KELOMPOK). */
export type KcColumn = { kind: string; key: string[]; items: KcItem[] };

/** Buat satu kolom: kunci 5 karakter + `butir` soal (4 karakter, satu hilang). */
export function makeColumn(seed: number, c: KcConfig, kolom: number): KcColumn {
  if (c.paket) return c.paket[kolom] ?? { kind: "TETAP", key: [], items: [] };
  const r = rng((seed ^ Math.imul(kolom + 1, 0x9e3779b1)) >>> 0);
  const kind = columnKind(c, kolom);
  const pool = kind === "ANGKA" ? DIGITS : kind === "HURUF" ? LETTERS : SYMBOLS;
  const key = pickDistinct(pool, 5, r);
  const items: KcItem[] = [];
  let prev = -1;
  for (let i = 0; i < c.butir; i++) {
    let miss = Math.floor(r() * 5);
    if (miss === prev) miss = Math.floor(r() * 5); // kurangi jawaban sama berturut-turut, tetap acak
    prev = miss;
    const rest = key.filter((_, k) => k !== miss);
    items.push({ shown: pickDistinct(rest, 4, r), answer: LABELS[miss] });
  }
  return { kind, key, items };
}

// ---------- penilaian ----------

export type KcAnswers = Record<string, string>; // { k0: "ABEC…" }

export const colKey = (i: number) => `k${i}`;

/** Bersihkan jawaban satu kolom: hanya A–E, maksimal `butir` huruf. */
export function cleanColumn(v: unknown, butir: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.toUpperCase();
  if (!/^[A-E]*$/.test(s)) return null;
  return s.slice(0, butir);
}

export type KcColumnResult = { dijawab: number; benar: number; salah: number };

export type KcResult = {
  columns: KcColumnResult[];
  dijawab: number;
  benar: number;
  salah: number;
  /** persen 0–100 */
  kecepatan: number;
  ketelitian: number;
  keajegan: number;
  ketahanan: number;
  score: number;
  breakdown: Record<string, { got: number; max: number; correct: number; total: number }>;
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);

/**
 * Keajegan kerja (0–100): seberapa rata jumlah soal yang dikerjakan dari kolom ke kolom.
 * 100 = sama persis tiap kolom; turun bila naik-turun (rata-rata selisih antarkolom dibanding rata-rata kerja).
 */
export function keajeganOf(perColumn: number[]): number {
  const n = perColumn.length;
  const m = mean(perColumn);
  if (!n || m <= 0) return 0;
  if (n === 1) return 100;
  let jumps = 0;
  for (let i = 1; i < n; i++) jumps += Math.abs(perColumn[i] - perColumn[i - 1]);
  return Math.max(0, Math.min(100, round1((1 - jumps / (n - 1) / m) * 100)));
}

/**
 * Ketahanan kerja (0–100): apakah hasil kerja bertahan sampai kolom terakhir.
 * Membandingkan jumlah BENAR di paruh akhir dengan paruh awal; tetap/naik = 100, turun separuh = 50.
 */
export function ketahananOf(benarPerColumn: number[]): number {
  const n = benarPerColumn.length;
  if (!n || mean(benarPerColumn) <= 0) return 0;
  if (n === 1) return 100;
  const half = Math.floor(n / 2);
  const awal = mean(benarPerColumn.slice(0, half));
  const akhir = mean(benarPerColumn.slice(n - half));
  if (awal <= 0) return 100;
  return Math.max(0, Math.min(100, round1((akhir / awal) * 100)));
}

export type KcLevel = "Sangat tinggi" | "Tinggi" | "Sedang" | "Rendah" | "Sangat rendah";
export function kcLevel(v: number): KcLevel {
  if (v >= 81) return "Sangat tinggi";
  if (v >= 61) return "Tinggi";
  if (v >= 41) return "Sedang";
  if (v >= 21) return "Rendah";
  return "Sangat rendah";
}

/** Nilai satu pengerjaan dari seed + jawaban. Dipanggil di server (dan di peramban hanya untuk tampilan). */
export function gradeKecermatan(c: KcConfig, seed: number, answers: KcAnswers): KcResult {
  const columns: KcColumnResult[] = [];
  for (let k = 0; k < c.kolom; k++) {
    const col = makeColumn(seed, c, k);
    const a = cleanColumn(answers[colKey(k)] ?? "", c.butir) ?? "";
    const dikerjakan = Math.min(a.length, col.items.length);
    let benar = 0;
    for (let i = 0; i < dikerjakan; i++) if (a[i] === col.items[i].answer) benar++;
    columns.push({ dijawab: dikerjakan, benar, salah: dikerjakan - benar });
  }
  const dijawab = columns.reduce((n, x) => n + x.dijawab, 0);
  const benar = columns.reduce((n, x) => n + x.benar, 0);
  const total = kcTotalItems(c);
  const kecepatan = round1((dijawab / total) * 100);
  const ketelitian = dijawab ? round1((benar / dijawab) * 100) : 0;
  const keajegan = keajeganOf(columns.map((x) => x.dijawab));
  const ketahanan = ketahananOf(columns.map((x) => x.benar));
  // Aspek "Ketahanan Kerja" di psikogram Polri mencakup keajegan (stabil) dan ketahanan (tidak menurun).
  const tahan = Math.round((keajegan + ketahanan) / 2);
  return {
    columns,
    dijawab,
    benar,
    salah: dijawab - benar,
    kecepatan,
    ketelitian,
    keajegan,
    ketahanan,
    score: Math.round(((kecepatan + ketelitian + keajegan + ketahanan) / 4) * 100) / 100,
    // Rincian per aspek, dibaca psikogram (RS/maks -> WS skala 20) dan analisis titik lemah.
    breakdown: {
      [KC_ASPECTS.cepat]: { got: dijawab, max: total, correct: dijawab, total },
      [KC_ASPECTS.teliti]: { got: benar, max: Math.max(dijawab, 1), correct: benar, total: Math.max(dijawab, 1) },
      [KC_ASPECTS.tahan]: { got: tahan, max: 100, correct: tahan, total: 100 },
    },
  };
}

/** Jumlah seluruh soal tes. */
export function kcTotalItems(c: KcConfig): number {
  return c.paket ? c.paket.reduce((n, col) => n + col.items.length, 0) : c.kolom * c.butir;
}

/** Label jenis soal untuk tampilan. */
export function kcJenisLabel(c: KcConfig): string {
  return c.jenis === "TETAP" ? `Soal tetap${c.sumber ? `: ${c.sumber}` : ""}` : kcJenisLabel(c);
}

/** Seed acak baru (bilangan bulat positif 31-bit, muat di kolom Int Postgres). */
export function newSeed(random: () => number = Math.random): number {
  return 1 + Math.floor(random() * 0x7ffffffe);
}

/**
 * Kolom ke berapa yang sedang berjalan, dihitung dari waktu mulai (waktu server).
 * Dipakai peramban untuk berpindah kolom, dan server untuk menolak jawaban kolom yang waktunya sudah lewat.
 */
export function currentColumn(c: KcConfig, startedAt: number, now: number): number {
  return Math.floor(Math.max(0, now - startedAt) / (c.detik * 1000));
}
