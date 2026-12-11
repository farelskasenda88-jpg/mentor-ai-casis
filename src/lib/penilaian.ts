// Penilaian otomatis kuis/try out, analisis titik lemah, dan usulan Kelas A/B.
// Tanpa akses database supaya mudah diuji.
//
// Aturan nilai (untuk pemilik usaha):
// - Pilihan ganda (PG): benar = poin sesuai bobot soal, salah/kosong = 0.
// - PG kompleks (mis. "A dan C"): harus memilih SEMUA jawaban benar dan tidak ada yang salah.
// - Soal berpoin (kepribadian/TKP): poin sesuai opsi yang dipilih; nilai maksimal = poin opsi tertinggi.
// - Essay: dinilai pelatih; sampai dinilai, belum ikut dihitung.
// - Nilai akhir 0–100 = total poin / poin maksimal x 100.

import type { OptionLabel, QuestionOption, QuestionType } from "./bank-soal";

export type GradableQuestion = {
  id: string;
  type: QuestionType;
  category: string;
  answer: string | null;
  options: QuestionOption[];
  weight: number;
};

export type Answers = Record<string, string>;

/** Rapikan jawaban siswa: "c,a" -> "A,C". Essay dibiarkan apa adanya. */
export function normalizeChoice(raw: string | undefined): string {
  if (!raw) return "";
  return [...new Set(raw.toUpperCase().split(",").map((x) => x.trim()).filter((x) => /^[A-E]$/.test(x)))]
    .sort()
    .join(",");
}

export type QuestionResult = { got: number | null; max: number; correct: boolean | null };

export function gradeQuestion(q: GradableQuestion, raw: string | undefined, essayPoints?: number | null): QuestionResult {
  if (q.type === "ESSAY") {
    const got = essayPoints == null ? null : Math.max(0, Math.min(essayPoints, q.weight));
    return { got, max: q.weight, correct: got == null ? null : got >= q.weight / 2 };
  }
  const choice = normalizeChoice(raw);
  if (q.type === "POIN") {
    const max = Math.max(0, ...q.options.map((o) => o.points ?? 0));
    const picked = q.options.find((o) => o.label === (choice.split(",")[0] as OptionLabel));
    const got = picked?.points ?? 0;
    return { got, max, correct: max > 0 && got === max };
  }
  const ok = choice !== "" && choice === normalizeChoice(q.answer ?? "");
  return { got: ok ? q.weight : 0, max: q.weight, correct: ok };
}

export type Breakdown = Record<string, { got: number; max: number; correct: number; total: number }>;

export type GradeResult = {
  points: number;
  maxPoints: number;
  score: number; // 0–100, dua desimal
  correct: number;
  needsGrading: boolean;
  breakdown: Breakdown;
};

export function gradeAttempt(
  questions: GradableQuestion[],
  answers: Answers,
  essayPoints: Record<string, number> = {},
): GradeResult {
  let points = 0;
  let maxPoints = 0;
  let correct = 0;
  let needsGrading = false;
  const breakdown: Breakdown = {};
  for (const q of questions) {
    const r = gradeQuestion(q, answers[q.id], essayPoints[q.id]);
    const b = (breakdown[q.category] ??= { got: 0, max: 0, correct: 0, total: 0 });
    if (r.got == null) {
      needsGrading = true;
      continue; // essay belum dinilai: belum masuk hitungan
    }
    points += r.got;
    maxPoints += r.max;
    b.got += r.got;
    b.max += r.max;
    b.total++;
    if (r.correct) {
      correct++;
      b.correct++;
    }
  }
  const score = maxPoints > 0 ? Math.round((points / maxPoints) * 10_000) / 100 : 0;
  return { points, maxPoints, score, correct, needsGrading, breakdown };
}

/** Gabungkan rincian per kategori dari banyak pengerjaan. */
export function mergeBreakdowns(list: (Breakdown | null | undefined)[]): Breakdown {
  const out: Breakdown = {};
  for (const b of list) {
    if (!b) continue;
    for (const [k, v] of Object.entries(b)) {
      const o = (out[k] ??= { got: 0, max: 0, correct: 0, total: 0 });
      o.got += v.got;
      o.max += v.max;
      o.correct += v.correct;
      o.total += v.total;
    }
  }
  return out;
}

export type Weakness = { category: string; percent: number; total: number };

