import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { isAdminRole, requireRole } from "@/lib/auth";
import { loadProgramForStaff } from "@/lib/akses";
import { SUBJECT_LABEL, monthLabel } from "@/lib/jadwal";
import { formatBytes } from "@/lib/materi";
import { storageReady } from "@/lib/storage";
import { deleteMaterial } from "@/app/actions/materi";
import { AppShell } from "@/components/app-shell";
import { ProgramNav } from "@/components/program-nav";
import { Notice } from "@/components/ui";
import { MaterialForm } from "../../../tangan-forms";

export const metadata: Metadata = { title: "Bahan belajar" };

const KIND_LABEL = { PDF: "PDF", VIDEO: "Video", TAUTAN: "Tautan", GAMBAR: "Gambar" } as const;

export default async function MateriAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ bulan?: string }>;
}) {
  const user = await requireRole("ADMIN", "PELATIH");
  const program = await loadProgramForStaff((await params).slug, user);
  if (!program) notFound();

  const months = (
    await db.syllabusItem.groupBy({ by: ["month"], where: { programId: program.id }, orderBy: { month: "asc" } })
  ).map((m) => m.month);
  const month = months.includes(Number((await searchParams).bulan)) ? Number((await searchParams).bulan) : (months[0] ?? 1);
  const items = await db.syllabusItem.findMany({
    where: { programId: program.id, month },
    orderBy: [{ subject: "asc" }, { position: "asc" }],
    include: {
      materials: { orderBy: { position: "asc" }, include: { file: { select: { id: true, size: true } } } },
      _count: { select: { assessments: true } },
    },
  });
  const ready = storageReady();

  return (
    <AppShell user={user} wide>
      <ProgramNav slug={program.slug} name={program.name} active="materi" isAdmin={isAdminRole(user.role)} />
      <Notice tone="info">
        Bahan belajar ditempel ke materi silabus dan <strong>terbuka otomatis</strong> bagi tiap siswa mulai tanggal
        pertemuannya. PDF/gambar maks. 25 MB per file. Video sebaiknya diunggah ke YouTube sebagai &quot;Tidak
        publik&quot; (gratis) lalu tempel tautannya.
      </Notice>
      {!ready.ok && <Notice tone="warn">{ready.reason} Video dan tautan tetap bisa ditambahkan.</Notice>}

      <nav aria-label="Pilih bulan" className="flex flex-wrap gap-2">
        {months.map((m) => (
          <Link
            key={m}
            href={`?bulan=${m}`}
            aria-current={m === month ? "page" : undefined}
            className={`flex h-10 items-center rounded-full border px-4 text-sm font-semibold ${
              m === month ? "border-brand-600 bg-brand-50 text-brand-600" : "border-line bg-white"
            }`}
          >
            {monthLabel(m)}
          </Link>
        ))}
      </nav>

      <ul className="flex flex-col gap-3">
        {items.map((it) => (
          <li key={it.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="flex flex-col">
                <span className="text-xs font-bold tracking-wide text-muted uppercase">
                  {SUBJECT_LABEL[it.subject]} · {it.module}
                  {it.kind !== "MATERI" && ` · ${it.kind === "TRYOUT" ? "Try out" : "Pembahasan"}`} · {it.sessions} pertemuan
                </span>
                <strong>{it.topic}</strong>
              </span>
              <span className="text-xs text-muted">
                {it.materials.length} bahan · {it._count.assessments} kuis/try out
              </span>
            </div>
            {it.materials.length > 0 && (
              <ul className="flex flex-col divide-y divide-line text-sm">
                {it.materials.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="min-w-0">
                      <span className="mr-2 rounded bg-surface px-1.5 py-0.5 text-xs font-bold">{KIND_LABEL[m.kind]}</span>
                      {m.file ? (
                        <a href={`/berkas/${m.file.id}`} target="_blank" rel="noopener" className="text-brand-600 underline">
                          {m.title}
                        </a>
                      ) : (
                        <a href={m.url ?? "#"} target="_blank" rel="noopener noreferrer" className="text-brand-600 underline">
                          {m.title}
                        </a>
                      )}
                      {m.file && <span className="text-xs text-muted"> · {formatBytes(m.file.size)}</span>}
                    </span>
                    <form action={deleteMaterial}>
                      <input type="hidden" name="id" value={m.id} />
                      <button className="min-h-11 text-sm font-semibold text-danger-600 underline">Hapus</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand-600">
                + Tambah bahan belajar
              </summary>
              <div className="max-w-md pt-2">
                <MaterialForm syllabusItemId={it.id} />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
