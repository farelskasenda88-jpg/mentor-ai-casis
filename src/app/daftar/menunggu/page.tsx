import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser, homePathFor } from "@/lib/auth";
import { maskPhone } from "@/lib/phone";
import { adminWhatsapp } from "@/lib/atur-sandi";
import { AppShell } from "@/components/app-shell";
import { Card, Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Menunggu persetujuan orang tua" };

export default async function MenungguPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  if (user.role !== "SISWA" || user.status !== "MENUNGGU_PERSETUJUAN_WALI") redirect(homePathFor(user));

  const link = await db.guardianLink.findFirst({
    where: { studentId: user.id },
    orderBy: { createdAt: "desc" },
    select: { guardianName: true, guardianPhone: true, status: true },
  });
  const wa = adminWhatsapp();

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-extrabold">Tinggal satu langkah lagi</h1>
      <p className="text-sm leading-relaxed text-muted">
        Karena usiamu di bawah 18 tahun, tim Rumah Binlat akan menghubungi orang tua atau walimu lewat WhatsApp untuk
        meminta persetujuan. Akunmu aktif otomatis setelah mereka setuju. Beri tahu orang tuamu supaya membalas pesan
        dari kami.
      </p>
      {link?.status === "DITOLAK" && (
        <Notice tone="danger">
          Orang tua/wali tidak menyetujui pendaftaran. Bicarakan dulu dengan mereka, lalu hubungi admin Rumah Binlat bila
          ingin mendaftar ulang.
        </Notice>
      )}
      {link && link.status !== "DITOLAK" && (
        <Card className="flex flex-col gap-1 text-sm">
          <span className="text-muted">Kami akan menghubungi</span>
          <strong>
            {link.guardianName} · {maskPhone(link.guardianPhone)}
          </strong>
        </Card>
      )}
      {wa && (
        <a
          href={`https://wa.me/${wa}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-12 items-center justify-center rounded-xl bg-[#1f9d55] text-sm font-semibold text-white"
        >
          Hubungi admin Rumah Binlat lewat WhatsApp
        </a>
      )}
    </AppShell>
  );
}
