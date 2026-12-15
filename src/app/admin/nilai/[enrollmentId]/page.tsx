import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { isAdminRole, requireRole } from "@/lib/auth";
import { canSeeEnrollment } from "@/lib/akses";
import { SUBJECT_LABEL, monthLabel } from "@/lib/jadwal";
import { loadEnrollmentSchedule } from "@/lib/jadwal-db";
import { answersOf, enrollmentRecap, idsOf, numbersOf, placementFor } from "@/lib/kuis-db";
import { formatScore } from "@/lib/penilaian";
import { LEVEL_LABEL } from "@/lib/siswa";
import { applyPlacement } from "@/app/actions/nilai";
import { AppShell } from "@/components/app-shell";
import { Card, Notice, toneCls } from "@/components/ui";
import { EssayGradeForm, ManualScoreForm } from "../../tangan-forms";

export const metadata: Metadata = { title: "Nilai siswa" };

const KIND = { KUIS: "Kuis", TRYOUT: "Try out", MANUAL: "Dari guru" } as const;

export default async function NilaiSiswaStaf({ params }: { params: Promise<{ enrollmentId: string }> }) {
  const user = await requireRole("ADMIN", "PELATIH");
  const { enrollmentId } = await params;
  if (!(await canSeeEnrollment(user, enrollmentId))) notFound();
  const e = await db.enrollment.findUnique({
    where: { id: enrollmentId },
    include: { student: { select: { name: true } }, program: true, classGroup: { select: { id: true, name: true } } },
  });
  if (!e) notFound();
  const isAdmin = isAdminRole(user.role);

  const [recap, placement, schedule, manual, essays] = await Promise.all([
    enrollmentRecap(e.id),
    placementFor(e.id, e.programId, e.program.placementPassScore),
    loadEnrollmentSchedule(e.id),
    db.manualScore.findMany({ where: { enrollmentId: e.id } }),
    db.attempt.findMany({
      where: { enrollmentId: e.id, needsGrading: true, submittedAt: { not: null } },
      include: { assessment: { select: { title: true } } },
    }),
  ]);

  // Tes yang dinilai pelatih: semua try out jasmani + try out lain yang belum punya kuis online.
  const tryoutItems = new Map<string, { id: string; topic: string; month: number; subject: keyof typeof SUBJECT_LABEL }>();
  for (const s of schedule?.sessions ?? [])
    if (s.kind === "TRYOUT") tryoutItems.set(s.itemId, { id: s.itemId, topic: s.topic, month: s.month, subject: s.subject });
  const online = new Set(
    (
      await db.assessment.findMany({
        where: { programId: e.programId, syllabusItemId: { in: [...tryoutItems.keys()] }, active: true },
        select: { syllabusItemId: true },
      })
    ).map((a) => a.syllabusItemId),
  );
  const manualItems = [...tryoutItems.values()].filter((i) => i.subject === "JASMANI" || !online.has(i.id));

  const essayQuestions = essays.length
    ? await db.question.findMany({
        where: { id: { in: essays.flatMap((t) => idsOf(t.questionIds)) }, type: "ESSAY" },
        select: { id: true, text: true, answer: true, weight: true },
      })
    : [];

  return (
    <AppShell user={user} wide>
      <Link
        href={`/admin/program/${e.program.slug}/nilai${e.classGroup ? `?kelas=${e.classGroup.id}` : ""}`}
        className="text-sm font-semibold text-brand-600 underline"
      >
        ← Rekap nilai {e.program.name}
      </Link>
      <div className="flex flex-col">
        <h1 className="text-2xl font-extrabold">{e.student.name}</h1>
        <span className="text-sm text-muted">
          {e.program.name} · {e.classGroup?.name ?? "belum ada kelas"} · {LEVEL_LABEL[e.level]} · {recap.attemptsCount}{" "}
          pengerjaan
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card tone="nilai" className="flex flex-col gap-2">
          <h2 className="font-bold">Usulan penempatan</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {placement.parts.map((p) => (
              <li key={p.itemId} className="flex justify-between gap-2">
                <span>{p.label}</span>
                <strong>{formatScore(p.score)}</strong>
              </li>
            ))}
          </ul>
          {placement.status === "siap" ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">
                Rata-rata <strong>{formatScore(placement.average)}</strong> (ambang {e.program.placementPassScore}) → usul{" "}
                <strong>Kelas {placement.level}</strong>
              </span>
              {isAdmin &&
                (["A", "B"] as const).map((lv) => (
                  <form key={lv} action={applyPlacement}>
                    <input type="hidden" name="enrollmentId" value={e.id} />
                    <input type="hidden" name="level" value={lv} />
                    <button
                      disabled={e.level === lv}
                      className={`h-10 rounded-lg px-3 text-xs font-bold disabled:opacity-50 ${lv === placement.level ? "bg-brand-600 text-white" : "border border-[#c9d2e3] bg-white"}`}
                    >
                      {e.level === lv ? `Sudah Kelas ${lv}` : `Tetapkan Kelas ${lv}`}
                    </button>
                  </form>
                ))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              {placement.parts.length ? `Menunggu nilai: ${placement.missing.join(", ")}.` : "Silabus belum punya try out penempatan."}
            </p>
          )}
        </Card>
        <Card tone="penting" className="flex flex-col gap-2">
          <h2 className="font-bold">Titik lemah (dari semua kuis & try out)</h2>
          {recap.weak.length === 0 ? (
            <p className="text-sm text-muted">Belum cukup data (minimal 3 soal per kategori).</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {recap.weak.slice(0, 6).map((w) => (
                <li key={w.category} className="flex flex-col gap-1">
                  <span className="flex justify-between">
                    <span>{w.category}</span>
                    <strong className={w.percent < 61 ? "text-danger-600" : ""}>{w.percent}%</strong>
                  </span>
                  <span className="h-1.5 rounded bg-surface">
                    <span
                      className={`block h-1.5 rounded ${w.percent < 61 ? "bg-danger-600" : "bg-ok-700"}`}
                      style={{ width: `${Math.max(w.percent, 2)}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {manualItems.length > 0 && (
        <Card tone="isi" className="flex flex-col gap-3">
          <h2 className="font-bold">Nilai tes di luar aplikasi (diisi guru)</h2>
          <p className="text-xs text-muted">Skala 0–100. Kosongkan lalu Simpan untuk menghapus nilai.</p>
          <ul className="flex flex-col divide-y divide-line">
            {manualItems.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="flex flex-col">
                  <strong>{i.topic}</strong>
                  <span className="text-xs text-muted">
                    {SUBJECT_LABEL[i.subject]} · {monthLabel(i.month)}
                  </span>
                </span>
                <ManualScoreForm
                  enrollmentId={e.id}
                  syllabusItemId={i.id}
                  label={`Nilai ${i.topic}`}
                  value={manual.find((m) => m.syllabusItemId === i.id)?.score ?? null}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {essays.length > 0 && (
        <Card tone="penting" className="flex flex-col gap-3">
          <h2 className="font-bold">Essay menunggu dinilai</h2>
          {essays.map((t) => {
            const ans = answersOf(t.answers);
            const pts = numbersOf(t.essayPoints);
            return (
              <div key={t.id} className="flex flex-col gap-3 rounded-xl border border-line p-3">
                <strong className="text-sm">{t.assessment.title}</strong>
                {essayQuestions
                  .filter((q) => idsOf(t.questionIds).includes(q.id))
                  .map((q) => (
                    <div key={q.id} className="flex flex-col gap-1.5 text-sm">
                      <p className="font-semibold whitespace-pre-line">{q.text}</p>
                      <p className="rounded-lg bg-surface p-2 whitespace-pre-line">{ans[q.id] || "(tidak dijawab)"}</p>
                      {q.answer && <p className="text-xs text-muted">Contoh jawaban: {q.answer}</p>}
                      <EssayGradeForm attemptId={t.id} questionId={q.id} max={q.weight} value={pts[q.id] ?? null} />
                    </div>
                  ))}
              </div>
            );
          })}
        </Card>
      )}

      <div className={`overflow-hidden rounded-2xl border border-line bg-white ${toneCls("nilai")}`}>
        <h2 className="px-4 pt-4 pb-2 font-bold">Semua nilai</h2>
        {recap.rows.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted">Belum ada nilai.</p>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-surface text-xs tracking-wide text-muted">
              <tr>
                <th className="px-4 py-2">NAMA</th>
                <th className="px-4 py-2">JENIS</th>
                <th className="px-4 py-2">NILAI</th>
              </tr>
            </thead>
            <tbody>
              {recap.rows.map((r) => (
                <tr key={r.key} className="border-t border-line">
                  <td className="px-4 py-2">
                    {r.title}
                    <span className="text-xs text-muted"> · {SUBJECT_LABEL[r.subject]}</span>
                  </td>
                  <td className="px-4 py-2">{KIND[r.kind]}</td>
                  <td className="px-4 py-2 font-bold">
                    {formatScore(r.score)}
                    {r.needsGrading && <span className="text-xs font-normal text-warn-800"> · essay belum dinilai</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {!isAdmin && <Notice tone="info">Penetapan Kelas A/B dilakukan admin.</Notice>}
    </AppShell>
  );
}
