import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { SUBJECT_LABEL, monthLabel, todayDate } from "@/lib/jadwal";
import { formatDayLong, formatTime, materiHref, sessionStatus } from "@/lib/siswa";
import { isReady, loadPrimarySchedule } from "@/lib/siswa-db";
import { listStudentAssessments } from "@/lib/kuis-db";
import { driveEmbed, youtubeEmbed } from "@/lib/materi";
import { formatScore } from "@/lib/penilaian";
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
        select: {
          outcome: true,
          materials: { orderBy: { position: "asc" }, select: { id: true, title: true, kind: true, url: true, fileId: true } },
        },
      })
    : null;
  const quizzes = open
    ? (await listStudentAssessments(user.id, s)).filter((a) => a.syllabusItemId === x.itemId)
    : [];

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
      <p className="text-xs text-[#b8c2d6]">
        {monthLabel(x.month, x.phase === "MATRIKULASI" ? null : x.phase)}
        {x.phase === "MATRIKULASI" && " · Matrikulasi"}
      </p>
    </header>
  );

  return (
    <SiswaShell active="materi" header={header}>
      <Card className="flex items-center gap-3">
        <div className="flex grow flex-col gap-0.5">
          <span className="text-xs text-muted">Jadwal pertemuan</span>
          <strong className="text-sm">
            {!x.date
              ? "Belum terjadwal"
              : x.startTime
                ? `${formatDayLong(x.date)} · ${formatTime(x.startTime)}–${formatTime(x.endTime)} WITA`
                : `Terbuka ${formatDayLong(x.date)} · matrikulasi, dipelajari mandiri`}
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
          {item && item.materials.length > 0 ? (
            <Card className="flex flex-col gap-3">
              <h2 className="text-sm font-extrabold">Bahan belajar</h2>
              {item.materials.map((m) => (
                <MaterialView key={m.id} m={m} />
              ))}
            </Card>
          ) : (
            <Notice tone="info">Bahan belajar (modul PDF dan video) untuk pertemuan ini belum diunggah guru.</Notice>
          )}
          {quizzes.map((a) => (
            <Link
              key={a.id}
              href={a.inProgressId ? `/siswa/kerjakan/${a.inProgressId}` : `/siswa/kuis/${a.id}`}
              className="flex items-center gap-3 rounded-2xl border border-gold-400 bg-white px-4 py-3.5"
            >
              <span className="flex grow flex-col gap-0.5">
                <span className="text-[11px] font-extrabold tracking-wide text-[#8a5a00] uppercase">
                  {a.kind === "TRYOUT" ? "Try out" : "Kuis"} · {a.questionCount} soal · {a.durationMinutes} menit
                </span>
                <strong className="text-sm">{a.title}</strong>
                <span className="text-xs text-muted">
                  {a.availability.state === "terbuka"
                    ? a.latest != null
                      ? `Nilai terakhirmu ${formatScore(a.latest)}`
                      : "Sudah bisa dikerjakan"
                    : a.availability.opensOn
                      ? `Terbuka ${formatDayLong(a.availability.opensOn)} (setelah pertemuan terakhir materi ini)`
                      : "Belum terjadwal"}
                </span>
              </span>
              <Icon size={18}>
                <path d="M9 6l6 6-6 6" />
              </Icon>
            </Link>
          ))}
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

function MaterialView({
  m,
}: {
  m: { id: string; title: string; kind: "PDF" | "VIDEO" | "TAUTAN" | "GAMBAR"; url: string | null; fileId: string | null };
}) {
  if (m.kind === "VIDEO" && m.url) {
    const embed = youtubeEmbed(m.url) ?? driveEmbed(m.url);
    return (
      <div className="flex flex-col gap-1.5">
        <strong className="text-sm">{m.title}</strong>
        {embed ? (
          <iframe
            src={embed}
            title={m.title}
            className="aspect-video w-full rounded-lg"
            allow="encrypted-media; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        ) : (
          <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-brand-600 underline">
            Tonton video
          </a>
        )}
      </div>
    );
  }
  if (m.kind === "GAMBAR" && m.fileId)
    return (
      <div className="flex flex-col gap-1.5">
        <strong className="text-sm">{m.title}</strong>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/berkas/${m.fileId}`} alt={m.title} className="w-full rounded-lg" />
      </div>
    );
  const href = m.fileId ? `/berkas/${m.fileId}` : (m.url ?? "#");
  return (
    <a
      href={href}
      target="_blank"
      rel={m.fileId ? "noopener" : "noopener noreferrer"}
      className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-3 py-2 hover:border-brand-600"
    >
      <span className="rounded-lg bg-danger-50 px-2 py-1 text-xs font-extrabold text-danger-600">
        {m.kind === "PDF" ? "PDF" : "LINK"}
      </span>
      <span className="grow text-sm font-semibold">{m.title}</span>
      <Icon size={18}>
        <path d="M7 17L17 7M9 7h8v8" />
      </Icon>
    </a>
  );
}
