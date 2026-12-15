import { requireRole } from "@/lib/auth";
import { STUDENT_TEMPLATE_HEADER } from "@/lib/siswa-baru";
import { writeXlsx } from "@/lib/xlsx-tulis";

// Template impor siswa (.xlsx): lembar "Siswa" (isi mulai baris 2) dan lembar "Petunjuk".
export async function GET() {
  await requireRole("ADMIN");
  const xlsx = writeXlsx([
    {
      name: "Siswa",
      rows: [
        STUDENT_TEMPLATE_HEADER,
        ["Contoh Budi Santoso (hapus baris ini)", "081234567890", "budi@contoh.com", "2007-08-17", "", "", ""],
        ["Contoh Ani Lestari (hapus baris ini)", "081298765432", "", "14/05/2011", "Sri Lestari", "081311112222", "ibu"],
      ],
      widths: [32, 16, 26, 24, 34, 30, 22],
      freezeHeader: true,
    },
    {
      name: "Petunjuk",
      boldHeader: true,
      widths: [110],
      rows: [
        ["Cara mengisi template siswa Mentor AI"],
        ["1. Satu baris = satu siswa. Jangan ubah urutan kolom di baris 1. Hapus baris contoh."],
        ["2. Nomor HP wajib dan dipakai siswa untuk masuk. Boleh 08..., +62..., atau 62..."],
        ["3. Tanggal lahir wajib: 2009-05-14 atau 14/05/2009."],
        ["4. Siswa di bawah 18 tahun: nama dan HP orang tua/wali wajib diisi (UU PDP)."],
        ["5. Isi data seperlunya saja. Jangan menambah kolom NIK, alamat, agama, atau data kesehatan."],
        ["6. Maksimal 300 siswa per file. Nomor HP/email yang sudah terdaftar akan dilewati."],
        ["7. Setelah impor, sistem menampilkan sandi awal tiap siswa SEKALI. Unduh/simpan, lalu kirim ke siswa."],
        ["8. Siswa wajib membuat sandi baru saat pertama masuk."],
      ],
    },
  ]);
  return new Response(new Uint8Array(xlsx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template-siswa-mentor-ai.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
