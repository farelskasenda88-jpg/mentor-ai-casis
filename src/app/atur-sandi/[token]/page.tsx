import type { Metadata } from "next";
import Link from "next/link";
import { findPasswordReset } from "@/lib/atur-sandi";
import { Card, Logo, Notice } from "@/components/ui";
import { ResetPasswordForm } from "@/app/sandi-forms";

export const metadata: Metadata = { title: "Buat kata sandi baru", robots: { index: false } };

// Halaman publik: hak akses ditentukan oleh token sekali pakai di URL, bukan oleh sesi login.
export default async function AturSandiPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const reset = await findPasswordReset(token);

  return (
    <div className="min-h-dvh">
      <header className="bg-navy-900 px-5 pb-5 pt-5 text-white">
        <div className="mx-auto flex max-w-md flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <Logo size={36} />
            <span className="font-bold">Mentor AI</span>
          </div>
          <h1 className="mt-2 text-xl font-extrabold">Buat kata sandi baru</h1>
        </div>
      </header>
      <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-5">
        {!reset ? (
          <Notice tone="warn">
            Tautan ini sudah tidak berlaku atau sudah dipakai. Minta tautan baru ke admin Rumah Binlat.
          </Notice>
        ) : (
          <Card className="flex flex-col gap-4">
            <p className="text-sm leading-relaxed">
              Halo <strong>{reset.user.name}</strong>, silakan buat kata sandi baru. Setelah disimpan, Anda
              masuk lagi dengan kata sandi baru ini.
            </p>
            <ResetPasswordForm token={token} />
          </Card>
        )}
        <Link href="/masuk" className="text-center text-sm font-semibold text-brand-600 underline">
          Ke halaman masuk
        </Link>
      </main>
    </div>
  );
}
