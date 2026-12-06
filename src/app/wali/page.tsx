import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { ageOn, formatDateId } from "@/lib/date";
import { revokeConsent } from "@/app/actions/consent";
import { AppShell } from "@/components/app-shell";
import { Card, Notice } from "@/components/ui";
import { enrollmentRecap } from "@/lib/kuis-db";
import { formatScore } from "@/lib/penilaian";
import { LEVEL_LABEL } from "@/lib/siswa";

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
        select: {
          name: true,
          birthDate: true,
          enrollments: {
            orderBy: { createdAt: "desc" },
            select: { id: true, level: true, program: { select: { name: true } } },
          },
        },
      },
    },
  });

  // Rekap nilai hanya untuk anak yang persetujuannya aktif.
  const recaps = new Map(
    await Promise.all(
      links
        .filter((l) => l.status === "DISETUJUI" && l.student.enrollments[0])
        .map(async (l) => [l.id, await enrollmentRecap(l.student.enrollments[0].id)] as const),
    ),
  );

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
          {recaps.get(l.id) && <ChildScores recap={recaps.get(l.id)!} level={l.student.enrollments[0].level} />}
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
    </AppShell>
  );
}

function ChildScores({ recap, level }: { recap: Awaited<ReturnType<typeof enrollmentRecap>>; level: "C" | "A" | "B" }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-surface p-3 text-sm">
      <div className="flex justify-between">
        <span>{LEVEL_LABEL[level]}</span>
        <span>
          Rata-rata try out <strong>{formatScore(recap.tryoutAverage)}</strong>
        </span>
      </div>
      {recap.rows.length === 0 ? (
        <span className="text-muted">Belum ada nilai.</span>
      ) : (
        <ul className="flex flex-col gap-1">
          {recap.rows.slice(0, 6).map((r) => (
            <li key={r.key} className="flex justify-between gap-2">
              <span className="truncate">{r.title}</span>
              <strong>{formatScore(r.score)}</strong>
            </li>
          ))}
        </ul>
      )}
      {recap.weak[0] && recap.weak[0].percent < 61 && (
        <span className="text-xs text-muted">
          Perlu latihan tambahan: {recap.weak.filter((w) => w.percent < 61).slice(0, 3).map((w) => w.category).join(", ")}
        </span>
      )}
    </div>
  );
}
