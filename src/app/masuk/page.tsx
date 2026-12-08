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

  // Halaman masuk berlatar putih dengan hiasan warna logo Rumah Binlat (merah, kuning, hitam, biru) tanpa gradasi,
  // mengikuti gaya postingan Instagram Rumah Binlat. Logo Mentor AI tetap sama.
  return (
    <div className="relative min-h-dvh overflow-hidden bg-white text-rb-black">
      {/* Hiasan sudut atas: bidang merah, kuning, dan hitam yang miring. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-44">
        <div className="absolute -left-10 -top-16 h-40 w-[70%] -skew-y-6 bg-rb-red" />
        <div className="absolute -left-10 top-[5.5rem] h-3 w-[55%] -skew-y-6 bg-rb-yellow" />
        <div className="absolute -right-8 -top-10 h-24 w-[40%] skew-y-6 bg-rb-black" />
        <div className="absolute -right-8 top-[3.6rem] h-2 w-[30%] skew-y-6 bg-rb-blue" />
      </div>
      <div className="relative mx-auto flex min-h-dvh max-w-sm flex-col gap-7 px-6 pb-24 pt-16">
        <div className="flex flex-col items-center gap-3.5 text-center">
          <div className="rounded-full bg-white p-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.18)] ring-4 ring-rb-yellow">
            <Logo size={128} />
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <h1 className="text-2xl font-extrabold tracking-wide">Mentor AI</h1>
            <p className="bg-rb-black px-3 py-0.5 text-xs font-extrabold tracking-[0.25em] text-rb-yellow">
              RUMAH BINLAT
            </p>
            <p className="text-sm text-[#555]">Bimbingan persiapan seleksi bersama Rumah Binlat</p>
          </div>
        </div>
        {sandi === "baru" && (
          <Notice tone="ok">Kata sandi baru tersimpan. Silakan masuk dengan kata sandi baru.</Notice>
        )}
        <LoginForm />
        <div className="flex items-center gap-3 text-xs text-[#777]">
          <div className="h-px grow bg-[#ddd]" />
          <span>belum punya akun?</span>
          <div className="h-px grow bg-[#ddd]" />
        </div>
        <Link
          href="/daftar"
          className="flex h-12 items-center justify-center rounded-xl border-2 border-rb-black bg-rb-yellow font-bold text-rb-black hover:brightness-95"
        >
          Daftar sebagai siswa
        </Link>
        <p className="mt-auto text-center text-[11px] leading-relaxed text-[#666]">
          Orang tua/wali masuk dengan nomor HP yang didaftarkan anak. Siswa di bawah 18 tahun membutuhkan
          persetujuan orang tua atau wali. Data dilindungi sesuai UU PDP.{" "}
          <Link href="/privasi" className="text-rb-blue underline">
            Kebijakan privasi
          </Link>
        </p>
      </div>
      {/* Hiasan bawah: garis hitam, kuning, dan merah. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0">
        <div className="h-1.5 bg-rb-yellow" />
        <div className="flex h-3">
          <div className="w-2/3 bg-rb-black" />
          <div className="w-1/3 bg-rb-red" />
        </div>
      </div>
    </div>
  );
}
