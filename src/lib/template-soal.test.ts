import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuestionRows } from "./bank-soal";
import { templateSheets } from "./template-soal";
import { readXlsx } from "./xlsx";
import { columnName, writeXlsx } from "./xlsx-tulis";

test("columnName", () => {
  assert.equal(columnName(0), "A");
  assert.equal(columnName(25), "Z");
  assert.equal(columnName(26), "AA");
});

test("template Excel bisa dibaca ulang dan diimpor tanpa kesalahan", () => {
  const rows = readXlsx(writeXlsx(templateSheets()));
  const r = parseQuestionRows(rows);
  assert.ok(r.ok, r.ok ? "" : r.errors.join("\n"));
  assert.deepEqual(
    r.drafts.map((d) => d.type),
    ["PG", "PG_KOMPLEKS", "POIN", "POIN", "ESSAY"],
  );
  assert.deepEqual(r.drafts[2].options.map((o) => o.points), [2, 4, 1, 3]);
  assert.deepEqual(r.drafts[3].options.map((o) => o.points), [5, 4, 3, 2, 1]);
});
