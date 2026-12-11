import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { SUBJECT_LABEL } from "@/lib/jadwal";
import { answersOf, isPastDeadline, asOptions, attemptQuestions, finalizeAttempt, idsOf, numbersOf, toGradable } from "@/lib/kuis-db";
import { asThresholds, evaluateThresholds, formatScore, gradeQuestion, weaknesses, type Breakdown } from "@/lib/penilaian";
import { youtubeEmbed } from "@/lib/materi";
import { CATEGORY_LABEL, PSIKO_LEVEL_LABEL, asPsikoLevel, evaluatePsikogram } from "@/lib/psikogram";
import { asKcConfig, gradeKecermatan } from "@/lib/kecermatan";
import { Card, Notice } from "@/components/ui";
import { KecermatanHasil } from "./kecermatan-hasil";
import { CheckIcon, Icon, SiswaShell } from "@/components/siswa-shell";

export const metadata: Metadata = { title: "Hasil" };

const dateTime = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Makassar",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function HasilPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("SISWA");
  const { id } = await params;
  let t = await db.attempt.findFirst({ where: { id, studentId: user.id } });
  if (!t) notFound();
  if (!t.submittedAt) {
    if (!isPastDeadline(t.deadline)) redirect(`/siswa/kerjakan/${t.id}`);
    t = (await finalizeAttempt(t.id))!;
  }
  const a = await db.assessment.findUniqueOrThrow({ where: { id: t.assessmentId } });
  const kc = asKcConfig(a.kecermatan);
  if (kc && t.seed != null) {
    return (
      <KecermatanHasil
        title={a.title}
        config={kc}
        result={gradeKecermatan(kc, t.seed, answersOf(t.answers))}
        psiko={evaluatePsikogram(t.breakdown as Breakdown | null, asPsikoLevel(a.psikoLevel) ?? "BINTARA")}
        submittedText={t.submittedAt ? dateTime.format(t.submittedAt) : "-"}
      />
    );
  }
  const questions = await attemptQuestions(idsOf(t.questionIds));
  const answers = answersOf(t.answers);
  const essay = numbersOf(t.essayPoints);
  const breakdown = (t.breakdown ?? {}) as Breakdown;
  const cats = weaknesses(breakdown, 1);
  const score = t.score ?? 0;
  const skd = evaluateThresholds(breakdown, asThresholds(a.thresholds));
  const psiko = evaluatePsikogram(breakdown, asPsikoLevel(a.psikoLevel));

  const header = (
    <header className="flex flex-col gap-3 bg-navy-900 px-5 pt-[max(14px,env(safe-area-inset-top))] pb-6 text-white">
      <Link href="/siswa/nilai" className="flex h-11 w-fit items-center gap-1 text-sm font-semibold text-[#b8c2d6]">
        <Icon size={18}>
          <path d="M15 18l-6-6 6-6" />
        </Icon>
        Kuis & nilai
      </Link>
      <span className="text-xs font-bold tracking-wide text-gold-400 uppercase">
        {SUBJECT_LABEL[a.subject]} · {a.kind === "TRYOUT" ? "Try out" : "Kuis"}
      </span>
      <h1 className="text-xl leading-snug font-extrabold">{a.title}</h1>
      {psiko && (
        <span
          className={`w-fit rounded-full px-3 py-1 text-sm font-extrabold ${psiko.ms ? "bg-ok-700 text-white" : "bg-danger-600 text-white"}`}
        >
          {psiko.ms ? "MS · Memenuhi Syarat" : "TMS · Tidak Memenuhi Syarat"} · posisi {psiko.position}
        </span>
      )}
      {skd && (
        <span
          className={`w-fit rounded-full px-3 py-1 text-sm font-extrabold ${skd.pass ? "bg-ok-700 text-white" : "bg-danger-600 text-white"}`}
        >
          {skd.pass ? "LULUS ambang batas" : "TIDAK LULUS ambang batas"}
        </span>
      )}
      <div className="flex items-end gap-3">
        {skd ? (
          <span className="text-5xl font-extrabold text-gold-400">
            {skd.got}
            <span className="text-xl text-[#b8c2d6]"> / {skd.max}</span>
          </span>
        ) : (
          <span className={`text-5xl font-extrabold ${score >= 61 ? "text-gold-400" : "text-white"}`}>{formatScore(t.score)}</span>
        )}
        <span className="pb-1.5 text-sm text-[#b8c2d6]">
          {t.correct ?? 0} dari {questions.length} soal tepat
          <br />
          Dikumpulkan {t.submittedAt ? dateTime.format(t.submittedAt) : "-"} WITA
        </span>
      </div>
    </header>
  );

  return (
    <SiswaShell active="nilai" header={header}>
      {t.needsGrading && <Notice tone="info">Ada jawaban essay yang sedang dinilai guru. Nilai bisa berubah.</Notice>}

      {skd && (
        <Card className="flex flex-col gap-2.5">
          <h2 className="text-sm font-extrabold">Nilai per subtes</h2>
          <table className="w-full border-collapse text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-1.5">SUBTES</th>
                <th className="py-1.5 text-right">NILAI</th>
                <th className="py-1.5 text-right">AMBANG</th>
                <th className="py-1.5 text-right">KET.</th>
              </tr>
            </thead>
            <tbody>
              {skd.rows.map((r) => (
                <tr key={r.category} className="border-t border-line">
                  <td className="py-2 font-semibold">{r.category}</td>
                  <td className="py-2 text-right">
                    <strong>{r.got}</strong>
                    <span className="text-xs text-muted"> / {r.max}</span>
                  </td>
                  <td className="py-2 text-right">{r.min}</td>
                  <td className={`py-2 text-right font-bold ${r.pass ? "text-ok-700" : "text-danger-600"}`}>
                    {r.pass ? "Lulus" : "Belum"}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-line">
                <td className="py-2 font-extrabold">Total</td>
                <td className="py-2 text-right font-extrabold">
                  {skd.got}
                  <span className="text-xs font-normal text-muted"> / {skd.max}</span>
                </td>
                <td />
                <td className={`py-2 text-right font-extrabold ${skd.pass ? "text-ok-700" : "text-danger-600"}`}>
                  {skd.pass ? "LULUS" : "TIDAK LULUS"}
                </td>
              </tr>
            </tbody>
          </table>
          {!skd.pass && (
            <p className="text-xs text-muted">Harus mencapai ambang di setiap subtes. Fokuskan latihan pada subtes yang belum lulus.</p>
          )}
        </Card>
      )}

      {psiko && (
        <Card className="flex flex-col gap-2.5">
          <h2 className="text-sm font-extrabold">Psikogram · {PSIKO_LEVEL_LABEL[psiko.level]}</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-1.5">ASPEK</th>
                  <th className="py-1.5 text-right">RS</th>
                  <th className="py-1.5 text-right">WS</th>
                  <th className="py-1.5 text-right">KATEGORI</th>
                  <th className="py-1.5 text-right">BOBOT</th>
                </tr>
              </thead>
              <tbody>
                {psiko.rows.map((r) => (
                  <tr key={r.aspect} className="border-t border-line">
                    <td className="py-2 font-semibold">{r.aspect}</td>
                    <td className="py-2 text-right">
                      {r.rs}
                      <span className="text-xs text-muted">/{r.max}</span>
                    </td>
                    <td className="py-2 text-right">{r.ws.toLocaleString("id-ID")}</td>
                    <td
                      className={`py-2 text-right font-bold ${r.category === "KS" || r.category === "K" ? "text-danger-600" : r.category === "C" ? "text-warn-800" : "text-ok-700"}`}
                      title={CATEGORY_LABEL[r.category]}
                    >
                      {r.category}
                    </td>
                    <td className="py-2 text-right">{r.weight}</td>
                  </tr>
                ))}
                <tr className="border-t border-line">
                  <td className="py-2 font-extrabold" colSpan={3}>
                    Nilai psikogram {psiko.total} → posisi {psiko.position} (kategori {psiko.label})
                  </td>
                  <td className={`py-2 text-right font-extrabold ${psiko.ms ? "text-ok-700" : "text-danger-600"}`} colSpan={2}>
                    {psiko.ms ? "MS" : "TMS"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">
            B=baik, CB=cukup baik, C=cukup, K=kurang, KS=kurang sekali. MS bila posisi minimal 61 dan tidak ada aspek KS. WS
            dihitung linear dari RS (latihan, bukan norma resmi Polda).
            {psiko.partial && ` Aspek yang belum diujikan di tes ini: ${psiko.missing.join(", ")}; hasil adalah perkiraan.`}
          </p>
        </Card>
      )}

      {cats.length > 1 && !skd && !psiko && (
        <Card className="flex flex-col gap-2.5">
          <h2 className="text-sm font-extrabold">Per jenis soal</h2>
          {cats.map((c) => (
            <div key={c.category} className="flex flex-col gap-1">
              <span className="flex justify-between text-sm">
                <span>{c.category}</span>
                <strong>{c.percent}%</strong>
              </span>
              <span className="h-2 rounded bg-surface">
                <span
                  className={`block h-2 rounded ${c.percent < 61 ? "bg-danger-600" : "bg-ok-700"}`}
                  style={{ width: `${Math.max(c.percent, 2)}%` }}
                />
              </span>
            </div>
          ))}
        </Card>
      )}

      {!a.showReview ? (
        <Notice tone="info">Kunci jawaban dan pembahasan akan dibuka guru setelah semua siswa selesai.</Notice>
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-extrabold">Pembahasan</h2>
          {questions.map((q, i) => {
            const r = gradeQuestion(toGradable(q), answers[q.id], essay[q.id]);
            const mine = new Set((answers[q.id] ?? "").split(","));
            const key = new Set((q.answer ?? "").split(","));
            const options = asOptions(q.options);
            const topPoints = Math.max(0, ...options.map((o) => o.points ?? 0));
            const video = q.videoUrl ? youtubeEmbed(q.videoUrl) : null;
            return (
              <Card key={q.id} className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-muted">
                    Soal {i + 1} · {q.category}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      r.got == null
                        ? "bg-warn-50 text-warn-800"
                        : r.correct
                          ? "bg-ok-50 text-ok-700"
                          : answers[q.id]
                            ? "bg-danger-50 text-danger-600"
                            : "bg-surface text-muted"
                    }`}
                  >
                    {r.got == null ? "Dinilai guru" : q.type === "POIN" ? `${r.got}/${r.max} poin` : r.correct ? "Benar" : answers[q.id] ? "Salah" : "Kosong"}
                  </span>
                </div>
                <p className="text-sm leading-relaxed whitespace-pre-line">{q.text}</p>
                {q.imageId && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/berkas/${q.imageId}`} alt={`Gambar soal ${i + 1}`} className="max-h-64 rounded-lg object-contain" />
                )}
                {q.type === "ESSAY" ? (
                  <p className="rounded-lg bg-surface p-2.5 text-sm whitespace-pre-line">{answers[q.id] || "(tidak dijawab)"}</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {options.map((o) => {
                      // Soal berpoin: pilihan berpoin tertinggi ditandai sebagai jawaban terbaik.
                      const right = q.type === "POIN" ? topPoints > 0 && o.points === topPoints : key.has(o.label);
                      const chosen = mine.has(o.label);
                      return (
                        <li
                          key={o.label}
                          className={`flex items-start gap-2 rounded-lg px-2.5 py-2 text-sm ${
                            right
                              ? "bg-ok-50 font-semibold text-ok-700"
                              : chosen
                                ? q.type === "POIN"
                                  ? "bg-warn-50 text-warn-800"
                                  : "bg-danger-50 text-danger-600"
                                : ""
                          }`}
                        >
                          <span className="w-4 shrink-0 font-bold">{o.label}</span>
                          <span className="grow">
                            {o.text}
                            {o.imageId && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={`/berkas/${o.imageId}`} alt={`Gambar opsi ${o.label}`} className="mt-1 max-h-32 rounded object-contain" />
                            )}
                            {o.points != null && <span className="text-xs text-muted"> · {o.points} poin</span>}
                          </span>
                          {chosen && <span className="shrink-0 text-xs font-bold">pilihanmu</span>}
                          {right && <CheckIcon />}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {q.explanation && (
                  <div className="rounded-lg border border-gold-400 bg-warn-50 p-2.5 text-sm leading-relaxed whitespace-pre-line">
                    <strong>Pembahasan: </strong>
                    {q.explanation}
                  </div>
                )}
                {q.videoUrl &&
                  (video ? (
                    <iframe
                      src={video}
                      title={`Video pembahasan soal ${i + 1}`}
                      className="aspect-video w-full rounded-lg"
                      allow="encrypted-media; picture-in-picture"
                      allowFullScreen
                      loading="lazy"
                    />
                  ) : (
                    <a href={q.videoUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-brand-600 underline">
                      Tonton video pembahasan
                    </a>
                  ))}
              </Card>
            );
          })}
        </section>
      )}
    </SiswaShell>
  );
}
