import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { canManageProgram } from "@/lib/akses";
import { SUBJECT_LABEL } from "@/lib/jadwal";
import { asOptions, finalizeExpired } from "@/lib/kuis-db";
import { asThresholds, evaluateThresholds, formatScore, type Breakdown, type ThresholdResult } from "@/lib/penilaian";
import { KIND_TEXT, itemOptions } from "@/lib/staf-db";
import { removeAssessmentQuestion, toggleAssessment } from "@/app/actions/kuis";
import { AppShell } from "@/components/app-shell";
import { Card, Notice } from "@/components/ui";
import { AddQuestionsForm, AssessmentSettingsForm, KecermatanSettingsForm, PsikoLevelForm, ThresholdForm } from "../../tangan-forms";
import { KC_ASPECTS, asKcConfig, kcJenisLabel, kcTotalItems, makeColumn, type KcConfig } from "@/lib/kecermatan";
import { KcChar } from "@/components/kc-char";
import { asPsikoLevel, evaluatePsikogram, type PsikoResult } from "@/lib/psikogram";

export const metadata: Metadata = { title: "Kuis" };

const dateTime = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Makassar",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function KuisDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ baru?: string }>;
}) {
  const user = await requireRole("ADMIN", "PELATIH");
  const { id } = await params;
  const { baru } = await searchParams;
  const a = await db.assessment.findUnique({
    where: { id },
    include: {
      program: true,
      syllabusItem: { select: { month: true, topic: true } },
      questions: {
        orderBy: { position: "asc" },
        include: { question: { select: { id: true, text: true, category: true, type: true, active: true, options: true } } },
      },
    },
  });
  if (!a || !(await canManageProgram(user, a.programId))) notFound();
  await finalizeExpired({ assessmentId: a.id });

  // Pelatih hanya melihat nilai siswa di kelas yang dipegangnya.
  const scope = user.role === "PELATIH" ? { enrollment: { classGroup: { coaches: { some: { id: user.id } } } } } : {};
  const [items, cats, attempts] = await Promise.all([
    itemOptions(a.programId),
    db.question.groupBy({
      by: ["category"],
      where: { programId: a.programId, subject: a.subject, active: true },
      _count: true,
      orderBy: { category: "asc" },
    }),
    db.attempt.findMany({
      where: { assessmentId: a.id, ...scope },
      orderBy: { startedAt: "desc" },
      include: { student: { select: { name: true } } },
      take: 300,
    }),
  ]);
  const kc = asKcConfig(a.kecermatan);
  const thresholds = asThresholds(a.thresholds);
  const psikoLevel = asPsikoLevel(a.psikoLevel);
  type Row = { name: string; best: number | null; skd: ThresholdResult | null; psiko: PsikoResult | null; count: number; last: Date | null; open: boolean; grading: boolean };
  const byStudent = new Map<string, Row>();
  for (const t of attempts) {
    const s = byStudent.get(t.studentId) ?? { name: t.student.name, best: null, skd: null, psiko: null, count: 0, last: null, open: false, grading: false };
    s.count++;
    if (t.submittedAt) {
      // Nilai yang dipakai = pengerjaan terakhir yang dikumpulkan.
      if (!s.last || t.submittedAt > s.last) {
        s.best = t.score;
        s.skd = evaluateThresholds(t.breakdown as Breakdown | null, thresholds);
        s.psiko = evaluatePsikogram(t.breakdown as Breakdown | null, psikoLevel);
        s.last = t.submittedAt;
      }
      if (t.needsGrading) s.grading = true;
    } else s.open = true;
    byStudent.set(t.studentId, s);
  }
  const students = [...byStudent.values()].sort((x, y) => (y.best ?? -1) - (x.best ?? -1));
  const inactiveQuestions = a.questions.filter((q) => !q.question.active).length;

  return (
    <AppShell user={user} wide>
      <Link href={`/admin/program/${a.program.slug}/kuis`} className="text-sm font-semibold text-brand-600 underline">
        ← Kuis & try out {a.program.name}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <h1 className="text-2xl font-extrabold">{a.title}</h1>
          <span className="text-sm text-muted">
            {kc
              ? `Tes kecermatan · ${kcJenisLabel(kc)} · ${kc.kolom} kolom · ${kcTotalItems(kc)} soal · ${kc.detik} detik/kolom`
              : `${KIND_TEXT[a.kind]} · ${SUBJECT_LABEL[a.subject]} · ${a.questions.length} soal · ${a.durationMinutes} menit`}{" "}
            ·{" "}
            {a.maxAttempts === 0 ? "boleh diulang" : `maks. ${a.maxAttempts}x`} ·{" "}
            {a.syllabusItem ? `terbuka bersama Bln ${a.syllabusItem.month} · ${a.syllabusItem.topic}` : "latihan bebas"}
          </span>
        </div>
        <form action={toggleAssessment} className="flex items-center gap-3">
          <input type="hidden" name="id" value={a.id} />
          <span className={`text-sm font-bold ${a.active ? "text-ok-700" : "text-muted"}`}>
            {a.active ? "Aktif (terlihat siswa)" : "Nonaktif"}
          </span>
          <button className="h-11 rounded-xl border border-[#c9d2e3] bg-white px-4 text-sm font-semibold">
            {a.active ? "Nonaktifkan" : "Aktifkan"}
          </button>
        </form>
      </div>
      {baru && (
        <Notice tone={Number(baru) > 0 ? "ok" : "warn"}>
          {Number(baru) > 0
            ? `Dibuat dengan ${baru} soal acak.`
            : "Dibuat tanpa soal: bank soal untuk bidang/kategori itu masih kosong. Tambahkan soal di bawah."}
        </Notice>
      )}
      {inactiveQuestions > 0 && (
        <Notice tone="warn">
          {inactiveQuestions} soal di kuis ini sudah dinonaktifkan di bank soal, tetapi tetap muncul di kuis ini. Hapus dari
          daftar bila perlu.
        </Notice>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card tone="nilai" className="flex flex-col gap-3 md:col-span-2">
          <h2 className="font-bold">Nilai siswa · {students.length}</h2>
          {students.length === 0 ? (
            <p className="text-sm text-muted">Belum ada yang mengerjakan.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-surface text-xs tracking-wide text-muted">
                  <tr>
                    <th className="px-3 py-2">SISWA</th>
                    <th className="px-3 py-2">NILAI TERAKHIR</th>
                    {thresholds.length > 0 && <th className="px-3 py-2">AMBANG BATAS</th>}
                    {psikoLevel && <th className="px-3 py-2">PSIKOGRAM</th>}
                    <th className="px-3 py-2">PENGERJAAN</th>
                    <th className="px-3 py-2">TERAKHIR</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-3 py-2 font-semibold">{s.name}</td>
                      <td className="px-3 py-2">
                        {formatScore(s.best)}
                        {s.grading && <span className="text-xs text-warn-800"> · essay belum dinilai</span>}
                      </td>
                      {thresholds.length > 0 && (
                        <td className="px-3 py-2">
                          {s.skd ? (
                            <span className="flex flex-col">
                              <strong className={s.skd.pass ? "text-ok-700" : "text-danger-600"}>
                                {s.skd.pass ? "Lulus" : "Tidak lulus"} · {s.skd.got}
                              </strong>
                              <span className="text-xs text-muted">{s.skd.rows.map((r) => `${r.category} ${r.got}`).join(" · ")}</span>
                            </span>
                          ) : (
                            "–"
                          )}
                        </td>
                      )}
                      {psikoLevel && (
                        <td className="px-3 py-2">
                          {s.psiko && kc ? (
                            <span className="text-xs">
                              {s.psiko.rows
                                .map((r) => `${r.aspect.replace(" Kerja", "")} ${r.category}`)
                                .join(" · ")}
                            </span>
                          ) : s.psiko ? (
                            <strong className={s.psiko.ms ? "text-ok-700" : "text-danger-600"}>
                              {s.psiko.ms ? "MS" : "TMS"} · posisi {s.psiko.position}
                              {s.psiko.partial && <span className="text-xs font-normal text-muted"> (perkiraan)</span>}
                            </strong>
                          ) : (
                            "–"
                          )}
                        </td>
                      )}
                      <td className="px-3 py-2">
                        {s.count}
                        {s.open && <span className="text-xs text-muted"> · sedang mengerjakan</span>}
                      </td>
                      <td className="px-3 py-2 text-muted">{s.last ? dateTime.format(s.last) : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <div className="flex flex-col gap-4">
          <Card tone="isi" className="flex flex-col gap-3">
            <h2 className="font-bold">Pengaturan</h2>
            <AssessmentSettingsForm
              items={items.filter((i) => i.subject === a.subject)}
              kecermatan={!!kc}
              value={{
                id: a.id,
                title: a.title,
                syllabusItemId: a.syllabusItemId ?? "",
                durationMinutes: a.durationMinutes,
                maxAttempts: a.maxAttempts,
                shuffle: a.shuffle,
                showReview: a.showReview,
              }}
            />
          </Card>
          {kc && (
            <Card tone="isi" className="flex flex-col gap-3">
              <h2 className="font-bold">Soal kecermatan</h2>
              <KecermatanSettingsForm assessmentId={a.id} value={kc} locked={attempts.length > 0} />
            </Card>
          )}
          {!kc && (
          <Card tone="isi" className="flex flex-col gap-3">
            <h2 className="font-bold">Ambang batas &amp; kelulusan</h2>
            <ThresholdForm
              assessmentId={a.id}
              value={thresholds}
              categories={[...new Set(a.questions.map((q) => q.question.category))]}
            />
          </Card>
          )}
          <Card tone="nilai" className="flex flex-col gap-3">
            <h2 className="font-bold">Psikogram Polri</h2>
            <PsikoLevelForm
              assessmentId={a.id}
              value={a.psikoLevel}
              categories={kc ? Object.values(KC_ASPECTS) : [...new Set(a.questions.map((q) => q.question.category))]}
            />
          </Card>
          {!kc && (
          <Card tone="isi" className="flex flex-col gap-3">
            <h2 className="font-bold">Tambah soal acak</h2>
            <AddQuestionsForm assessmentId={a.id} categories={cats.map((c) => ({ category: c.category, count: c._count }))} />
          </Card>
          )}
        </div>
      </div>

      {kc && <SoalKecermatan id={a.id} kc={kc} />}

      {!kc && (
      <Card tone="daftar" className="flex flex-col gap-3">
        <h2 className="font-bold">Soal di {KIND_TEXT[a.kind].toLowerCase()} ini · {a.questions.length}</h2>
        <ol className="flex flex-col divide-y divide-line">
          {a.questions.map((aq, i) => (
            <li key={aq.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
              <span className="flex min-w-0 flex-col">
                <span className="text-xs font-bold text-muted">
                  {i + 1}. {aq.question.category}
                  {!aq.question.active && " · nonaktif di bank soal"}
                  {asOptions(aq.question.options).length === 0 && " · essay"}
                </span>
                <span className="line-clamp-2">{aq.question.text}</span>
              </span>
              <form action={removeAssessmentQuestion}>
                <input type="hidden" name="id" value={aq.id} />
                <button className="min-h-11 shrink-0 text-sm font-semibold text-danger-600 underline">Hapus</button>
              </form>
            </li>
          ))}
        </ol>
      </Card>
      )}
    </AppShell>
  );
}

/** Daftar soal kecermatan: soal tetap ditampilkan semua, soal otomatis ditampilkan satu contoh. */
function SoalKecermatan({ id, kc }: { id: string; kc: KcConfig }) {
  const columns = kc.paket ?? [makeColumn(20261212, kc, 0)];
  return (
    <Card tone="daftar" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">
          {kc.paket ? `Soal kecermatan · ${kc.kolom} kolom · ${kcTotalItems(kc)} soal` : "Contoh soal (kolom 1)"}
        </h2>
        <a href={`/admin/kuis/${id}/soal-kecermatan.xlsx`} className="text-sm font-semibold text-brand-600 underline">
          {kc.paket ? "Unduh soal (Excel)" : "Unduh satu set soal acak (Excel)"}
        </a>
      </div>
      {!kc.paket && (
        <p className="text-sm text-muted">
          Soal dibuat otomatis dan berbeda untuk tiap siswa. Set acak yang diunduh bisa dicetak, atau diubah lalu diunggah
          sebagai soal tetap (Sumber soal: Soal sendiri dari file Excel).
        </p>
      )}
      <div className="flex flex-col gap-2">
        {columns.map((c, k) => (
          <details key={k} open={k === 0} className="rounded-xl border border-line">
            <summary className="cursor-pointer px-3 py-2 text-sm font-bold">
              Kolom {k + 1} · {c.items.length} soal
            </summary>
            <div className="flex flex-col gap-2 px-3 pb-3">
              <div className="grid grid-cols-5 border-2 border-rb-black text-center">
                {c.key.map((ch, i) => (
                  <span key={i} className="flex flex-col items-center border-r border-rb-black py-1 last:border-r-0">
                    <KcChar value={ch} size={ch.length > 1 && !ch.startsWith("s:") ? 13 : 22} />
                    <span className="w-full bg-rb-yellow text-xs font-bold">{"ABCDE"[i]}</span>
                  </span>
                ))}
              </div>
              <ol className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                {c.items.map((it, i) => (
                  <li key={i} className="flex items-center gap-1">
                    <span className="w-6 text-right text-xs text-muted">{i + 1}.</span>
                    {it.shown.map((ch, j) => (
                      <KcChar key={j} value={ch} size={16} />
                    ))}
                    <strong className="ml-1 text-rb-blue">{it.answer}</strong>
                  </li>
                ))}
              </ol>
            </div>
          </details>
        ))}
      </div>
    </Card>
  );
}