/** Kategori diurutkan dari persentase terendah. Kategori dengan < minQuestions soal diabaikan. */
export function weaknesses(b: Breakdown, minQuestions = 3): Weakness[] {
  return Object.entries(b)
    .filter(([, v]) => v.max > 0 && v.total >= minQuestions)
    .map(([category, v]) => ({ category, percent: Math.round((v.got / v.max) * 100), total: v.total }))
    .sort((a, b) => a.percent - b.percent || b.total - a.total);
}

// ---------- penempatan Kelas A/B ----------

/** Try out penempatan = try out di bulan 1 (Kelas C) yang menjadi dasar penempatan A/B. */
export function isPlacementItem(item: { month: number; kind: string; topic: string; outcome?: string | null }): boolean {
  return item.month === 1 && item.kind === "TRYOUT" && /penempatan/i.test(`${item.topic} ${item.outcome ?? ""}`);
}

export type PlacementPart = { itemId: string; label: string; score: number | null };

export type PlacementSuggestion =
  | { status: "belum-lengkap"; parts: PlacementPart[]; missing: string[] }
  | { status: "siap"; parts: PlacementPart[]; average: number; level: "A" | "B" };

/** Usulan tingkat: rata-rata semua nilai penempatan >= ambang -> A, di bawahnya -> B. */
export function suggestPlacement(parts: PlacementPart[], passScore: number): PlacementSuggestion {
  const missing = parts.filter((p) => p.score == null).map((p) => p.label);
  if (!parts.length || missing.length) return { status: "belum-lengkap", parts, missing };
  const average = Math.round((parts.reduce((n, p) => n + (p.score ?? 0), 0) / parts.length) * 100) / 100;
  return { status: "siap", parts, average, level: average >= passScore ? "A" : "B" };
}

/**
 * Nilai yang dipakai bila kuis/try out dikerjakan berulang: nilai pengerjaan TERAKHIR yang sudah
 * dikumpulkan, baik naik maupun turun (keputusan pemilik 11 Des 2026: siswa belajar dengan mengulang).
 */
export function latestScore(attempts: { score: number | null | undefined; submittedAt: Date | null | undefined }[]): number | null {
  let pick: { score: number | null | undefined; submittedAt: Date | null | undefined } | null = null;
  for (const t of attempts) {
    if (!t.submittedAt) continue;
    if (!pick || t.submittedAt > pick.submittedAt!) pick = t;
  }
  return typeof pick?.score === "number" ? pick.score : null;
}

/** Acak urutan (Fisher–Yates) dengan sumber acak yang bisa diganti saat pengujian. */
export function shuffled<T>(list: T[], random: () => number = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function formatScore(n: number | null | undefined): string {
  if (n == null) return "–";
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ",");
}

// ---------- ambang batas per subtes (mis. SKD) ----------

export type Threshold = { category: string; min: number };

/** Ambang SKD sekolah kedinasan, KepmenPANRB No. 406 Tahun 2026. */
export const SKD_THRESHOLDS: Threshold[] = [
  { category: "TWK", min: 65 },
  { category: "TIU", min: 80 },
  { category: "TKP", min: 156 },
];

export function asThresholds(v: unknown): Threshold[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (t): t is Threshold =>
      !!t && typeof t.category === "string" && t.category.trim() !== "" && typeof t.min === "number" && Number.isFinite(t.min),
  );
}

export type ThresholdRow = { category: string; got: number; max: number; min: number; pass: boolean };
export type ThresholdResult = { rows: ThresholdRow[]; got: number; max: number; pass: boolean };

/** Nilai mentah tiap subtes dibandingkan ambangnya. Lulus hanya bila SEMUA subtes memenuhi ambang. */
export function evaluateThresholds(b: Breakdown | null | undefined, thresholds: Threshold[]): ThresholdResult | null {
  if (!thresholds.length) return null;
  const entries = Object.entries(b ?? {});
  const rows = thresholds.map((t) => {
    const hit = entries.find(([c]) => c.trim().toLowerCase() === t.category.trim().toLowerCase());
    const got = hit ? hit[1].got : 0;
    return { category: t.category, got, max: hit ? hit[1].max : 0, min: t.min, pass: got >= t.min };
  });
  return {
    rows,
    got: rows.reduce((n, r) => n + r.got, 0),
    max: rows.reduce((n, r) => n + r.max, 0),
    pass: rows.every((r) => r.pass),
  };
}
