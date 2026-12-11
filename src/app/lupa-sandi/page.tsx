import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { adminWhatsapp } from "@/lib/atur-sandi";
import { emailEnabled } from "@/lib/email";
import { EmailResetForm } from "@/app/sandi-forms";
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
  const email = emailEnabled();
  return (
    // Latar putih dan aksen warna Rumah Binlat, sama dengan halaman masuk.
    <div className="min-h-dvh bg-white text-rb-black">
      <div aria-hidden="true" className="h-2 bg-rb-red" />
      <div className="mx-auto flex min-h-dvh max-w-sm flex-col gap-6 px-6 pb-8 pt-12">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="rounded-full bg-white p-1 shadow-[0_6px_24px_rgba(0,0,0,0.18)] ring-4 ring-rb-yellow">
            <Logo size={88} />
          </div>
          <h1 className="text-2xl font-extrabold">Lupa kata sandi?</h1>
        </div>
        {email && (
          <Card className="flex flex-col gap-3 text-sm leading-relaxed text-ink">
            <h2 className="text-base font-bold">Cara cepat: lewat email</h2>
            <p>Tautan untuk membuat kata sandi baru dikirim otomatis ke email akun Anda.</p>
            <EmailResetForm />
          </Card>
        )}
        <Card className="flex flex-col gap-3 text-sm leading-relaxed text-ink">
          {email && <h2 className="text-base font-bold">Tidak punya email di akun? Lewat WhatsApp admin</h2>}
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            <li>Hubungi admin Rumah Binlat lewat WhatsApp dari nomor HP yang terdaftar di akun Anda.</li>
            <li>
              Admin mengirimkan <strong>tautan atur ulang kata sandi</strong> ke WhatsApp Anda.
            </li>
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
          <p className="text-center text-sm text-[#555]">Hubungi admin Rumah Binlat lewat WhatsApp kantor.</p>
        )}
        <Link
          href="/masuk"
          className="flex h-12 items-center justify-center rounded-xl border-2 border-rb-black font-bold text-rb-black hover:bg-[#f4f4f4]"
        >
          Kembali ke halaman masuk
        </Link>
      </div>
    </div>
  );
}
