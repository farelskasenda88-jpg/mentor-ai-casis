import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { formatDateId } from "@/lib/date";
import { DAYS_PER_STUDY_MONTH, addDays, monthLabel, todayDate, type ScheduledSession } from "@/lib/jadwal";
import {
  currentStudyMonth,
  formatDayLong,
  formatRange,
  formatShort,
  matriculationProgress,
  sessionStatus,
  weeksOfMonth,
  whenLabel,
} from "@/lib/siswa";
import { isReady, loadPrimarySchedule } from "@/lib/siswa-db";
import { Notice } from "@/components/ui";
import { CheckIcon, LockIcon, PageHeader, SessionRow, SiswaShell } from "@/components/siswa-shell";

export const metadata: Metadata = { title: "Jadwal" };

export default async function JadwalSiswa({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const user = await requireRole("SISWA");
  const s = await loadPrimarySchedule(user.id);
  const today = todayDate();

  if (!isReady(s)) {
    return (
      <SiswaShell active="jadwal" header={<PageHeader title="Jadwal & modul" />}>
        <Notice tone="info">
          {s
            ? `Admin belum mengatur ${s.missing.join(", ")}. Jadwal akan muncul otomatis setelah diatur.`
            : "Akunmu belum terdaftar di program mana pun."}
        </Notice>
      </SiswaShell>
    );
  }

  const perMonth = s.intensive ? DAYS_PER_STUDY_MONTH / 2 : DAYS_PER_STUDY_MONTH;
  const months = [...new Set(s.sessions.map((x) => x.month))].sort((a, b) => a - b);
  const current = currentStudyMonth(s.start, today, months.at(-1) ?? 1, perMonth);
  const asked = Number((await searchParams).bulan);
  const month = months.includes(asked) ? asked : months.includes(current) ? current : (months[0] ?? 1);
  const weeks = weeksOfMonth(s.sessions, s.start, s.lastDay, month, today, perMonth);
  const matr = matriculationProgress(s.sessions, today);
  const matrOpen = s.sessions.filter((x) => x.phase === "MATRIKULASI" && x.date && x.date <= today);
  const phase = s.sessions.find((x) => x.month === month && x.phase !== "MATRIKULASI")?.phase ?? null;
  const unscheduled = s.sessions.filter((x) => x.month === month && !x.date);

  return (
    <SiswaShell
      active="jadwal"
      header={
        <PageHeader title="Jadwal & modul">
          <nav aria-label="Pilih bulan belajar" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
            {months.map((m) => {
              const locked = addDays(s.start, (m - 1) * perMonth) > today;
              const on = m === month;
              return (
                <Link
                  key={m}
                  href={`/siswa/jadwal?bulan=${m}`}
                  aria-current={on ? "page" : undefined}
                  className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs whitespace-nowrap ${
                    on ? "bg-navy-900 font-bold text-white" : "bg-[#eef1f6] font-semibold text-muted"
                  }`}
                >
                  {locked && <LockIcon size={12} />}
                  {m === 1 ? "Bulan 1 · Kelas C" : `Bulan ${m}`}
                </Link>
              );
            })}
          </nav>
        </PageHeader>
      }
    >
      {matr && (
        <details className="rounded-2xl border-2 border-gold-400 bg-white px-3.5 py-3" open={!matr.done}>
          <summary className="flex cursor-pointer list-none flex-col gap-0.5 [&::-webkit-details-marker]:hidden">
            <strong className="text-sm">Matrikulasi · kejar materi yang terlewat</strong>
            <span className="text-xs text-muted">
              {matr.opened} dari {matr.total} pertemuan sudah terbuka · selesai {formatDateId(matr.until)}
            </span>
          </summary>
          <div className="mt-3 flex flex-col gap-2">
            {matrOpen.length === 0 && <p className="text-sm text-muted">Pertemuan matrikulasi pertama terbuka hari ini.</p>}
            {byDate(matrOpen.toReversed()).map(([day, list]) => (
              <div key={day.getTime()} className="flex flex-col gap-2">
                <h3 className="pt-1 text-xs font-bold text-muted">{formatDayLong(day)}</h3>
                {list.map((x) => (
                  <SessionRow key={x.key} session={x} status={sessionStatus(x, today, s.lastDay)} when={whenLabel(x)} />
                ))}
              </div>
            ))}
          </div>
        </details>
      )}

      <h2 className="text-sm font-bold text-muted">{monthLabel(month, phase)}</h2>

      {weeks.map((w) => {
        const opened = w.sessions.filter((x) => x.date! <= today).length;
        const firstDate = w.sessions[0]?.date ?? w.from;
        const summary =
          w.state === "selesai"
            ? `${w.sessions.length} pertemuan · semua materi sudah terbuka`
            : w.state === "berjalan"
              ? `Sedang berjalan · ${opened} dari ${w.sessions.length} sudah terbuka`
              : `Terbuka otomatis ${formatDayLong(firstDate)} pukul 00.00 WITA`;
        const hasTryout = w.sessions.find((x) => x.kind === "TRYOUT");
        return (
          <details
            key={w.week}
            open={w.state === "berjalan"}
            className={`group rounded-2xl px-3.5 py-3 ${
              w.state === "berjalan"
                ? "border-2 border-brand-600 bg-white"
                : w.state === "terkunci"
                  ? "border border-dashed border-[#c9d2e3] bg-[#f9fafc]"
                  : "border border-line bg-white"
            }`}
          >
            <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
              <span
                className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold ${
                  w.state === "selesai"
                    ? "bg-ok-700 text-white"
                    : w.state === "berjalan"
                      ? "bg-brand-600 text-white"
                      : "bg-line text-muted"
                }`}
              >
                {w.state === "selesai" ? <CheckIcon /> : w.state === "terkunci" ? <LockIcon /> : w.week}
              </span>
              <span className="flex grow flex-col">
                <strong className={`text-sm ${w.state === "terkunci" ? "text-[#33405a]" : ""}`}>
                  Minggu {w.week} · {formatRange(w.from, w.to)}
                </strong>
                <span className="text-xs text-muted">{summary}</span>
                {w.state === "terkunci" && hasTryout?.date && (
                  <span className="text-xs text-muted">
                    Termasuk {hasTryout.topic.toLowerCase()} {formatShort(hasTryout.date)}
                  </span>
                )}
              </span>
              <span className="text-muted transition group-open:rotate-180" aria-hidden="true">
                ▾
              </span>
            </summary>
            <div className="mt-3 flex flex-col gap-2">
              {w.sessions.length === 0 && <p className="text-sm text-muted">Tidak ada pertemuan minggu ini.</p>}
              {byDate(w.sessions).map(([day, list]) => (
                <div key={day.getTime()} className="flex flex-col gap-2">
                  <h3
                    className={`pt-1 text-xs font-bold ${day.getTime() === today.getTime() ? "text-brand-600" : "text-muted"}`}
                  >
                    {day.getTime() === today.getTime() ? "Hari ini · " : ""}
                    {formatDayLong(day)}
                  </h3>
                  {list.map((x) => (
                    <SessionRow
                      key={x.key}
                      session={x}
                      status={sessionStatus(x, today, s.lastDay)}
                      when={whenLabel(x)}
                    />
                  ))}
                </div>
              ))}
            </div>
          </details>
        );
      })}

      {unscheduled.length > 0 && (
        <Notice tone="warn">
          {unscheduled.length} pertemuan bulan ini belum kebagian jam di jadwal kelas. Beri tahu admin
          agar jam kelas ditambah.
        </Notice>
      )}

      {month === 1 && s.level === "C" && months.length > 1 && (
        <Notice tone="warn">
          Mulai bulan 2 (Modul 1–5) kamu belajar di Kelas A atau B sesuai hasil try out penempatan. Materi
          menyesuaikan setelah admin menetapkan kelasmu.
        </Notice>
      )}
    </SiswaShell>
  );
}

/** Kelompokkan pertemuan per tanggal (urutan sudah berdasarkan tanggal dan jam). */
function byDate(list: ScheduledSession[]): [Date, ScheduledSession[]][] {
  const out: [Date, ScheduledSession[]][] = [];
  for (const x of list) {
    const last = out.at(-1);
    if (last && last[0].getTime() === x.date!.getTime()) last[1].push(x);
    else out.push([x.date!, [x]]);
  }
  return out;
}
