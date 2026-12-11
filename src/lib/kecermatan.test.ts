import { test } from "node:test";
import assert from "node:assert/strict";
import {
  KC_DEFAULT,
  asKcConfig,
  cleanColumn,
  colKey,
  currentColumn,
  keajeganOf,
  ketahananOf,
  kcLevel,
  gradeKecermatan,
  makeColumn,
  newSeed,
  type KcConfig,
} from "./kecermatan";
import { evaluatePsikogram } from "./psikogram";

const cfg: KcConfig = { ...KC_DEFAULT };

test("kolom dibuat sama persis dari seed yang sama", () => {
  assert.deepEqual(makeColumn(12345, cfg, 3), makeColumn(12345, cfg, 3));
  assert.notDeepEqual(makeColumn(12345, cfg, 3), makeColumn(12346, cfg, 3));
});

test("tiap soal: 4 karakter berbeda dari kunci, jawaban = karakter yang hilang", () => {
  for (let k = 0; k < cfg.kolom; k++) {
    const col = makeColumn(777, cfg, k);
    assert.equal(new Set(col.key).size, 5);
    assert.equal(col.items.length, cfg.butir);
    for (const it of col.items) {
      assert.equal(new Set(it.shown).size, 4);
      const missing = col.key.filter((ch) => !it.shown.includes(ch));
      assert.equal(missing.length, 1);
      assert.equal(col.key[["A", "B", "C", "D", "E"].indexOf(it.answer)], missing[0]);
    }
  }
});

test("campuran: angka, huruf, simbol bergantian", () => {
  assert.deepEqual([0, 1, 2, 3].map((k) => makeColumn(1, cfg, k).kind), ["ANGKA", "HURUF", "SIMBOL", "ANGKA"]);
  assert.ok(makeColumn(1, cfg, 2).key.every((x) => x.startsWith("s:")));
});

test("penilaian: semua benar dan stabil = 100", () => {
  const ans: Record<string, string> = {};
  for (let k = 0; k < cfg.kolom; k++) ans[colKey(k)] = makeColumn(99, cfg, k).items.map((i) => i.answer).join("");
  const r = gradeKecermatan(cfg, 99, ans);
  assert.equal(r.dijawab, 500);
  assert.equal(r.benar, 500);
  assert.equal(r.score, 100);
  const p = evaluatePsikogram(r.breakdown, "BINTARA");
  assert.ok(p);
  assert.deepEqual(p.rows.map((x) => x.category), ["B", "B", "B"]);
});

test("penilaian: jawaban salah mengurangi ketelitian, kosong = 0", () => {
  const col0 = makeColumn(5, cfg, 0);
  const wrong = col0.items.slice(0, 20).map((i) => (i.answer === "A" ? "B" : "A")).join("");
  const r = gradeKecermatan(cfg, 5, { k0: wrong });
  assert.equal(r.benar, 0);
  assert.equal(r.salah, 20);
  assert.equal(r.ketelitian, 0);
  assert.equal(gradeKecermatan(cfg, 5, {}).score, 0);
});

test("keajegan & ketahanan", () => {
  assert.equal(keajeganOf([30, 30, 30, 30]), 100);
  assert.ok(keajeganOf([40, 20, 40, 20]) < 40);
  assert.equal(keajeganOf([0, 0]), 0);
  assert.equal(ketahananOf([30, 30, 30, 30]), 100);
  assert.equal(ketahananOf([40, 40, 20, 20]), 50);
  assert.equal(ketahananOf([20, 20, 40, 40]), 100);
  assert.equal(kcLevel(81), "Sangat tinggi");
  assert.equal(kcLevel(20), "Sangat rendah");
});

test("jawaban kolom dibersihkan", () => {
  assert.equal(cleanColumn("abce", 50), "ABCE");
  assert.equal(cleanColumn("ABX", 50), null);
  assert.equal(cleanColumn("AAAA", 2), "AA");
});

test("konfigurasi & waktu", () => {
  assert.equal(asKcConfig(null), null);
  assert.deepEqual(asKcConfig({ jenis: "ANGKA", kolom: 999 }), { ...KC_DEFAULT, jenis: "ANGKA" });
  assert.equal(currentColumn(cfg, 0, 59_999), 0);
  assert.equal(currentColumn(cfg, 0, 60_000), 1);
  const s = newSeed();
  assert.ok(Number.isInteger(s) && s > 0 && s < 2 ** 31);
});
