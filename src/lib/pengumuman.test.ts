import { test } from "node:test";
import assert from "node:assert/strict";
import { fromLabel, parseSasaran } from "./pengumuman";

test("parseSasaran membaca semua, program, dan kelas", () => {
  assert.deepEqual(parseSasaran("semua"), { kind: "semua" });
  assert.deepEqual(parseSasaran("program:abc123"), { kind: "program", programId: "abc123" });
  assert.deepEqual(parseSasaran("kelas:cm1x_y-z"), { kind: "kelas", classGroupId: "cm1x_y-z" });
});

test("parseSasaran menolak nilai lain", () => {
  for (const v of ["", "kelas:", "guru:1", "program:a b", "SEMUA", "kelas:" + "x".repeat(65)]) {
    assert.equal(parseSasaran(v), null, v);
  }
});

test("fromLabel menyembunyikan Super Admin", () => {
  assert.equal(fromLabel("SUPERADMIN"), "Admin");
  assert.equal(fromLabel("ADMIN"), "Admin");
  assert.equal(fromLabel("PELATIH"), "Guru");
});
