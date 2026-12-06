import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { formatDateId } from "@/lib/date";
import { AppShell } from "@/components/app-shell";
import { Card, Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Pelatih" };

export default async function PelatihPage() {
  const user = await requireRole("PELATIH");
  const classes = await db.classGroup.findMany({
    where: { coaches: { some: { id: user.id } } },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { program: { select: { slug: true, name: true } }, _count: { select: { enrollments: true } } },
  });
  const ungraded = await db.attempt.count({
    where: { needsGrading: true, enrollment: { classGroup: { coaches: { some: { id: user.id } } } } },
  });

  return (
    <AppShell user={user} wide>
      <h1 className="text-2xl font-extrabold">Kelas saya</h1>
      {ungraded > 0 && <Notice tone="warn">{ungraded} pengerjaan berisi essay menunggu Anda nilai (buka Rekap nilai).</Notice>}
      {classes.length === 0 ? (
        <Notice tone="info">Anda belum memegang kelas. Minta admin menambahkan Anda di halaman kelas.</Notice>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {classes.map((c) => {
            const base = `/admin/program/${c.program.slug}`;
            return (
              <Card key={c.id} className="flex flex-col gap-3">
                <div className="flex flex-col">
                  <strong className="text-lg">{c.name}</strong>
                  <span className="text-sm text-muted">
                    Program {c.program.name} ·{" "}
                    {c.mode === "ANGKATAN" ? `angkatan mulai ${c.startDate ? formatDateId(c.startDate) : "-"}` : "mandiri"} ·{" "}
                    {c._count.enrollments} siswa
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    [`${base}/nilai?kelas=${c.id}`, "Rekap nilai & nilai jasmani"],
                    [`${base}/materi`, "Bahan belajar"],
                    [`${base}/soal`, "Bank soal"],
                    [`${base}/kuis`, "Kuis & try out"],
                  ].map(([href, label]) => (
                    <Link
                      key={href}
                      href={href}
                      className="flex h-11 items-center rounded-xl border border-[#c9d2e3] bg-white px-3 text-sm font-semibold hover:border-brand-600"
                    >
                      {label}
                    </Link>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
