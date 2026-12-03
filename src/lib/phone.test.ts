import { test } from "node:test";
import assert from "node:assert/strict";
import { formatPhone, maskPhone, normalizePhone } from "./phone";

test("menyeragamkan berbagai format nomor HP", () => {
  for (const v of ["0812-3456-7890", "+62 812 3456 7890", "6281234567890", "81234567890"]) {
    assert.equal(normalizePhone(v), "6281234567890");
  }
});

test("menolak nomor yang bukan HP Indonesia", () => {
  for (const v of ["", "abc", "0211234567", "0812", "+1 415 555 0100"]) {
    assert.equal(normalizePhone(v), null, v);
  }
});

test("format tampilan dan penyamaran", () => {
  assert.equal(formatPhone("6281234567890"), "0812-3456-7890");
  assert.equal(maskPhone("6281234567890"), "0812-****-7890");
});
