// Penilaian psikotes calon anggota Polri menurut PER AS SDM Kapolri No. 3 Tahun 2017.
// Aspek = kategori soal (mis. "Berpikir Logis"). RS -> WS skala 20 secara LINEAR (keputusan pemilik 7 Des 2026,
// karena norma kelompok Polda tidak tersedia), lalu kategori, psikogram berbobot, tabel posisi 1–85, MS/TMS.

import type { Breakdown } from "./penilaian";

export const PSIKO_LEVELS = ["AKPOL", "SIPSS", "BINTARA", "TAMTAMA"] as const;
export type PsikoLevel = (typeof PSIKO_LEVELS)[number];
export const PSIKO_LEVEL_LABEL: Record<PsikoLevel, string> = {
  AKPOL: "Taruna/Taruni Akpol",
  SIPSS: "Siswa SIPSS",
  BINTARA: "Bintara Polri",
  TAMTAMA: "Tamtama Polri",
};

/** Bobot aspek per jenjang (Lampiran PER AS SDM 3/2017, tabel psikogram). Jumlah bobot tiap jenjang = 20. */
export const PSIKO_WEIGHTS: Record<PsikoLevel, [string, number][]> = {
  AKPOL: [
    ["Berpikir Praktis", 1], ["Berpikir Verbal", 1], ["Berpikir Logis", 2], ["Berpikir Analitis", 2],
    ["Stabilitas Emosi", 1], ["Prososial", 2], ["Penyesuaian Diri", 1], ["Kepercayaan Diri", 1],
    ["Motif Berprestasi", 1], ["Pengambilan Keputusan", 2], ["Kecepatan Kerja", 2], ["Ketelitian Kerja", 2],
    ["Ketahanan Kerja", 2],
  ],
  SIPSS: [
    ["Berpikir Praktis", 1], ["Berpikir Verbal", 2], ["Berpikir Logis", 2], ["Berpikir Analitis", 3],
    ["Stabilitas Emosi", 1], ["Prososial", 1], ["Penyesuaian Diri", 1], ["Kepercayaan Diri", 1],
    ["Motif Berprestasi", 1], ["Pengambilan Keputusan", 1], ["Kecepatan Kerja", 1], ["Ketelitian Kerja", 3],
    ["Ketahanan Kerja", 2],
  ],
  BINTARA: [
    ["Berpikir Praktis", 2], ["Berpikir Verbal", 1], ["Berpikir Logis", 1], ["Stabilitas Emosi", 2],
    ["Prososial", 2], ["Penyesuaian Diri", 1], ["Kepercayaan Diri", 1], ["Motif Berprestasi", 1],
    ["Pengambilan Keputusan", 1], ["Loyalitas", 1], ["Kerja Sama", 2], ["Kecepatan Kerja", 2],
    ["Ketelitian Kerja", 1], ["Ketahanan Kerja", 2],
  ],
  TAMTAMA: [
    ["Berpikir Praktis", 2], ["Berpikir Verbal", 1], ["Berpikir Logis", 1], ["Stabilitas Emosi", 1],
    ["Prososial", 2], ["Penyesuaian Diri", 1], ["Kepercayaan Diri", 1], ["Motif Berprestasi", 1],
    ["Loyalitas", 2], ["Kerja Sama", 2], ["Kecepatan Kerja", 2], ["Ketelitian Kerja", 1], ["Ketahanan Kerja", 3],
  ],
};

/** Semua nama aspek (untuk saran kategori soal). */
export const PSIKO_ASPECTS = [...new Set(Object.values(PSIKO_WEIGHTS).flatMap((l) => l.map(([a]) => a)))];

export type PsikoCategory = "B" | "CB" | "C" | "K" | "KS";
const CATEGORY_VALUE: Record<PsikoCategory, number> = { B: 4, CB: 3, C: 2, K: 1, KS: -76 };
export const CATEGORY_LABEL: Record<PsikoCategory, string> = {
  B: "Baik",
  CB: "Cukup baik",
  C: "Cukup",
  K: "Kurang",
  KS: "Kurang sekali",
};

export function wsCategory(ws: number): PsikoCategory {
  if (ws >= 16) return "B";
  if (ws >= 11.5) return "CB";
  if (ws >= 8.5) return "C";
  if (ws >= 4) return "K";
  return "KS";
}

