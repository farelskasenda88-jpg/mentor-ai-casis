import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { SUBJECT_LABEL, monthLabel, todayDate } from "@/lib/jadwal";
import { formatDayLong, formatTime, materiHref, sessionStatus } from "@/lib/siswa";
import { isReady, loadPrimarySchedule } from "@/lib/siswa-db";
import { Card, Notice } from "@/components/ui";
import { Icon, KIND_LABEL, LockIcon, SiswaShell, StatusBadge } from "@/components/siswa-shell";

export const metadata: Metadata = { title: "Materi" };

export default async function MateriDetail({ params }: { params: Promise<{ key: string }> }) {
  const user = await requireRole("SISWA");
  const key = decodeURIComponent((await params).key);
  const s = await loadPrimarySchedule(user.id);
  if (!isReady(s)) notFound();

  // Hanya pertemuan yang ada di jadwal siswa ini yang boleh dibuka.
  const index = s.sessions.findIndex((x) => x.key === key);
  if (index < 0) notFound();
  const x = s.sessions[index];
  const today = todayDate();
  const status = sessionStatus(x, today, s.lastDay);
  const open = status === "terbuka" || status === "hari-ini";

  const item = open
    ? await db.syllabusItem.findFirst({
        where: { id: x.itemId, programId: s.programId },
        select: { outcome: true },
      })
    : null;

  // Pertemuan sebelum/sesudahnya di bidang yang sama.
  const sameSubject = s.sessions.filter((y) => y.subject === x.subject);
  const pos = sameSubject.findIndex((y) => y.key === x.key);
  const prev = sameSubject[pos - 1];
  const next = sameSubject[pos + 1];
  const nextOpen = next && next.date && next.date <= today && today <= s.lastDay;

  const header = (
    <header className="flex flex-col gap-2 bg-navy-900 px-5 pt-[max(14px,env(safe-area-inset-top))] pb-5 text-white">
      <Link href="/siswa/materi" className="flex h-11 w-fit items-center gap-1 text-sm font-semibold text-[#b8c2d6]">
        <Icon size={18}>
          <path d="M15 18l-6-6 6-6" />
        </Icon>
        Semua materi
      </Link>
      <span className="text-xs font-bold tracking-wide text-gold-400 uppercase">
        {SUBJECT_LABEL[x.subject]} · {x.module}
        {x.kind !== "MATERI" && ` · ${KIND_LABEL[x.kind]}`}
      </span>
      <h1 className="text-xl leading-snug font-extrabold">
        {x.topic}
        {x.parts > 1 && (
          <span className="font-semibold text-[#b8c2d6]">
            {" "}
            · pertemuan {x.part}/{x.parts}
          </span>
        )}
      </h1>
      <p className="text-xs text-[#b8c2d6]">{monthLabel(x.month)}</p>
    </header>
  );

  return (
    <SiswaShell active="materi" header={header}>
      <Card className="flex items-center gap-3">
        <div className="flex grow flex-col gap-0.5">
          <span className="text-xs text-muted">Jadwal pertemuan</span>
          <strong className="text-sm">
            {x.date ? `${formatDayLong(x.date)} · ${formatTime(x.startTime)}–${formatTime(x.endTime)} WITA` : "Belum terjadwal"}
          </strong>
          {x.room && <span className="text-xs text-muted">{x.room}</span>}
        </div>
        <StatusBadge status={status} />
      </Card>

      {!open ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#c9d2e3] bg-[#f9fafc] px-4 py-8 text-center text-muted">
          <LockIcon size={28} />
          <strong className="text-[#33405a]">
            {status === "berakhir" ? "Masa belajar sudah berakhir" : "Materi ini belum terbuka"}
          </strong>
          {status === "terkunci" && x.date && (
            <span className="text-sm">Terbuka otomatis {formatDayLong(x.date)} pukul 00.00 WITA.</span>
          )}
        </div>
      ) : (
        <>
          {x.subtopic && (
            <Card className="flex flex-col gap-1.5">
              <h2 className="text-sm font-extrabold">Yang dipelajari</h2>
              <p className="text-sm leading-relaxed whitespace-pre-line">{x.subtopic}</p>
            </Card>
          )}
          {x.emphasis && (
            <Card className="flex flex-col gap-1.5 border-gold-400 bg-warn-50">
              <h2 className="text-sm font-extrabold">Penekanan untuk kelasmu</h2>
              <p className="text-sm leading-relaxed whitespace-pre-line">{x.emphasis}</p>
            </Card>
          )}
          {item?.outcome && (
            <Card className="flex flex-col gap-1.5">
              <h2 className="text-sm font-extrabold">Target setelah pertemuan</h2>
              <p className="text-sm leading-relaxed whitespace-pre-line">{item.outcome}</p>
            </Card>
          )}
          <Notice tone="info">
            Bahan belajar (modul PDF, video, dan latihan soal) untuk pertemuan ini akan diunggah pelatih dan muncul di
            sini. {x.kind === "TRYOUT" ? "Try out" : "Kuis"} dengan nilai otomatis menyusul di tahap berikutnya.
          </Notice>
        </>
      )}

      <div className="mt-1 grid grid-cols-2 gap-2.5">
        {prev ? (
          <Link
            href={materiHref(prev.key)}
            className="flex min-h-11 flex-col rounded-xl border border-line bg-white px-3 py-2 text-xs"
          >
            <span className="text-muted">Sebelumnya</span>
            <span className="line-clamp-1 font-bold">{prev.topic}</span>
          </Link>
        ) : (
          <span />
        )}
        {next &&
          (nextOpen ? (
            <Link
              href={materiHref(next.key)}
              className="flex min-h-11 flex-col rounded-xl border border-line bg-white px-3 py-2 text-right text-xs"
            >
              <span className="text-muted">Berikutnya</span>
              <span className="line-clamp-1 font-bold">{next.topic}</span>
            </Link>
          ) : (
            <span className="flex min-h-11 flex-col rounded-xl border border-dashed border-[#c9d2e3] px-3 py-2 text-right text-xs text-muted">
              <span>Berikutnya</span>
              <span className="line-clamp-1 font-bold">{next.date ? `Terbuka ${formatDayLong(next.date)}` : "Belum terjadwal"}</span>
            </span>
          ))}
      </div>
    </SiswaShell>
  );
}
