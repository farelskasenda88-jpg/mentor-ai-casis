import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { ageOn, formatDateId } from "@/lib/date";
import { revokeConsent } from "@/app/actions/consent";
import { AppShell } from "@/components/app-shell";
import { Card, Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Wali" };

const STATUS = {
  MENUNGGU: "Menunggu",
  DISETUJUI: "Disetujui",
  DITOLAK: "Ditolak",
  DITARIK: "Persetujuan ditarik",
} as const;

export default async function WaliPage({ searchParams }: { searchParams: Promise<{ disetujui?: string }> }) {
  const user = await requireRole("WALI");
  const { disetujui } = await searchParams;
  const links = await db.guardianLink.findMany({
    where: { guardianId: user.id },
    orderBy: { createdAt: "asc" },
    include: {
      student: {
        select: { name: true, birthDate: true, enrollments: { select: { program: { select: { name: true } } } } },
      },
    },
  });

  return (
    <AppShell user={user}>
      {disetujui && <Notice tone="ok">Terima kasih. Persetujuan tersimpan dan akun anak Anda sudah aktif.</Notice>}
      <h1 className="text-xl font-extrabold">Anak yang Anda dampingi</h1>
      {links.map((l) => (
        <Card key={l.id} className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col">
              <strong>{l.student.name}</strong>
              <span className="text-sm text-muted">
                {l.student.birthDate ? `${ageOn(l.student.birthDate)} tahun · ` : ""}
                {l.student.enrollments.map((e) => e.program.name).join(", ")}
              </span>
            </div>
            <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-bold">{STATUS[l.status]}</span>
          </div>
          {l.status === "DISETUJUI" && (
            <>
              <p className="text-xs text-muted">
                Disetujui {l.decidedAt ? formatDateId(l.decidedAt) : ""} · Foto untuk promosi:{" "}
                {l.consentPhoto ? "boleh" : "tidak"}
              </p>
              <form action={revokeConsent}>
                <input type="hidden" name="linkId" value={l.id} />
                <button className="text-sm font-semibold text-danger-600 underline">
                  Tarik persetujuan (akun anak dinonaktifkan)
                </button>
              </form>
            </>
          )}
        </Card>
      ))}
      <Notice tone="info">Jadwal dan nilai anak akan tampil di halaman ini pada tahap berikutnya.</Notice>
    </AppShell>
  );
}
