import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SKD_THRESHOLDS,
  asThresholds,
  latestScore,
  evaluateThresholds,
  gradeAttempt,
  gradeQuestion,
  isPlacementItem,
  mergeBreakdowns,
  normalizeChoice,
  shuffled,
  suggestPlacement,
  weaknesses,
  type GradableQuestion,
} from "./penilaian";

const opts = (...labels: string[]) => labels.map((l) => ({ label: l as "A", text: l }));
const pg: GradableQuestion = { id: "q1", type: "PG", category: "Numerik", answer: "C", options: opts("A", "B", "C", "D"), weight: 2 };
const komp: GradableQuestion = { id: "q2", type: "PG_KOMPLEKS", category: "Verbal", answer: "A,C", options: opts("A", "B", "C"), weight: 1 };
const poin: GradableQuestion = {
  id: "q3",
  type: "POIN",
  category: "Kepribadian",
  answer: null,
  options: [
    { label: "A", text: "SS", points: 5 },
    { label: "B", text: "S", points: 4 },
    { label: "C", text: "TS", points: 1 },
  ],
  weight: 1,
};
const essay: GradableQuestion = { id: "q4", type: "ESSAY", category: "Wawancara", answer: null, options: [], weight: 10 };

test("normalizeChoice", () => {
  assert.equal(normalizeChoice("c, a,a"), "A,C");
  assert.equal(normalizeChoice("x"), "");
  assert.equal(normalizeChoice(undefined), "");
});

test("PG: benar dapat bobot, salah/kosong 0", () => {
  assert.deepEqual(gradeQuestion(pg, "c"), { got: 2, max: 2, correct: true });
  assert.deepEqual(gradeQuestion(pg, "B"), { got: 0, max: 2, correct: false });
  assert.deepEqual(gradeQuestion(pg, undefined), { got: 0, max: 2, correct: false });
});

test("PG kompleks: harus tepat semua", () => {
  assert.equal(gradeQuestion(komp, "C,A").correct, true);
  assert.equal(gradeQuestion(komp, "A").correct, false);
  assert.equal(gradeQuestion(komp, "A,B,C").correct, false);
});

test("Soal berpoin: poin opsi yang dipilih, maksimal = poin tertinggi", () => {
  assert.deepEqual(gradeQuestion(poin, "B"), { got: 4, max: 5, correct: false });
  assert.deepEqual(gradeQuestion(poin, "A"), { got: 5, max: 5, correct: true });
  assert.deepEqual(gradeQuestion(poin, ""), { got: 0, max: 5, correct: false });
});

test("Essay belum dinilai tidak ikut hitungan; setelah dinilai ikut", () => {
  const before = gradeAttempt([pg, essay], { q1: "C", q4: "jawaban" });
  assert.equal(before.needsGrading, true);
  assert.equal(before.score, 100);
  assert.equal(before.maxPoints, 2);
  const after = gradeAttempt([pg, essay], { q1: "C", q4: "jawaban" }, { q4: 4 });
  assert.equal(after.needsGrading, false);
  assert.equal(after.points, 6);
  assert.equal(after.maxPoints, 12);
  assert.equal(after.score, 50);
});

test("gradeAttempt: nilai 0–100 dan rincian per kategori", () => {
  const g = gradeAttempt([pg, komp, poin], { q1: "C", q2: "A", q3: "B" });
  assert.equal(g.points, 2 + 0 + 4);
  assert.equal(g.maxPoints, 2 + 1 + 5);
  assert.equal(g.score, 75);
  assert.equal(g.correct, 1);
  assert.deepEqual(g.breakdown.Verbal, { got: 0, max: 1, correct: 0, total: 1 });
});

test("titik lemah: urut dari persentase terendah, kategori kecil diabaikan", () => {
  const b = mergeBreakdowns([
    { Numerik: { got: 2, max: 10, correct: 1, total: 5 }, Verbal: { got: 8, max: 10, correct: 4, total: 5 } },
    { Numerik: { got: 3, max: 10, correct: 2, total: 5 }, Spasial: { got: 0, max: 2, correct: 0, total: 2 } },
  ]);
  assert.deepEqual(
    weaknesses(b).map((w) => [w.category, w.percent]),
    [
      ["Numerik", 25],
      ["Verbal", 80],
    ],
  );
});

test("try out penempatan dikenali dari silabus bulan 1", () => {
  assert.equal(isPlacementItem({ month: 1, kind: "TRYOUT", topic: "Try out penempatan psikotes" }), true);
  assert.equal(
    isPlacementItem({ month: 1, kind: "TRYOUT", topic: "Tes kesamaptaan akhir bulan", outcome: "Dasar penempatan Kelas A/B" }),
    true,
  );
  assert.equal(isPlacementItem({ month: 1, kind: "TRYOUT", topic: "Tes kesamaptaan awal", outcome: "Nilai awal tiap item" }), false);
  assert.equal(isPlacementItem({ month: 2, kind: "TRYOUT", topic: "Try out penempatan" }), false);
});

test("usulan penempatan: rata-rata >= ambang -> A, di bawah -> B, belum lengkap -> menunggu", () => {
  const parts = (a: number | null, b: number | null) => [
    { itemId: "1", label: "Akademik", score: a },
    { itemId: "2", label: "Psikotes", score: b },
  ];
  assert.deepEqual(suggestPlacement(parts(70, 60), 61), { status: "siap", parts: parts(70, 60), average: 65, level: "A" });
  assert.equal((suggestPlacement(parts(50, 60), 61) as { level: string }).level, "B");
  const pending = suggestPlacement(parts(70, null), 61);
  assert.equal(pending.status, "belum-lengkap");
  assert.deepEqual(pending.status === "belum-lengkap" && pending.missing, ["Psikotes"]);
  assert.equal(suggestPlacement([], 61).status, "belum-lengkap");
});

test("latestScore & shuffled", () => {
  const d = (h: number) => new Date(Date.UTC(2026, 11, 11, h));
  // Nilai terakhir dipakai walau lebih rendah; pengerjaan yang belum dikumpulkan diabaikan.
  assert.equal(latestScore([{ score: 90, submittedAt: d(1) }, { score: 60, submittedAt: d(3) }, { score: 80, submittedAt: d(2) }]), 60);
  assert.equal(latestScore([{ score: 50, submittedAt: d(1) }, { score: null, submittedAt: null }]), 50);
  assert.equal(latestScore([]), null);
  const s = shuffled([1, 2, 3, 4], () => 0);
  assert.deepEqual([...s].sort(), [1, 2, 3, 4]);
});

test("ambang batas SKD: lulus hanya bila semua subtes memenuhi", () => {
  const b = {
    TWK: { got: 70, max: 150, correct: 14, total: 30 },
    tiu: { got: 80, max: 175, correct: 16, total: 35 },
    TKP: { got: 150, max: 225, correct: 10, total: 45 },
  };
  const r = evaluateThresholds(b, SKD_THRESHOLDS)!;
  assert.deepEqual(
    r.rows.map((x) => [x.category, x.got, x.pass]),
    [
      ["TWK", 70, true],
      ["TIU", 80, true],
      ["TKP", 150, false],
    ],
  );
  assert.equal(r.got, 300);
  assert.equal(r.max, 550);
  assert.equal(r.pass, false);
  assert.equal(evaluateThresholds(b, []), null);
  assert.deepEqual(asThresholds([{ category: "TWK", min: 65 }, { category: "", min: 1 }, "x"]), [{ category: "TWK", min: 65 }]);
});
