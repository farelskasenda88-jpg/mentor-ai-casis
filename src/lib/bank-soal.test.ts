import { test } from "node:test";
import assert from "node:assert/strict";
import { fingerprint, typeFromCell, imageKey, parseAnswerLabels, parseQuestionRows, referencedImages } from "./bank-soal";

const HEADER = [
  "JenisGuruID",
  "Tipe (1=PG,2=Essay,3=PG Kompleks)",
  "Pertanyaan",
  "NamaFileGambar",
  "Opsi A",
  "Gambar A",
  "Opsi B",
  "Gambar B",
  "Opsi C",
  "Gambar C",
  "Opsi D",
  "Gambar D",
  "Opsi E",
  "Gambar E",
  "Jawaban",
  "Pembahasan",
  "Bobot",
];

test("parseAnswerLabels", () => {
  assert.deepEqual(parseAnswerLabels("C"), ["C"]);
  assert.deepEqual(parseAnswerLabels("A dan C"), ["A", "C"]);
  assert.deepEqual(parseAnswerLabels("c, a"), ["A", "C"]);
  assert.deepEqual(parseAnswerLabels("BD"), ["B", "D"]);
  assert.deepEqual(parseAnswerLabels("Tidak Setuju"), []);
});

test("imageKey: tanpa ekstensi dan huruf besar/kecil", () => {
  assert.equal(imageKey("Soal1.JPG"), "soal1");
  assert.equal(imageKey("49"), "49");
  assert.equal(imageKey("folder/100A.png"), "100a");
});

test("template lama Mentor AI: PG, essay, PG kompleks, panduan ID diabaikan", () => {
  const rows = [
    HEADER,
    ["1", "1", "Berapa hasil 2+2?", "soal1.jpg", "Dua", "", "Tiga", "", "Empat", "optC.jpg", "Lima", "", "Enam", "", "C", "Penjumlahan", "1"],
    ["1", "2", "Jelaskan proses fotosintesis!", "", "", "", "", "", "", "", "", "", "", "", "Proses...", "Tumbuhan...", "5"],
    ["1", "3", "Pilih dua sinonim", "", "Marah", "", "Murka", "", "Senang", "", "Riang", "", "Sedih", "", "A dan B", "", ""],
    ["=== ID REFERENCE GUIDE ==="],
    ["1", "PSIKOTES"],
  ];
  const r = parseQuestionRows(rows);
  assert.ok(r.ok);
  assert.equal(r.drafts.length, 3);
  const [pg, essay, komp] = r.drafts;
  assert.equal(pg.type, "PG");
  assert.equal(pg.answer, "C");
  assert.equal(pg.image, "soal1.jpg");
  assert.equal(pg.options[2].image, "optC.jpg");
  assert.equal(pg.options.length, 5);
  assert.equal(essay.type, "ESSAY");
  assert.equal(essay.weight, 5);
  assert.deepEqual(essay.options, []);
  assert.equal(komp.type, "PG_KOMPLEKS");
  assert.equal(komp.answer, "A,B");
  assert.equal(komp.weight, 1);
  assert.deepEqual(referencedImages(r.drafts).sort(), ["optC.jpg", "soal1.jpg"]);
});

test("varian baru dengan Poin A–E dan LinkVideo", () => {
  const header = ["BankSoalID", "JenisGuruID", "Tipe (1=PG,2=Essay,3=PG Kompleks,4=Poin Berurutan)", "Pertanyaan", "NamaFileGambar",
    "Opsi A", "Gambar A", "Opsi B", "Gambar B", "Opsi C", "Gambar C", "Opsi D", "Gambar D", "Opsi E", "Gambar E",
    "Jawaban", "Pembahasan", "LinkVideo", "Bobot", "Poin A", "Poin B", "Poin C", "Poin D", "Poin E "];
  const row = ["", "8", "4", "Saya suka bekerja dalam tim", "", "SS", "", "S", "", "R", "", "TS", "", "STS", "", "", "",
    "https://youtu.be/abcdefghijk", "", "5", "4", "3", "2", "1"];
  const r = parseQuestionRows([header, row]);
  assert.ok(r.ok);
  assert.equal(r.drafts[0].type, "POIN");
  assert.equal(r.drafts[0].legacyCategoryId, 8);
  assert.equal(r.drafts[0].options[0].points, 5);
  assert.equal(r.drafts[0].videoUrl, "https://youtu.be/abcdefghijk");
});

