import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { formatDateId } from "@/lib/date";
import { AppShell } from "@/components/app-shell";
import { Card, Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Beranda" };

export default async function SiswaPage() {
  const user = await requireRole("SISWA");
  const enrollments = await db.enrollment.findMany({
    where: { studentId: user.id },
    select: { id: true, startDate: true, program: { select: { name: true } } },
  });

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-extrabold">Halo, {user.name.split(" ")[0]}</h1>
      {enrollments.map((e) => (
        <Card key={e.id} className="flex flex-col gap-2">
          <span className="w-fit rounded-full bg-gold-400 px-3 py-1 text-xs font-extrabold text-navy-900">
            Program {e.program.name}
          </span>
          <p className="text-sm text-muted">
            {e.startDate
              ? `Mulai ${formatDateId(e.startDate)}`
              : "Tanggal mulai belum ditetapkan. Admin akan mengaturnya setelah paket dibayar."}
          </p>
        </Card>
      ))}
      <Notice tone="info">
        Jadwal, materi, kuis, dan try out akan muncul di sini sesuai paket dan tanggal mulaimu.
      </Notice>
    </AppShell>
  );
}