// Tabel posisi: [batas bawah skor psikogram, posisi]. Skor di bawah -1520 = posisi 1.
const POSITION_TABLE: [number, number][] = [
  [-1520, 1], [-1481, 2], [-1441, 3], [-1402, 4], [-1362, 5], [-1323, 6], [-1283, 7], [-1244, 8], [-1204, 9],
  [-1165, 10], [-1125, 11], [-1086, 12], [-1046, 13], [-1007, 14], [-968, 15], [-928, 16], [-889, 17],
  [-849, 18], [-810, 19], [-770, 20], [-731, 21], [-691, 22], [-652, 23], [-612, 24], [-573, 25], [-533, 26],
  [-494, 27], [-455, 28], [-415, 29], [-376, 30], [-336, 31], [-297, 32], [-257, 33], [-218, 34],
  [-178, 35], [-139, 36], [-99, 37], [-60, 38], [-20, 39], [19, 40], [20, 41], [21, 42], [22, 43], [23, 44],
  [24, 45], [25, 46], [26, 47], [27, 48], [28, 49], [29, 50], [30, 51], [31, 52], [32, 53], [33, 54], [34, 55],
  [35, 56], [36, 57], [37, 58], [38, 59], [39, 60], [40, 61], [42, 62], [43, 63], [45, 64], [47, 65], [48, 66],
  [50, 67], [52, 68], [53, 69], [55, 70], [57, 71], [58, 72], [60, 73], [62, 74], [63, 75], [65, 76], [67, 77],
  [68, 78], [70, 79], [72, 80], [73, 81], [75, 82], [77, 83], [78, 84], [80, 85],
];

export function positionOf(total: number): number {
  let pos = 1;
  for (const [low, p] of POSITION_TABLE) if (total >= low) pos = p;
  return pos;
}

export type PsikoRow = {
  aspect: string;
  weight: number;
  rs: number;
  max: number;
  ws: number;
  category: PsikoCategory;
  value: number; // bobot x nilai kategori
};

export type PsikoResult = {
  level: PsikoLevel;
  rows: PsikoRow[];
  missing: string[]; // aspek jenjang ini yang tidak ada di tes
  total: number; // jumlah psikogram (disetarakan ke 20 bobot bila aspek tidak lengkap)
  position: number; // 1–85
  label: "B" | "C" | "K";
  ms: boolean;
  partial: boolean;
};

export function asPsikoLevel(v: unknown): PsikoLevel | null {
  return PSIKO_LEVELS.includes(v as PsikoLevel) ? (v as PsikoLevel) : null;
}

/**
 * Hitung psikogram dari rincian nilai per kategori. Aspek yang tidak diujikan dilewati; bila tidak lengkap,
 * jumlah nilai disetarakan ke total bobot 20 supaya tabel posisi tetap bisa dipakai (hasil = perkiraan).
 */
export function evaluatePsikogram(b: Breakdown | null | undefined, level: PsikoLevel | null): PsikoResult | null {
  if (!level) return null;
  const entries = Object.entries(b ?? {});
  const find = (a: string) => entries.find(([c]) => c.trim().toLowerCase() === a.toLowerCase())?.[1];
  const rows: PsikoRow[] = [];
  const missing: string[] = [];
  for (const [aspect, weight] of PSIKO_WEIGHTS[level]) {
    const v = find(aspect);
    if (!v || v.max <= 0) {
      missing.push(aspect);
      continue;
    }
    const ws = Math.round((v.got / v.max) * 20 * 10) / 10;
    const category = wsCategory(ws);
    rows.push({ aspect, weight, rs: v.got, max: v.max, ws, category, value: weight * CATEGORY_VALUE[category] });
  }
  if (!rows.length) return null;
  const fullWeight = PSIKO_WEIGHTS[level].reduce((n, [, w]) => n + w, 0);
  const usedWeight = rows.reduce((n, r) => n + r.weight, 0);
  const raw = rows.reduce((n, r) => n + r.value, 0);
  const total = Math.round((raw * fullWeight) / usedWeight);
  const position = positionOf(total);
  const hasKS = rows.some((r) => r.category === "KS");
  return {
    level,
    rows,
    missing,
    total,
    position,
    label: position >= 81 ? "B" : position >= 61 ? "C" : "K",
    ms: position >= 61 && !hasKS,
    partial: missing.length > 0,
  };
}
