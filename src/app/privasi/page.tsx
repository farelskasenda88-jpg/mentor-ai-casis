import type { Metadata } from "next";
import { Card, Logo, Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Kebijakan privasi" };

// DRAF: perlu ditinjau pihak hukum PT Rumah Binlat Indonesia sebelum aplikasi dipakai siswa sungguhan.
export default function PrivasiPage() {
  return (
    <div className="min-h-dvh">
      <header className="bg-navy-900 px-5 py-5 text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <Logo size={36} />
          <h1 className="text-lg font-extrabold">Kebijakan privasi Mentor AI</h1>
        </div>
      </header>
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-5 text-[15px] leading-relaxed">
        <Notice tone="warn">Draf. Isi akhir akan ditetapkan PT Rumah Binlat Indonesia.</Notice>
        <Card className="flex flex-col gap-3">
          <h2 className="font-bold">Data yang kami simpan</h2>
          <p>
            Nama, nomor HP, email (bila diisi), tanggal lahir, program yang diikuti, kehadiran, nilai kuis dan try
            out, serta hasil tes jasmani. Untuk siswa di bawah 18 tahun, kami juga menyimpan nama dan nomor HP orang
            tua/wali serta catatan persetujuannya.
          </p>
          <h2 className="font-bold">Untuk apa data dipakai</h2>
          <p>
            Hanya untuk keperluan bimbingan: mengatur jadwal dan materi, menilai kemajuan, dan menghubungi siswa atau
            wali. Data tidak dijual dan tidak dibagikan ke pihak lain tanpa izin, kecuali diwajibkan hukum.
          </p>
          <h2 className="font-bold">Siapa yang bisa melihat</h2>
          <p>
            Siswa melihat datanya sendiri. Wali melihat data anaknya. Pelatih melihat data siswa di kelas yang
            diajarnya. Admin Rumah Binlat mengelola seluruh data.
          </p>
          <h2 className="font-bold">Hak Anda</h2>
          <p>
            Anda dapat meminta salinan, perbaikan, atau penghapusan data, dan wali dapat menarik persetujuan kapan
            saja dari akun wali. Hubungi admin Rumah Binlat untuk permintaan tersebut.
          </p>
          <h2 className="font-bold">Keamanan</h2>
          <p>
            Kata sandi disimpan dalam bentuk acak (hash) yang tidak bisa dibaca siapa pun, termasuk admin. Koneksi ke
            aplikasi memakai HTTPS.
          </p>
        </Card>
      </main>
    </div>
  );
}
