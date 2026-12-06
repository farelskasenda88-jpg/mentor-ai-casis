import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, homePathFor } from "@/lib/auth";
import { Logo, Notice } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk" };

export default async function MasukPage({ searchParams }: { searchParams: Promise<{ sandi?: string }> }) {
  const { sandi } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user));

  return (
    <div className="min-h-dvh bg-navy-900 text-white">
      <div className="mx-auto flex min-h-dvh max-w-sm flex-col gap-7 px-6 pb-8 pt-14">
        <div className="flex flex-col items-center gap-3.5 text-center">
          <Logo size={128} />
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-extrabold tracking-wide">Mentor AI</h1>
            <p className="text-sm text-[#b8c2d6]">Bimbingan persiapan seleksi bersama Rumah Binlat</p>
          </div>
        </div>
        {sandi === "baru" && (
          <Notice tone="ok">Kata sandi baru tersimpan. Silakan masuk dengan kata sandi baru.</Notice>
        )}
        <LoginForm />
        <div className="flex items-center gap-3 text-xs text-[#8a96ad]">
          <div className="h-px grow bg-navy-600" />
          <span>belum punya akun?</span>
          <div className="h-px grow bg-navy-600" />
        </div>
        <Link
          href="/daftar"
          className="flex h-12 items-center justify-center rounded-xl border border-gold-400 font-bold text-gold-400 hover:bg-navy-800"
        >
          Daftar sebagai siswa
        </Link>
        <p className="mt-auto text-center text-[11px] leading-relaxed text-[#8a96ad]">
          Orang tua/wali masuk dengan nomor HP yang didaftarkan anak. Siswa di bawah 18 tahun membutuhkan
          persetujuan orang tua atau wali. Data dilindungi sesuai UU PDP.{" "}
          <Link href="/privasi" className="underline">
            Kebijakan privasi
          </Link>
        </p>
      </div>
    </div>
  );
}
