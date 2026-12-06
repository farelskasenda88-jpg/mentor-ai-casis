import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, overallScore, rankRows, sessionProgress, weekRange } from "./laporan";
import type { ScheduledSession } from "./jadwal";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

test("nilai gabungan memakai nilai yang ada", () => {
  assert.equal(overallScore({ tryoutAverage: 80, quizAverage: 60 }), 70);
  assert.equal(overallScore({ tryoutAverage: null, quizAverage: 55 }), 55);
  assert.equal(overallScore({ tryoutAverage: null, quizAverage: null }), null);
});

test("peringkat: nilai sama berbagi peringkat, yang belum mengerjakan tanpa peringkat", () => {
  const r = rankRows([
    { id: "a", tryoutAverage: 70, quizAverage: null },
    { id: "b", tryoutAverage: 90, quizAverage: null },
    { id: "c", tryoutAverage: null, quizAverage: null },
    { id: "d", tryoutAverage: 70, quizAverage: null },
    { id: "e", tryoutAverage: 50, quizAverage: null },
  ]);
  assert.deepEqual(
    r.map((x) => [x.id, x.rank]),
    [["b", 1], ["a", 2], ["d", 2], ["e", 4], ["c", null]],
  );
});

test("minggu berjalan Senin sampai Minggu", () => {
  // 6 Des 2026 = Minggu
  assert.deepEqual(weekRange(d("2026-12-06")), { from: d("2026-11-30"), to: d("2026-12-06") });
  assert.deepEqual(weekRange(d("2026-12-07")), { from: d("2026-12-07"), to: d("2026-12-13") });
});

test("progres pertemuan total dan minggu ini", () => {
  const s = (date: string | null) => ({ date: date ? d(date) : null }) as ScheduledSession;
  const p = sessionProgress([s("2026-12-01"), s("2026-12-03"), s("2026-12-05"), s("2026-12-08"), s(null)], d("2026-12-03"));
  assert.equal(p.passed, 2);
  assert.equal(p.total, 5);
  assert.equal(p.percent, 40);
  assert.deepEqual([p.week.passed, p.week.total], [2, 3]);
});

test("sel CSV aman untuk Excel", () => {
  assert.equal(csvCell("Budi, S"), '"Budi, S"');
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell(null), "");
});
