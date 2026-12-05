import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, parseSyllabusCsv, toSyllabusCsv } from "./silabus";

test("CSV dengan tanda kutip, koma di dalam sel, dan titik koma (Excel Indonesia)", () => {
  assert.deepEqual(parseCsv('a,b\n"x, y","say ""hi"""\n'), [
    ["a", "b"],
    ["x, y", 'say "hi"'],
  ]);
  assert.deepEqual(parseCsv("a;b\r\n1;2"), [
    ["a", "b"],
    ["1", "2"],
  ]);
});

test("silabus: baris valid dibaca, pertemuan 0 dilewati", () => {
  const r = parseSyllabusCsv(
    "Bulan,Bidang,Jenis,Modul,Materi,Pertemuan\n1,Akademik,Materi,Kelas C,Matematika,6\n1,Psikotes,Try out,Kelas C,TO,1\n1,Jasmani,Materi,Kelas C,Renang,0\n",
  );
  assert.ok(r.ok);
  assert.equal(r.rows.length, 2);
  assert.equal(r.rows[1].kind, "TRYOUT");
  assert.equal(r.rows[1].position, 2);
});

test("silabus: kesalahan dilaporkan per baris", () => {
  const r = parseSyllabusCsv("bulan,bidang,jenis,modul,materi,pertemuan\n0,Musik,Materi,X,Y,2\n");
  assert.ok(!r.ok);
  assert.match(r.errors[0], /Baris 2: bulan harus 1–12, bidang harus/);
  const r2 = parseSyllabusCsv("bulan,bidang\n1,Akademik\n");
  assert.ok(!r2.ok);
  assert.match(r2.errors[0], /Kolom wajib tidak ada/);
});

test("ekspor lalu impor kembali menghasilkan data yang sama", () => {
  const r = parseSyllabusCsv(
    'bulan,bidang,jenis,modul,materi,sub_materi,pertemuan\n2,Akademik,Materi,Modul 1,"Numerik: FPB, KPK",Venn,3\n',
  );
  assert.ok(r.ok);
  const again = parseSyllabusCsv(toSyllabusCsv(r.rows));
  assert.ok(again.ok);
  assert.deepEqual(again.rows, r.rows);
});
