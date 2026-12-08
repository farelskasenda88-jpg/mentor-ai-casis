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

  // Warna halaman masuk mengikuti logo Rumah Binlat (gradasi merah-oranye-kuning di atas dasar gelap),
  // supaya siswa langsung tahu Mentor AI adalah merek Rumah Binlat. Logo Mentor AI tetap sama.
  return (
    <div className="relative min-h-dvh overflow-hidden bg-rb-ink text-white">
      <div className="bg-binlat h-1.5" aria-hidden="true" />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-30"
        style={{ background: "radial-gradient(60% 100% at 50% 0%, #ff6500 0%, transparent 70%)" }}
        aria-hidden="true"
      />
      <div className="relative mx-auto flex min-h-dvh max-w-sm flex-col gap-7 px-6 pb-8 pt-12">
        <div className="flex flex-col items-center gap-3.5 text-center">
          <div className="bg-binlat rounded-full p-1 shadow-[0_8px_30px_rgba(255,101,0,0.35)]">
            <Logo size={128} />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-extrabold tracking-wide">Mentor AI</h1>
            <p className="text-binlat text-xs font-extrabold tracking-[0.25em]">RUMAH BINLAT</p>
            <p className="text-sm text-[#c4c4c4]">Bimbingan persiapan seleksi bersama Rumah Binlat</p>
          </div>
        </div>
        {sandi === "baru" && (
          <Notice tone="ok">Kata sandi baru tersimpan. Silakan masuk dengan kata sandi baru.</Notice>
        )}
        <LoginForm />
        <div className="flex items-center gap-3 text-xs text-[#9a9a9a]">
          <div className="h-px grow bg-rb-600" />
          <span>belum punya akun?</span>
          <div className="h-px grow bg-rb-600" />
        </div>
        <Link
          href="/daftar"
          className="flex h-12 items-center justify-center rounded-xl border-2 border-rb-orange font-bold text-[#ff8a3d] hover:bg-rb-900"
        >
          Daftar sebagai siswa
        </Link>
        <p className="mt-auto text-center text-[11px] leading-relaxed text-[#9a9a9a]">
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
