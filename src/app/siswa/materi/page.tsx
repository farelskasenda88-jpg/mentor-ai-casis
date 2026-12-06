import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { SUBJECTS, SUBJECT_LABEL, todayDate, type ScheduledSession, type Subject } from "@/lib/jadwal";
import { formatShort, materiHref } from "@/lib/siswa";
import { isReady, loadPrimarySchedule } from "@/lib/siswa-db";
import { Notice } from "@/components/ui";
import { KIND_LABEL, LockIcon, PageHeader, SUBJECT_COLOR, SiswaShell } from "@/components/siswa-shell";

export const metadata: Metadata = { title: "Materi" };

export default async function MateriSiswa({ searchParams }: { searchParams: Promise<{ bidang?: string }> }) {
  const user = await requireRole("SISWA");
  const s = await loadPrimarySchedule(user.id);
  const today = todayDate();

  if (!isReady(s)) {
    return (
      <SiswaShell active="materi" header={<PageHeader title="Materi" />}>
        <Notice tone="info">Materi muncul otomatis setelah admin mengatur paket, kelas, dan tanggal mulaimu.</Notice>
      </SiswaShell>
    );
  }

  const ended = today > s.lastDay;
  const subjects = SUBJECTS.filter((k) => s.sessions.some((x) => x.subject === k));
  const askedRaw = (await searchParams).bidang?.toUpperCase();
  const filter = subjects.find((k) => k === askedRaw) ?? null;

  // Satu kartu per materi silabus; pertemuan-pertemuannya digabung.
  const byItem = new Map<string, { first: ScheduledSession; opened: ScheduledSession[]; total: number }>();
  for (const x of s.sessions) {
    if (filter && x.subject !== filter) continue;
    const g = byItem.get(x.itemId) ?? { first: x, opened: [], total: 0 };
    g.total++;
    if (x.date && x.date <= today) g.opened.push(x);
    byItem.set(x.itemId, g);
  }
  const groups = [...byItem.values()];
  const opened = groups
    .filter((g) => g.opened.length > 0)
    .sort((a, b) => b.opened.at(-1)!.date!.getTime() - a.opened.at(-1)!.date!.getTime());
  const next = groups
    .filter((g) => g.opened.length === 0 && g.first.date)
    .sort((a, b) => a.first.date!.getTime() - b.first.date!.getTime());

  return (
    <SiswaShell
      active="materi"
      header={
        <PageHeader title="Materi">
          <nav aria-label="Pilih bidang" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
            <FilterChip href="/siswa/materi" on={!filter}>
              Semua
            </FilterChip>
            {subjects.map((k: Subject) => (
              <FilterChip key={k} href={`/siswa/materi?bidang=${k.toLowerCase()}`} on={filter === k}>
                {SUBJECT_LABEL[k]}
              </FilterChip>
            ))}
          </nav>
        </PageHeader>
      }
    >
      {ended && <Notice tone="warn">Masa belajarmu sudah berakhir, jadi materi tidak bisa dibuka lagi.</Notice>}

      {!ended && (
        <>
          <h2 className="text-sm font-bold text-muted">Sudah terbuka · {opened.length} materi</h2>
          {opened.length === 0 && (
            <p className="rounded-2xl border border-line bg-white px-4 py-3.5 text-sm text-muted">
              Belum ada materi yang terbuka. Materi pertama terbuka pada hari pertemuan pertamamu.
            </p>
          )}
          <div className="flex flex-col gap-2.5">
            {opened.map((g) => {
              const last = g.opened.at(-1)!;
              return (
                <Link
                  key={g.first.itemId}
                  href={materiHref(last.key)}
                  className="flex flex-col gap-0.5 rounded-2xl border border-line bg-white px-4 py-3 transition hover:border-brand-600"
                >
                  <span className={`text-[11px] font-extrabold tracking-wide uppercase ${SUBJECT_COLOR[last.subject]}`}>
                    {SUBJECT_LABEL[last.subject]} · {last.module}
                    {last.kind !== "MATERI" && ` · ${KIND_LABEL[last.kind]}`}
                  </span>
                  <strong className="text-sm leading-snug">{last.topic}</strong>
                  <span className="text-xs text-muted">
                    {g.total > 1 ? `${g.opened.length} dari ${g.total} pertemuan terbuka · ` : ""}
                    terakhir {formatShort(last.date!)}
                  </span>
                </Link>
              );
            })}
          </div>

          {next.length > 0 && (
            <>
              <h2 className="mt-2 text-sm font-bold text-muted">Akan terbuka</h2>
              <div className="flex flex-col gap-2">
                {next.slice(0, 5).map((g) => (
                  <div
                    key={g.first.itemId}
                    className="flex items-center gap-3 rounded-2xl border border-dashed border-[#c9d2e3] bg-[#f9fafc] px-4 py-3 text-muted"
                  >
                    <LockIcon />
                    <span className="flex grow flex-col">
                      <strong className="text-sm text-[#33405a]">{g.first.topic}</strong>
                      <span className="text-xs">
                        {SUBJECT_LABEL[g.first.subject]} · terbuka {formatShort(g.first.date!)}
                      </span>
                    </span>
                  </div>
                ))}
                {next.length > 5 && (
                  <p className="text-center text-xs text-muted">dan {next.length - 5} materi lagi sesuai jadwal</p>
                )}
              </div>
            </>
          )}
        </>
      )}
    </SiswaShell>
  );
}

function FilterChip({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`shrink-0 rounded-full px-3 py-2 text-xs whitespace-nowrap ${
        on ? "bg-navy-900 font-bold text-white" : "bg-[#eef1f6] font-semibold text-muted"
      }`}
    >
      {children}
    </Link>
  );
}
