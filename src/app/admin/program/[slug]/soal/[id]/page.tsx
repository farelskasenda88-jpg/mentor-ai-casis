import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { isAdminRole, requireRole } from "@/lib/auth";
import { loadProgramForStaff } from "@/lib/akses";
import { asOptions } from "@/lib/kuis-db";
import { AppShell } from "@/components/app-shell";
import { ProgramNav } from "@/components/program-nav";
import { Card, Notice } from "@/components/ui";
import { QuestionManualForm } from "../../../../tangan-forms";

export const metadata: Metadata = { title: "Ubah soal" };

export default async function UbahSoalPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const user = await requireRole("ADMIN", "PELATIH");
  const { slug, id } = await params;
  const program = await loadProgramForStaff(slug, user);
  if (!program) notFound();
  const q = await db.question.findFirst({
    where: { id, programId: program.id },
    include: { _count: { select: { assessments: true } } },
  });
  if (!q) notFound();
  const cats = await db.question.findMany({ where: { programId: program.id }, distinct: ["category"], select: { category: true } });

  return (
    <AppShell user={user} wide>
      <ProgramNav slug={program.slug} name={program.name} active="soal" isAdmin={isAdminRole(user.role)} />
      <Link href={`/admin/program/${program.slug}/soal`} className="text-sm font-semibold text-brand-600 underline">
        ← Kembali ke bank soal
      </Link>
      <Card tone="isi" className="flex flex-col gap-3">
        <h1 className="text-lg font-bold">Ubah soal</h1>
        {q._count.assessments > 0 && (
          <Notice tone="info">
            Soal ini dipakai di {q._count.assessments} kuis/try out. Perubahan berlaku untuk pengerjaan berikutnya; nilai yang
            sudah dikumpulkan tidak berubah.
          </Notice>
        )}
        <QuestionManualForm
          programId={program.id}
          categories={cats.map((c) => c.category)}
          initial={{
            id: q.id,
            subject: q.subject,
            category: q.category,
            type: q.type,
            text: q.text,
            imageId: q.imageId,
            options: asOptions(q.options).map((o) => ({ label: o.label, text: o.text, imageId: o.imageId ?? null, points: o.points ?? null })),
            answer: q.answer,
            explanation: q.explanation,
            weight: q.weight,
            active: q.active,
          }}
        />
      </Card>
    </AppShell>
  );
}
