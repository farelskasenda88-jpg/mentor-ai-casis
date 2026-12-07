import { test } from "node:test";
import assert from "node:assert/strict";
import { PSIKO_WEIGHTS, evaluatePsikogram, positionOf, wsCategory } from "./psikogram";

test("bobot tiap jenjang berjumlah 20", () => {
  for (const list of Object.values(PSIKO_WEIGHTS)) assert.equal(list.reduce((n, [, w]) => n + w, 0), 20);
});

test("kategori WS dan tabel posisi", () => {
  assert.equal(wsCategory(16), "B");
  assert.equal(wsCategory(11.5), "CB");
  assert.equal(wsCategory(8.5), "C");
  assert.equal(wsCategory(4), "K");
  assert.equal(wsCategory(3.9), "KS");
  assert.equal(positionOf(80), 85);
  assert.equal(positionOf(40), 61);
  assert.equal(positionOf(41), 61);
  assert.equal(positionOf(39), 60);
  assert.equal(positionOf(0), 39);
  assert.equal(positionOf(-5000), 1);
});

test("psikogram Bintara lengkap: semua Cukup = 40 -> posisi 61 -> MS", () => {
  const b = Object.fromEntries(PSIKO_WEIGHTS.BINTARA.map(([a]) => [a, { got: 10, max: 20, correct: 0, total: 5 }]));
  const r = evaluatePsikogram(b, "BINTARA")!;
  assert.equal(r.rows.every((x) => x.ws === 10 && x.category === "C"), true);
  assert.equal(r.total, 40);
  assert.equal(r.position, 61);
  assert.equal(r.ms, true);
  assert.equal(r.partial, false);
});

test("satu aspek KS = TMS; aspek tidak lengkap = perkiraan", () => {
  const b = {
    "berpikir logis": { got: 1, max: 20, correct: 1, total: 20 },
    "Berpikir Praktis": { got: 20, max: 20, correct: 20, total: 20 },
  };
  const r = evaluatePsikogram(b, "BINTARA")!;
  assert.equal(r.rows.length, 2);
  assert.equal(r.partial, true);
  assert.equal(r.ms, false);
  assert.equal(evaluatePsikogram(b, null), null);
});
