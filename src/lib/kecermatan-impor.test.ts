import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseKecermatanSheet } from "./kecermatan-impor";
import { gradeKecermatan, type KcConfig } from "./kecermatan";

const sheet = (f: string) => parseKecermatanSheet(readFileSync(`konten/kecermatan/${f}`, "utf8"));

test("lembar angka hilang: 10 kolom x 50 soal, semua jawaban sah", () => {
  const { columns, skipped } = sheet("angka-hilang-10-kolom.txt");
  assert.equal(columns.length, 10);
  assert.deepEqual(columns.map((c) => c.items.length), Array(10).fill(50));
  assert.equal(skipped.length, 0);
  for (const c of columns) for (const it of c.items) assert.ok(!it.shown.includes(c.key["ABCDE".indexOf(it.answer)]));
});

test("lembar huruf kelompok: soal salah ketik dilewati, jawaban = kelompok yang hurufnya sama", () => {
  const { columns, skipped } = sheet("huruf-kelompok-5-kolom.txt");
  assert.equal(columns.length, 5);
  assert.equal(columns[0].kind, "KELOMPOK");
  assert.equal(skipped.length, 2);
  const c = columns[0];
  for (const it of c.items) {
    const g = c.key["ABCDE".indexOf(it.answer)];
    assert.equal([...it.shown].sort().join(""), [...g].sort().join(""));
  }
});

test("soal tetap dinilai dari paket", () => {
  const { columns } = sheet("huruf-hilang-5-kolom.txt");
  const cfg: KcConfig = { jenis: "TETAP", kolom: 5, detik: 60, butir: 50, paket: columns };
  const answers = Object.fromEntries(columns.map((c, k) => [`k${k}`, c.items.map((i) => i.answer).join("")]));
  const r = gradeKecermatan(cfg, 1, answers);
  assert.equal(r.benar, 250);
  assert.equal(r.salah, 0);
});
