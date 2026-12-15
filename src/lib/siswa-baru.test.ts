import { test } from "node:test";
import assert from "node:assert/strict";
import { generateInitialPassword, parseBirthDate, parseStudentRows, slugify, STUDENT_TEMPLATE_HEADER } from "./siswa-baru";

const NOW = new Date("2026-12-15T04:00:00Z");
const H = STUDENT_TEMPLATE_HEADER;

test("sandi awal: format mudah dibaca dan memenuhi aturan sandi (huruf + angka, >= 8)", () => {
  for (let i = 0; i < 50; i++) {
    const p = generateInitialPassword();
    assert.match(p, /^[a-z]{4}-[2-9]{4}-[a-z]{3}$/);
    assert.doesNotMatch(p, /[01oli]/);
  }
});

test("tanggal lahir: berbagai format", () => {
  const iso = (d: Date | null) => d?.toISOString().slice(0, 10);
  assert.equal(iso(parseBirthDate("2009-05-14")), "2009-05-14");
  assert.equal(iso(parseBirthDate("14/05/2009")), "2009-05-14");
  assert.equal(iso(parseBirthDate("4-5-2009")), "2009-05-04");
  assert.equal(iso(parseBirthDate("39947")), "2009-05-14");
  assert.equal(parseBirthDate("31/02/2009"), null);
  assert.equal(parseBirthDate("kemarin"), null);
});

test("impor: dewasa tanpa wali, anak wajib wali, duplikat & kesalahan dilaporkan per baris", () => {
  const r = parseStudentRows(
    [
      H,
      ["Budi Santoso", "0812 3456 7890", "Budi@Mail.com", "2000-01-01", "", "", ""],
      ["Ani", "081298765432", "", "14/05/2010", "Ibu Ani", "081311112222", "ibu"],
      ["", "", "", "", "", "", ""],
      ["Citra", "081298765432", "", "2001-01-01"],
      ["Dodi", "081277778888", "", "2011-02-02"],
      ["Eka", "123", "bukan-email", "besok"],
    ],
    NOW,
  );
  assert.equal(r.drafts.length, 2);
  assert.deepEqual(
    r.drafts.map((d) => [d.row, d.phone, d.email, d.minor, d.guardian?.phone ?? null]),
    [
      [2, "6281234567890", "budi@mail.com", false, null],
      [3, "6281298765432", null, true, "6281311112222"],
    ],
  );
  assert.ok(r.errors.some((e) => e.startsWith("Baris 5:") && e.includes("sama dengan baris 3")));
  assert.ok(r.errors.some((e) => e.startsWith("Baris 6:") && e.includes("orang tua")));
  assert.ok(r.errors.filter((e) => e.startsWith("Baris 7:")).length >= 3);
});

test("impor: file kosong", () => {
  assert.equal(parseStudentRows([H], NOW).errors.length, 1);
});

test("slug program", () => {
  assert.equal(slugify("SMA Taruna Nusantara"), "sma-taruna-nusantara");
  assert.equal(slugify("Kelas Dinas Pendidikan 2027!"), "kelas-dinas-pendidikan-2027");
  assert.equal(slugify("***"), "program");
});
