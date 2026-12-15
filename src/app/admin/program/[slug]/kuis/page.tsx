import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { isAdminRole, requireRole } from "@/lib/auth";
import { loadProgramForStaff } from "@/lib/akses";
import { SUBJECT_LABEL } from "@/lib/jadwal";
import { KIND_TEXT, itemOptions } from "@/lib/staf-db";
import { AppShell } from "@/components/app-shell";
import { ProgramNav } from "@/components/program-nav";
import { Card, Notice, toneCls } from "@/components/ui";
import { AssessmentForm } from "../../../tangan-forms";

export const metadata: Metadata = { title: "Kuis & try out" };

export default async function KuisAdminPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireRole("ADMIN", "PELATIH");
  const program = await loadProgramForStaff((await params).slug, user);
  if (!program) notFound();

  const [list, items, cats] = await Promise.all([
    db.assessment.findMany({
      where: { programId: program.id },
      orderBy: [{ active: "desc" }, { createdAt: "desc" }],
      include: {
        syllabusItem: { select: { month: true, topic: true } },
        _count: { select: { questions: true, attempts: true } },
      },
    }),
    itemOptions(program.id),
    db.question.groupBy({
      by: ["subject", "category"],
      where: { programId: program.id, active: true },
      _count: true,
      orderBy: [{ subject: "asc" }, { category: "asc" }],
    }),
  ]);

  return (
    <AppShell user={user} wide>
      <ProgramNav slug={program.slug} name={program.name} active="kuis" isAdmin={isAdminRole(user.role)} />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="flex flex-col gap-3 md:col-span-2">
          <Notice tone="info">
            Kuis/try out yang ditautkan ke materi silabus terbuka <strong>otomatis</strong> untuk tiap siswa pada tanggal
            pertemuan terakhir materi itu (WITA), sampai masa paketnya berakhir. Nilai dihitung otomatis saat siswa
            mengumpulkan atau saat waktu habis.
          </Notice>
          <div className={`flex flex-col overflow-hidden rounded-2xl border border-line bg-white ${toneCls("daftar")}`}>
            <h2 className="px-4 pt-4 pb-2 font-bold">Daftar kuis & try out · {list.length}</h2>
            {list.length === 0 ? (
              <p className="px-4 pb-4 text-sm text-muted">Belum ada. Buat di samping (isi bank soal dulu).</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line text-sm">
                {list.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span className="flex min-w-0 flex-col">
                      <Link href={`/admin/kuis/${a.id}`} className="font-bold text-brand-600 underline">
                        {a.title}
                      </Link>
                      <span className="text-muted">
                        {a.kecermatan ? "Tes kecermatan" : `${KIND_TEXT[a.kind]} · ${SUBJECT_LABEL[a.subject]} · ${a._count.questions} soal`}{" "}
                        · {a.durationMinutes} menit · {a._count.attempts} pengerjaan
                      </span>
                      <span className="text-xs text-muted">
                        {a.syllabusItem ? `Terbuka bersama: Bln ${a.syllabusItem.month} · ${a.syllabusItem.topic}` : "Latihan bebas"}
                      </span>
                    </span>
                    <span className={`text-xs font-bold ${a.active ? "text-ok-700" : "text-muted"}`}>
                      {a.active ? (a._count.questions || a.kecermatan ? "Aktif" : "Belum ada soal") : "Nonaktif"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <Card tone="isi" className="flex flex-col gap-3">
          <h2 className="font-bold">Buat kuis / try out</h2>
          <AssessmentForm
            programId={program.id}
            items={items}
            categories={cats.map((c) => ({ subject: c.subject, category: c.category, count: c._count }))}
          />
        </Card>
      </div>
    </AppShell>
  );
}
