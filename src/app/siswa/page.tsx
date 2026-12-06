import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { formatDateId } from "@/lib/date";
import { SUBJECT_LABEL, WEEKDAY_LABEL, accessState, addDays, todayDate, weekdayOf } from "@/lib/jadwal";
import { loadEnrollmentSchedule } from "@/lib/jadwal-db";
import { AppShell } from "@/components/app-shell";
import { Card, Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Beranda" };

const LEVEL_LABEL = { C: "Kelas C (Dasar)", A: "Kelas A (Unggulan)", B: "Kelas B (Penguatan)" } as const;

// Tampilan sementara. Layar siswa lengkap sesuai mockup dikerjakan di langkah 3 (Mata).
export default async function SiswaPage() {
  const user = await requireRole("SISWA");
  const enrollments = await db.enrollment.findMany({ where: { studentId: user.id }, select: { id: true } });
  const schedules = (await Promise.all(enrollments.map((e) => loadEnrollmentSchedule(e.id, user.id)))).filter(
    (s) => s !== null,
  );
  const today = todayDate();
  const weekEnd = addDays(today, 6);

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-extrabold">Halo, {user.name.split(" ")[0]}</h1>
      {schedules.map((s) => {
        const ready = s.missing.length === 0;
        const ended = ready && s.lastDay! < today;
        const opened = s.sessions.filter((x) => accessState(x, today, s.lastDay!) === "terbuka").length;
        const upcoming = s.sessions.filter((x) => x.date && x.date >= today && x.date <= weekEnd);
        const notStarted = ready && s.start! > today;
        return (
          <div key={s.enrollmentId} className="flex flex-col gap-3">
            <Card className="flex flex-col gap-2">
              <span className="w-fit rounded-full bg-gold-400 px-3 py-1 text-xs font-extrabold text-navy-900">
                Program {s.programName}
              </span>
              {ready ? (
                <>
                  <p className="text-sm">
                    <strong>{s.packageName}</strong> · {s.className} · {LEVEL_LABEL[s.level]}
                  </p>
                  <p className="text-sm text-muted">
                    Belajar {formatDateId(s.start!)} – {formatDateId(s.lastDay!)}
                  </p>
                  {!ended && (
                    <p className="text-sm">
                      Materi terbuka: <strong>{opened}</strong> dari {s.sessions.length} pertemuan
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted">
                  Admin belum mengatur {s.missing.join(", ")}. Jadwal akan muncul otomatis setelah diatur.
                </p>
              )}
            </Card>

            {ended && <Notice tone="warn">Masa belajar paket ini sudah berakhir. Hubungi admin untuk perpanjangan.</Notice>}
            {notStarted && <Notice tone="info">Kelasmu mulai {formatDateId(s.start!)}. Sampai jumpa!</Notice>}

            {ready && !ended && upcoming.length > 0 && (
              <Card className="flex flex-col gap-3">
                <h2 className="font-bold">Jadwal 7 hari ke depan</h2>
                <ul className="flex flex-col divide-y divide-line text-sm">
                  {upcoming.map((x) => (
                    <li key={x.key} className="flex gap-3 py-2">
                      <span className="w-24 shrink-0 text-muted">
                        {x.date!.getTime() === today.getTime() ? "Hari ini" : WEEKDAY_LABEL[weekdayOf(x.date!)]}
                        <br />
                        {x.startTime}
                      </span>
                      <span className="flex flex-col">
                        <span className="font-semibold">{SUBJECT_LABEL[x.subject]}</span>
                        <span>
                          {x.topic}
                          {x.parts > 1 && <span className="text-muted"> ({x.part}/{x.parts})</span>}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        );
      })}
      <Notice tone="info">
        Materi, kuis, dan try out tiap pertemuan terbuka otomatis mulai hari pertemuannya, sesuai paket dan tanggal
        mulaimu.
      </Notice>
    </AppShell>
  );
}
