import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { adminWhatsapp } from "@/lib/atur-sandi";
import { Card, Logo } from "@/components/ui";

export const metadata: Metadata = { title: "Lupa kata sandi" };

const WA_TEXT =
  "Halo admin Mentor AI Rumah Binlat, saya lupa kata sandi akun saya. Nama: ... Nomor HP akun: ... Mohon dikirimkan tautan atur ulang kata sandi.";

// Halaman publik tanpa data pribadi.
export default async function LupaSandiPage() {
  // Nomor WA admin dibaca dari ADMIN_WHATSAPP saat aplikasi berjalan (bukan saat build Docker),
  // jadi halaman ini tidak boleh dibuat statis.
  await connection();
  const wa = adminWhatsapp();
  return (
    <div className="min-h-dvh bg-navy-900 text-white">
      <div className="mx-auto flex min-h-dvh max-w-sm flex-col gap-6 px-6 pb-8 pt-14">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo size={88} />
          <h1 className="text-2xl font-extrabold">Lupa kata sandi?</h1>
        </div>
        <Card className="flex flex-col gap-3 text-sm leading-relaxed text-ink">
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            <li>Hubungi admin Rumah Binlat lewat WhatsApp dari nomor HP yang terdaftar di akun Anda.</li>
            <li>Admin mengirimkan <strong>tautan atur ulang kata sandi</strong> ke WhatsApp Anda.</li>
            <li>Buka tautan itu dan buat kata sandi baru. Tautan berlaku 24 jam dan hanya bisa dipakai sekali.</li>
          </ol>
          <p className="text-xs text-muted">
            Orang tua/wali: hubungi admin dengan nomor HP yang didaftarkan anak. Jangan pernah membagikan kata
            sandi atau tautan atur ulang kepada siapa pun, termasuk yang mengaku petugas.
          </p>
        </Card>
        {wa ? (
          <a
            href={`https://wa.me/${wa}?text=${encodeURIComponent(WA_TEXT)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-12 items-center justify-center rounded-xl bg-[#1f9d55] font-bold text-white"
          >
            Hubungi admin lewat WhatsApp
          </a>
        ) : (
          <p className="text-center text-sm text-[#b8c2d6]">Hubungi admin Rumah Binlat lewat WhatsApp kantor.</p>
        )}
        <Link
          href="/masuk"
          className="flex h-12 items-center justify-center rounded-xl border border-gold-400 font-bold text-gold-400 hover:bg-navy-800"
        >
          Kembali ke halaman masuk
        </Link>
      </div>
    </div>
  );
}
