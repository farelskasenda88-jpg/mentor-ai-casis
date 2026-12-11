import { test } from "node:test";
import assert from "node:assert/strict";
import { kcRows, kcTemplateSheets, parseKcRows } from "./kecermatan-excel";
import { readXlsx } from "./xlsx";
import { writeXlsx } from "./xlsx-tulis";
import { makeColumn, KC_DEFAULT } from "./kecermatan";

test("template contoh bisa dibaca ulang tanpa masalah (angka, kelompok, simbol)", () => {
  const rows = readXlsx(writeXlsx(kcTemplateSheets()));
  const r = parseKcRows(rows);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.skipped, []);
  assert.deepEqual(r.columns.map((c) => c.kind), ["ANGKA", "KELOMPOK", "SIMBOL"]);
  assert.deepEqual(r.columns[0].items.map((i) => i.answer), ["E", "B", "A"]);
  assert.equal(r.columns[2].items[0].answer, "C");
});

test("soal acak yang diunduh lalu diunggah ulang hasilnya sama", () => {
  const cols = Array.from({ length: 3 }, (_, k) => makeColumn(99, KC_DEFAULT, k));
  const r = parseKcRows(kcRows(cols));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.skipped, []);
  assert.deepEqual(r.columns.map((c) => c.items), cols.map((c) => c.items));
});

test("kesalahan dilaporkan dengan nomor baris", () => {
  const r = parseKcRows([
    ["Kolom", "Kunci A", "Kunci B", "Kunci C", "Kunci D", "Kunci E", "Soal", "Jawaban"],
    ["1", "1", "2", "3", "4", "5", "1234", ""],
    ["", "", "", "", "", "", "1239", ""],
    ["", "", "", "", "", "", "123", ""],
    ["", "", "", "", "", "", "9999", "b"],
    ["2", "", "", "", "", "", "1234", ""],
  ]);
  assert.equal(r.columns.length, 1);
  assert.deepEqual(r.columns[0].items.map((i) => i.answer), ["E", "B"]);
  assert.equal(r.skipped.length, 2);
  assert.match(r.skipped[0], /baris 3.*"9" tidak ada di kunci/);
  assert.match(r.errors.join(), /Kolom 2: isi kunci/);
});
