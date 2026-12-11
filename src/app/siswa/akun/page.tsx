import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateId } from "@/lib/date";
import { todayDate } from "@/lib/jadwal";
import { computeAccessUntil, effectiveStart } from "@/lib/jadwal-db";
import { DELIVERY_LABEL } from "@/lib/paket";
import { LEVEL_LABEL, daysBetween } from "@/lib/siswa";
import { loadActivePackages } from "@/lib/siswa-db";
import { Button, Card, Notice } from "@/components/ui";
import { PageHeader, SiswaShell } from "@/components/siswa-shell";
import { PriceList } from "@/components/price-list";
import { InstallApp } from "@/components/pwa";
import { AdminWaButton } from "@/components/admin-wa";

export const metadata: Metadata = { title: "Akun & paket" };

export default async function AkunSiswa() {
  const user = await requireRole("SISWA");
  const e = await db.enrollment.findFirst({
    where: { studentId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      program: { select: { id: true, name: true } },
      package: { select: { id: true, name: true, durationMonths: true, deliveryMode: true, intensive: true } },
      classGroup: { select: { name: true, mode: true, startDate: true } },
    },
  });
  const today = todayDate();
  const start = e ? effectiveStart(e) : null;
  const lastDay = e ? computeAccessUntil(start, e.package?.durationMonths) : null;
  const packages = e ? await loadActivePackages(e.program.id) : [];

  return (
    <SiswaShell active="akun" header={<PageHeader title="Akun & paket" />}>
      <Card className="flex flex-col gap-1">
        <span className="text-xs text-muted">Masuk sebagai</span>
        <strong>{user.name}</strong>
      </Card>

      {e && (
        <Card className="flex flex-col gap-2">
          <h2 className="text-sm font-extrabold">Paket aktif</h2>
          {e.package ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted">Program</dt>
              <dd className="font-semibold">{e.program.name}</dd>
              <dt className="text-muted">Paket</dt>
              <dd className="font-semibold">
                {e.package.durationMonths} bulan{e.package.intensive ? " (padat)" : ""} · {DELIVERY_LABEL[e.package.deliveryMode]}
              </dd>
              <dt className="text-muted">Kelas</dt>
              <dd className="font-semibold">
                {e.classGroup?.name ?? "-"} · {LEVEL_LABEL[e.level]}
              </dd>
              {start && (
                <>
                  <dt className="text-muted">Mulai</dt>
                  <dd className="font-semibold">{formatDateId(start)}</dd>
                </>
              )}
              {lastDay && (
                <>
                  <dt className="text-muted">Akses sampai</dt>
                  <dd className="font-semibold">
                    {formatDateId(lastDay)}
                    {lastDay >= today && (
                      <span className="font-normal text-muted"> ({daysBetween(today, lastDay)} hari lagi)</span>
                    )}
                  </dd>
                </>
              )}
            </dl>
          ) : (
            <p className="text-sm text-muted">Admin belum memilihkan paket untukmu.</p>
          )}
        </Card>
      )}

      {e && (
        <>
          <h2 className="mt-1 text-base font-extrabold">Pilihan paket {e.program.name}</h2>
          <PriceList packages={packages} today={today} currentId={e.package?.id} />
          <Notice tone="info">
            Untuk perpanjang atau pindah paket, hubungi admin Rumah Binlat. Pembayaran online di aplikasi menyusul.
          </Notice>
          <AdminWaButton
            text={`Halo admin Mentor AI Rumah Binlat, saya ${user.name} (program ${e.program.name}). Saya ingin bertanya tentang paket belajar.`}
          />
        </>
      )}

      <InstallApp />

      <Card className="flex flex-col gap-2 text-sm">
        <Link href="/akun/sandi" className="flex min-h-11 items-center font-semibold text-brand-600">
          Ganti kata sandi
        </Link>
        <Link href="/privasi" className="flex min-h-11 items-center font-semibold text-brand-600">
          Kebijakan privasi & data pribadi
        </Link>
        <form action={logout}>
          <Button variant="danger" className="w-full">
            Keluar
          </Button>
        </form>
      </Card>
    </SiswaShell>
  );
}
