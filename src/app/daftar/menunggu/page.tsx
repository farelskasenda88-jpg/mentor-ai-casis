import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser, homePathFor } from "@/lib/auth";
import { maskPhone } from "@/lib/phone";
import { AppShell } from "@/components/app-shell";
import { Card, Notice } from "@/components/ui";
import { InviteShare } from "./invite-share";

export const metadata: Metadata = { title: "Menunggu persetujuan wali" };

export default async function MenungguPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  if (user.role !== "SISWA" || user.status !== "MENUNGGU_PERSETUJUAN_WALI") redirect(homePathFor(user));

  const link = await db.guardianLink.findFirst({
    where: { studentId: user.id },
    orderBy: { createdAt: "desc" },
    select: { guardianName: true, guardianPhone: true, status: true },
  });

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-extrabold">Tinggal satu langkah lagi</h1>
      <p className="text-sm leading-relaxed text-muted">
        Karena usiamu di bawah 18 tahun, akunmu aktif setelah orang tua atau wali menyetujui. Kirim tautan
        persetujuan ke HP mereka.
      </p>
      {link?.status === "DITOLAK" && (
        <Notice tone="danger">
          Wali tidak menyetujui pendaftaran. Bicarakan dulu dengan orang tua/wali, lalu hubungi admin Rumah
          Binlat bila ingin mendaftar ulang.
        </Notice>
      )}
      {link && link.status === "MENUNGGU" && (
        <Card className="flex flex-col gap-3">
          <div className="text-sm">
            <span className="text-muted">Dikirim ke </span>
            <strong>{link.guardianName}</strong>
            <span className="text-muted"> · {maskPhone(link.guardianPhone)}</span>
          </div>
          <InviteShare guardianPhone={link.guardianPhone} studentName={user.name} />
        </Card>
      )}
      <Notice tone="info">
        Wali juga bisa datang ke kantor Rumah Binlat dan mengisi formulir persetujuan tertulis. Admin akan
        mengaktifkan akunmu setelahnya.
      </Notice>
    </AppShell>
  );
}
