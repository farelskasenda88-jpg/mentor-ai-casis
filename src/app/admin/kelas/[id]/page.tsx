import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { formatDateId } from "@/lib/date";
import {
  SUBJECTS,
  SUBJECT_LABEL,
  WEEKDAY_LABEL,
  buildSchedule,
  dateKey,
  monthLabel,
  summarize,
  todayDate,
  weekdayOf,
  type Level,
} from "@/lib/jadwal";
import { loadSyllabus } from "@/lib/jadwal-db";
import { deleteClassSlot } from "@/app/actions/otak";
import { setClassCoaches } from "@/app/actions/nilai";
import { AppShell } from "@/components/app-shell";
import { Card, Notice } from "@/components/ui";
import { ClassStartForm, SlotForm } from "../../otak-forms";

export const metadata: Metadata = { title: "Kelas" };

const LEVEL_LABEL = { C: "Kelas C", A: "Kelas A", B: "Kelas B" } as const;
const KIND_BADGE = { MATERI: null, TRYOUT: "Try out", PEMBAHASAN: "Pembahasan" } as const;

export default async function KelasPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tingkat?: string; bulan?: string; paket?: string }>;
}) {
  const user = await requireRole("ADMIN");
  const { id } = await params;
  const sp = await searchParams;
  const cls = await db.classGroup.findUnique({
    where: { id },
    include: {
      program: { include: { packages: { where: { active: true }, orderBy: [{ deliveryMode: "asc" }, { durationMonths: "asc" }] } } },
      slots: { orderBy: [{ weekday: "asc" }, { startTime: "asc" }] },
      coaches: { select: { id: true } },
      _count: { select: { enrollments: true } },
    },
  });
  if (!cls) notFound();
  const pelatih = await db.user.findMany({
    where: { role: "PELATIH", status: "AKTIF" },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  const coachIds = new Set(cls.coaches.map((c) => c.id));

  // ---- pratinjau ----
  const level: Level = sp.tingkat === "B" ? "B" : sp.tingkat === "C" ? "C" : "A";
  const packages = cls.program.packages;
  // Jadwal hanya bergantung pada durasi paket, jadi pratinjau cukup per durasi.
  const durations = [...new Map(packages.map((p) => [p.durationMonths, p])).values()].sort(
    (a, b) => a.durationMonths - b.durationMonths,
  );
  const pkg = durations.find((p) => p.id === sp.paket) ?? durations.find((p) => p.durationMonths === 6) ?? durations.at(-1) ?? null;
  const months = pkg?.durationMonths ?? 6;
  // Kelas mandiri: pratinjau seolah siswa mulai Senin depan.
  const today = todayDate();
  const nextMonday = new Date(today);
  nextMonday.setUTCDate(today.getUTCDate() + ((8 - weekdayOf(today)) % 7 || 7));
  const previewStart = cls.mode === "ANGKATAN" && cls.startDate ? cls.startDate : nextMonday;
  const items = await loadSyllabus(cls.programId);
  const sessions = buildSchedule({ startDate: previewStart, durationMonths: months, level, items, slots: cls.slots });
  const summary = summarize(sessions);
  const unscheduled = sessions.filter((s) => !s.date).length;
  const shownMonth = Math.min(Math.max(Number(sp.bulan) || 1, 1), Math.max(1, ...summary.map((r) => r[0])));
  const monthSessions = sessions.filter((s) => s.month === shownMonth && s.date);
  const byDate = new Map<string, typeof monthSessions>();
  for (const s of monthSessions) {
    const k = dateKey(s.date!);
    byDate.set(k, [...(byDate.get(k) ?? []), s]);
  }
  const usedSubjects = SUBJECTS.filter((s) => summary.some((r) => r[1][s].total > 0));
  const qs = (over: Record<string, string>) =>
    "?" + new URLSearchParams({ tingkat: level, bulan: String(shownMonth), ...(pkg ? { paket: pkg.id } : {}), ...over });

  return (
    <AppShell user={user} wide>
      <Link href={`/admin/program/${cls.program.slug}`} className="text-sm font-semibold text-brand-600 underline">
        ← Program {cls.program.name}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold">{cls.name}</h1>
        <p className="text-sm text-muted">
          {cls.mode === "ANGKATAN" ? "Angkatan: semua siswa mulai bersama" : "Mandiri: tiap siswa mulai dari tanggalnya sendiri"} ·{" "}
          {cls._count.enrollments} siswa
        </p>
      </div>

      <Card tone="daftar" className="flex flex-col gap-3">
        <h2 className="font-bold">Guru kelas ini</h2>
        <p className="text-xs text-muted">
          Guru yang dicentang bisa melihat nilai siswa kelas ini, mengisi nilai jasmani, menilai essay, dan mengunggah
          bahan belajar program {cls.program.name}.
        </p>
        {pelatih.length === 0 ? (
          <p className="text-sm text-muted">Belum ada akun guru aktif. Tambahkan di Panel admin.</p>
        ) : (
          <form action={setClassCoaches} className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <input type="hidden" name="classGroupId" value={cls.id} />
            {pelatih.map((p) => (
              <label key={p.id} className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="coachIds"
                  value={p.id}
                  defaultChecked={coachIds.has(p.id)}
                  className="size-5 accent-brand-600"
                />
                {p.name}
              </label>
            ))}
            <button className="h-11 rounded-xl border border-[#c9d2e3] bg-white px-4 text-sm font-semibold">Simpan</button>
          </form>
        )}
      </Card>

      {cls.mode === "ANGKATAN" && (
        <Card>
          <ClassStartForm classGroupId={cls.id} startDate={cls.startDate ? dateKey(cls.startDate) : ""} />
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card tone="daftar" className="flex flex-col gap-3 md:col-span-2">
          <h2 className="font-bold">Slot mingguan · {cls.slots.length} blok</h2>
          {cls.slots.length === 0 ? (
            <p className="text-sm text-muted">Belum ada slot. Tanpa slot, jadwal tidak bisa disusun.</p>
          ) : (
            <ul className="grid gap-x-6 text-sm sm:grid-cols-2">
              {cls.slots.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 border-b border-line py-2">
                  <span>
                    <strong>{WEEKDAY_LABEL[s.weekday]}</strong> {s.startTime}–{s.endTime} · {SUBJECT_LABEL[s.subject]}
                    {s.level && <span className="text-muted"> · {LEVEL_LABEL[s.level]}</span>}
                    {s.room && <span className="text-muted"> · {s.room}</span>}
                  </span>
                  <form action={deleteClassSlot}>
                    <input type="hidden" name="id" value={s.id} />
                    <button className="text-xs font-semibold text-danger-600 underline">Hapus</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card tone="isi" className="flex flex-col gap-3">
          <h2 className="font-bold">Tambah slot</h2>
          <SlotForm classGroupId={cls.id} />
        </Card>
      </div>

      <Card tone="langsung" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-bold">Pratinjau jadwal otomatis</h2>
          <p className="text-sm text-muted">
            {cls.mode === "ANGKATAN"
              ? `Mulai ${formatDateId(previewStart)}.`
              : `Contoh siswa yang mulai ${formatDateId(previewStart)}.`}{" "}
            Materi, kuis, dan try out tiap pertemuan terbuka mulai tanggal pertemuannya (WITA).
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {durations.map((p) => (
            <Link
              key={p.id}
              href={qs({ paket: p.id, bulan: "1" })}
              className={`rounded-full border px-3 py-1.5 font-semibold ${p.id === pkg?.id ? "border-brand-600 bg-brand-50" : "border-line"}`}
            >
              Paket {p.durationMonths} bulan
            </Link>
          ))}
          <span className="mx-1 self-center text-muted">|</span>
          {(["A", "B", "C"] as const).map((l) => (
            <Link
              key={l}
              href={qs({ tingkat: l })}
              className={`rounded-full border px-3 py-1.5 font-semibold ${l === level ? "border-brand-600 bg-brand-50" : "border-line"}`}
            >
              Siswa {LEVEL_LABEL[l]}
            </Link>
          ))}
        </div>
        {!pkg && <Notice tone="warn">Program ini belum punya paket aktif. Pratinjau memakai 6 bulan.</Notice>}
        {items.length === 0 && <Notice tone="warn">Program ini belum punya silabus.</Notice>}
        {unscheduled > 0 && (
          <Notice tone="warn">
            {unscheduled} pertemuan tidak kebagian slot. Tambah slot untuk bidang yang kurang (lihat tabel).
          </Notice>
        )}

        {summary.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-surface text-xs tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-2">BULAN BELAJAR</th>
                  <th className="px-3 py-2">TANGGAL</th>
                  {usedSubjects.map((s) => (
                    <th key={s} className="px-3 py-2">
                      {SUBJECT_LABEL[s].toUpperCase()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summary.map(([m, row]) => {
                  const ms = sessions.filter((s) => s.month === m && s.date);
                  return (
                    <tr key={m} className={`border-t border-line ${m === shownMonth ? "bg-brand-50" : ""}`}>
                      <td className="px-3 py-2 font-semibold">
                        <Link href={qs({ bulan: String(m) })} className="underline">
                          {monthLabel(m)}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-muted">
                        {ms.length ? `${formatDateId(ms[0].date!)} – ${formatDateId(ms.at(-1)!.date!)}` : "-"}
                      </td>
                      {usedSubjects.map((s) => (
                        <td key={s} className="px-3 py-2">
                          {row[s].total}
                          {row[s].unscheduled > 0 && (
                            <span className="font-bold text-danger-600"> ({row[s].unscheduled} tanpa slot)</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {byDate.size > 0 && (
          <div className="flex flex-col gap-3">
            <h3 className="font-bold">{monthLabel(shownMonth)}</h3>
            <ol className="grid gap-3 md:grid-cols-2">
              {[...byDate.entries()].map(([k, list]) => (
                <li key={k} className="rounded-xl border border-line p-3">
                  <p className="mb-1.5 text-sm font-bold">
                    {WEEKDAY_LABEL[weekdayOf(list[0].date!)]}, {formatDateId(list[0].date!)}
                  </p>
                  <ul className="flex flex-col gap-1.5 text-sm">
                    {list.map((s) => (
                      <li key={s.key} className="flex gap-2">
                        <span className="w-24 shrink-0 text-muted">
                          {s.startTime}–{s.endTime}
                        </span>
                        <span className="flex flex-col">
                          <span>
                            <span className="font-semibold">{SUBJECT_LABEL[s.subject]}</span> · {s.topic}
                            {s.parts > 1 && <span className="text-muted"> ({s.part}/{s.parts})</span>}
                            {KIND_BADGE[s.kind] && (
                              <span className="ml-1.5 rounded bg-gold-400 px-1.5 py-0.5 text-xs font-bold text-navy-900">
                                {KIND_BADGE[s.kind]}
                              </span>
                            )}
                          </span>
                          {s.emphasis && <span className="text-xs text-muted">Penekanan: {s.emphasis}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </div>
        )}
      </Card>
    </AppShell>
  );
}
