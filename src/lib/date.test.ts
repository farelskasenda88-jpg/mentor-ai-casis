import { test } from "node:test";
import assert from "node:assert/strict";
import { ageOn, isMinor, parseDateOnly } from "./date";

const d = (s: string) => parseDateOnly(s)!;

test("usia dihitung dengan tanggal WITA", () => {
  // 3 Des 2026 pukul 17.00 UTC = 4 Des 2026 pukul 01.00 WITA
  const now = new Date("2026-12-03T17:00:00Z");
  assert.equal(ageOn(d("2008-12-04"), now), 18); // ulang tahun ke-18 hari ini di WITA
  assert.equal(ageOn(d("2008-12-05"), now), 17);
});

test("batas 18 tahun", () => {
  const now = new Date("2026-12-03T04:00:00Z");
  assert.equal(isMinor(d("2008-12-03"), now), false);
  assert.equal(isMinor(d("2008-12-04"), now), true);
  assert.equal(isMinor(d("2012-05-10"), now), true); // siswa SMP kelas 3
});

test("menolak tanggal tidak valid", () => {
  assert.equal(parseDateOnly("2026-02-30"), null);
  assert.equal(parseDateOnly("30-12-2026"), null);
  assert.ok(parseDateOnly("2010-01-31"));
});
