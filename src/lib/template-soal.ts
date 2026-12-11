// Isi template Excel bank soal yang bisa diunduh guru/admin.
// Lembar 1 "Soal" = yang dibaca saat impor; lembar 2 "Petunjuk" = penjelasan untuk guru.
// Kolom tetap cocok dengan template lama Mentor AI (urutan kolom bebas).

import type { SheetSpec } from "./xlsx-tulis";

export const TIPE_HEADER = "Tipe (1=PG, 2=Essay, 3=PG Kompleks, 4=Poin tiap pilihan)";

const HEADER = [
  TIPE_HEADER,
  "Pertanyaan",
  "NamaFileGambar",
  "Opsi A",
  "Poin A",
  "Gambar A",
  "Opsi B",
  "Poin B",
  "Gambar B",
  "Opsi C",
  "Poin C",
  "Gambar C",
  "Opsi D",
  "Poin D",
  "Gambar D",
  "Opsi E",
  "Poin E",
  "Gambar E",
  "Jawaban",
  "Pembahasan",
  "LinkVideo",
  "Bobot",
  "JenisGuruID",
];

/** Satu baris contoh: isi opsi [teks, poin] A–E. */
function row(
  tipe: string,
  pertanyaan: string,
  opsi: [string, string][],
  jawaban: string,
  pembahasan: string,
  bobot = "",
  gambar = "",
): string[] {
  const cells: string[] = [tipe, pertanyaan, gambar];
  for (let i = 0; i < 5; i++) cells.push(opsi[i]?.[0] ?? "", opsi[i]?.[1] ?? "", "");
  cells.push(jawaban, pembahasan, "", bobot, "");
  return cells;
}

export const TEMPLATE_ROWS: string[][] = [
  HEADER,
  row("1", "Berapa hasil 2 + 2?", [["Dua", ""], ["Tiga", ""], ["Empat", ""], ["Lima", ""], ["Enam", ""]], "C", "2 + 2 = 4", "1"),
  row(
    "3",
    "Pilihlah DUA kata yang bermakna sama.",
    [["Marah", ""], ["Murka", ""], ["Senang", ""], ["Riang", ""], ["Sedih", ""]],
    "A dan B",
    "Marah = murka. Siswa harus mencentang keduanya.",
    "1",
  ),
  row(
    "4",
    "Teman satu regu Anda sering terlambat apel pagi sehingga regu Anda ditegur. Apa yang Anda lakukan?",
    [
      ["Menegurnya di depan teman-teman lain", "2"],
      ["Mengajaknya bicara berdua dan menanyakan penyebabnya", "4"],
      ["Membiarkannya karena bukan urusan saya", "1"],
      ["Melaporkannya kepada pelatih", "3"],
    ],
    "",
    "Pilihan B paling menunjukkan kerja sama dan kepedulian.",
  ),
  row(
    "4",
    "Saya senang bekerja dalam tim.",
    [["Sangat setuju", "5"], ["Setuju", "4"], ["Ragu-ragu", "3"], ["Tidak setuju", "2"], ["Sangat tidak setuju", "1"]],
    "",
    "",
  ),
  row("2", "Jelaskan mengapa disiplin penting bagi anggota Polri.", [], "Contoh jawaban: disiplin menjaga kepercayaan masyarakat…", "", "5"),
];

const PETUNJUK: string[][] = [
  ["Kolom", "Cara mengisi"],
  ["Tipe", "Pilih cara penilaian soal (boleh angka atau kata):"],
  ["", "1 = Pilihan ganda, satu jawaban benar. Tulis hurufnya di kolom Jawaban, mis. C."],
  ["", "3 = PG kompleks, jawaban benar lebih dari satu dan siswa harus mencentang semuanya. Tulis di Jawaban, mis. A dan B."],
  ["", "4 = Poin tiap pilihan, tidak ada jawaban salah (kepribadian, TKP). Isi angka di kolom Poin A–E, kolom Jawaban dikosongkan."],
  ["", "2 = Essay, dinilai guru. Kolom Jawaban boleh berisi contoh jawaban."],
  ["Pertanyaan", "Teks soal (wajib)."],
  ["Opsi A–E", "Teks pilihan jawaban. A dan B wajib, C–E boleh kosong."],
  ["Poin A–E", "Hanya untuk Tipe 4. Angka 0–100, mis. 4-3-2-1 untuk kepribadian atau 5-4-3-2-1 untuk TKP. Soal dengan beberapa jawaban yang sama-sama benar (siswa cukup memilih salah satu) juga bisa: beri poin 1 pada yang benar dan 0 pada yang salah. Bila kolom Poin terisi, soal otomatis dianggap Tipe 4."],
  ["Jawaban", "Untuk Tipe 1 dan 3: huruf jawaban benar (A–E). Lebih dari satu: A dan C."],
  ["Bobot", "Nilai bila benar (Tipe 1 dan 3). Biasanya 1; untuk TWK dan TIU SKD isi 5. Kosong = 1."],
  ["NamaFileGambar, Gambar A–E", "Boleh kosong. Bila diisi nama file (mis. soal1.jpg), unggah gambarnya bersama file Excel ini."],
  ["Pembahasan, LinkVideo", "Boleh kosong. Tampil ke siswa setelah ujian."],
  ["JenisGuruID", "Boleh kosong. Kategori soal bisa dipilih di halaman impor."],
  ["", ""],
  ["Catatan", "Hapus baris contoh sebelum mengimpor. Impor ulang file yang sama = soal lama diperbarui, tidak dobel."],
];

export function templateSheets(): SheetSpec[] {
  return [
    {
      name: "Soal",
      rows: TEMPLATE_ROWS,
      freezeHeader: true,
      widths: [18, 50, 14, ...Array.from({ length: 5 }, () => [24, 7, 10]).flat(), 12, 36, 14, 8, 12],
    },
    { name: "Petunjuk", rows: PETUNJUK, widths: [26, 110] },
  ];
}
