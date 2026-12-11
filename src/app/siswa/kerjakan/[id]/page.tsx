import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { answersOf, isPastDeadline, serverNow, asOptions, attemptQuestions, finalizeAttempt, idsOf } from "@/lib/kuis-db";
import { asKcConfig } from "@/lib/kecermatan";
import { ExamRunner, type ExamQuestion } from "./exam-runner";
import { KecermatanRunner } from "./kecermatan-runner";

export const metadata: Metadata = { title: "Mengerjakan" };

export default async function KerjakanPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("SISWA");
  const { id } = await params;
  const t = await db.attempt.findFirst({
    where: { id, studentId: user.id },
    include: { assessment: { select: { title: true, kecermatan: true } } },
  });
  if (!t) notFound();
  if (t.submittedAt) redirect(`/siswa/hasil/${t.id}`);
  const now = serverNow();
  if (isPastDeadline(t.deadline, now)) {
    await finalizeAttempt(t.id);
    redirect(`/siswa/hasil/${t.id}`);
  }

  const kc = asKcConfig(t.assessment.kecermatan);
  if (kc && t.seed != null) {
    // Kecermatan: hanya seed + pengaturan yang dikirim; soal dibuat di peramban.
    return (
      <KecermatanRunner
        attemptId={t.id}
        title={t.assessment.title}
        config={kc}
        seed={t.seed}
        startedAt={t.startedAt.getTime()}
        serverNow={now}
        initialAnswers={answersOf(t.answers)}
      />
    );
  }

  // Hanya teks, gambar, dan opsi yang dikirim ke browser: kunci, poin, dan pembahasan tetap di server.
  const questions: ExamQuestion[] = (await attemptQuestions(idsOf(t.questionIds))).map((q) => ({
    id: q.id,
    type: q.type,
    text: q.text,
    imageId: q.imageId,
    options: asOptions(q.options).map((o) => ({ label: o.label, text: o.text, imageId: o.imageId ?? null })),
  }));

  return (
    <ExamRunner
      attemptId={t.id}
      title={t.assessment.title}
      questions={questions}
      initialAnswers={answersOf(t.answers)}
      deadline={t.deadline.getTime()}
      serverNow={now}
    />
  );
}