test("format lama: Soal, Pilihan A..E, Jawaban (A,B,C,D,E)", () => {
  const r = parseQuestionRows([
    ["Soal", "Pilihan A", "Pilihan B", "Pilihan C", "Pilihan D", "Pilihan E", "Jawaban (A,B,C,D,E)", "Pembahasan"],
    ["Dampak =", "tampak", "Sehingga", "Kecuali", "Akibat", "Hasil", "D", "DAMPAK = AKIBAT"],
  ]);
  assert.ok(r.ok);
  assert.equal(r.drafts[0].answer, "D");
  assert.equal(r.drafts[0].explanation, "DAMPAK = AKIBAT");
});

test("kesalahan dilaporkan per baris, soal tidak diimpor setengah-setengah", () => {
  const r = parseQuestionRows([
    HEADER,
    ["1", "1", "Tanpa kunci", "", "a", "", "b", "", "", "", "", "", "", "", "", "", ""],
    ["1", "1", "Kunci ke opsi kosong", "", "a", "", "b", "", "", "", "", "", "", "", "E", "", ""],
  ]);
  assert.equal(r.ok, false);
  assert.ok(!r.ok && r.errors[0].startsWith("Baris 2"));
  assert.ok(!r.ok && r.errors[1].startsWith("Baris 3"));
});

test("judul kolom tidak dikenali", () => {
  const r = parseQuestionRows([["nama", "alamat"], ["x", "y"]]);
  assert.equal(r.ok, false);
});

test("fingerprint stabil terhadap spasi & huruf besar, beda per kategori", () => {
  const a = { text: "Berapa  2+2?", options: [{ label: "A" as const, text: "Empat" }] };
  const b = { text: "berapa 2+2?", options: [{ label: "A" as const, text: "empat " }] };
  assert.equal(fingerprint(a, "Numerik"), fingerprint(b, "numerik"));
  assert.notEqual(fingerprint(a, "Numerik"), fingerprint(a, "Verbal"));
});

test("kolom bergeser: kunci berupa teks opsi, huruf di kolom gambar diabaikan", () => {
  const r = parseQuestionRows([
    HEADER,
    ["1", "1", "Melanggar aturan lebih tercela", "", "Sangat Setuju ", "", "Setuju ", "", "Tidak Setuju ", "", "Sangat Tidak Setuju ", "", "Ragu-ragu ", "C", "Tidak Setuju", "", ""],
  ]);
  assert.ok(r.ok);
  assert.equal(r.drafts[0].answer, "C");
  assert.equal(r.drafts[0].options[4].image, null);
  assert.deepEqual(referencedImages(r.drafts), []);
});

test("baris bergeser satu kolom (template Tes Komputer): kunci dari kolom gambar", () => {
  const row = ["13", "1", "Langkah pertama menyisipkan audio ke Word?", "", "Insert → Media", "", "Home → Paste", "", "File → Open", "", "View", "", "References", "A", "Pilih menu Insert lalu grup Media.", "catatan lain", "1"];
  const r = parseQuestionRows([HEADER, row]);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.drafts[0].answer, "A");
  assert.equal(r.drafts[0].explanation, "Pilih menu Insert lalu grup Media.");
  assert.equal(r.drafts[0].options.length, 5);
  assert.equal(r.warnings.length, 1);
});

test("baris bergeser: pembahasan yang memuat huruf opsi tidak dianggap kunci", () => {
  const row = ["13", "1", "Shortcut untuk Replace?", "", "Ctrl+B", "", "Ctrl+I", "", "Ctrl+U", "", "Ctrl+F", "", "Ctrl+H", "E", "B = Bold, H = Replace.", "", "1"];
  const r = parseQuestionRows([HEADER, row]);
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.drafts[0].answer, "E");
});

test("Tipe boleh angka atau kata", () => {
  assert.equal(typeFromCell(""), 1);
  assert.equal(typeFromCell("4"), 4);
  assert.equal(typeFromCell("Poin tiap pilihan"), 4);
  assert.equal(typeFromCell("Essay"), 2);
  assert.equal(typeFromCell("PG Kompleks"), 3);
});

test("Poin kosong di soal berpoin dianggap 0", () => {
  const header = ["Tipe", "Pertanyaan", "Opsi A", "Poin A", "Opsi B", "Poin B", "Opsi C", "Poin C", "Jawaban"];
  const r = parseQuestionRows([
    header,
    ["1", "Kepribadian", "Ya", "4", "Tidak", "1", "Ragu", "", ""],
  ]);
  assert.ok(r.ok);
  assert.equal(r.drafts[0].type, "POIN");
  assert.equal(r.drafts[0].options[2].points, 0);
  assert.ok(r.warnings.some((w) => w.includes("dianggap 0")));
});
