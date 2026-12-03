import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { findInvite } from "@/lib/consent";
import { ageOn } from "@/lib/date";
import { Card, Logo, Notice } from "@/components/ui";
import { ConsentForm } from "./consent-form";

export const metadata: Metadata = { title: "Persetujuan orang tua / wali", robots: { index: false } };

export default async function PersetujuanPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await findInvite(token);
  const hasAccount = link
    ? Boolean(await db.user.findFirst({ where: { phone: link.guardianPhone, role: "WALI" }, select: { id: true } }))
    : false;

  return (
    <div className="min-h-dvh">
      <header className="bg-navy-900 px-5 pb-5 pt-5 text-white">
        <div className="mx-auto flex max-w-xl flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <Logo size={36} />
            <span className="font-bold">Mentor AI</span>
          </div>
          <h1 className="mt-2 text-xl font-extrabold">Persetujuan orang tua / wali</h1>
          <p className="text-sm leading-relaxed text-[#b8c2d6]">
            Anak Anda mendaftar dan berusia di bawah 18 tahun. Akun baru aktif setelah Anda menyetujui.
          </p>
        </div>
      </header>
      <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-5">
        {!link ? (
          <>
            <Notice tone="warn">
              Tautan ini sudah tidak berlaku atau sudah dipakai. Minta anak Anda membuat tautan baru dari akunnya,
              atau hubungi admin Rumah Binlat.
            </Notice>
            <Link href="/masuk" className="text-center text-sm font-semibold text-brand-600 underline">
              Ke halaman masuk
            </Link>
          </>
        ) : (
          <>
            <Card className="grid grid-cols-2 gap-3 text-sm">
              <h2 className="col-span-2 text-xs font-bold tracking-wide text-muted">DATA PENDAFTARAN</h2>
              <div className="flex flex-col">
                <span className="text-muted">Nama siswa</span>
                <strong>{link.student.name}</strong>
              </div>
              <div className="flex flex-col">
                <span className="text-muted">Usia</span>
                <strong>{link.student.birthDate ? `${ageOn(link.student.birthDate)} tahun` : "-"}</strong>
              </div>
              <div className="col-span-2 flex flex-col">
                <span className="text-muted">Program</span>
                <strong>{link.student.enrollments.map((e) => e.program.name).join(", ") || "-"}</strong>
              </div>
              <div className="col-span-2 flex flex-col">
                <span className="text-muted">Wali yang didaftarkan</span>
                <strong>{link.guardianName}</strong>
              </div>
            </Card>
            <ConsentForm token={token} hasAccount={hasAccount} />
          </>
        )}
      </main>
    </div>
  );
}
