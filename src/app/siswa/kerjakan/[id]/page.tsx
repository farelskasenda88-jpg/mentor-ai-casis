import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { answersOf, isPastDeadline, serverNow, asOptions, attemptQuestions, finalizeAttempt, idsOf } from "@/lib/kuis-db";
import { ExamRunner, type ExamQuestion } from "./exam-runner";

export const metadata: Metadata = { title: "Mengerjakan" };

export default async function KerjakanPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("SISWA");
  const { id } = await params;
  const t = await db.attempt.findFirst({
    where: { id, studentId: user.id },
    include: { assessment: { select: { title: true } } },
  });
  if (!t) notFound();
  if (t.submittedAt) redirect(`/siswa/hasil/${t.id}`);
  const now = serverNow();
  if (isPastDeadline(t.deadline, now)) {
    await finalizeAttempt(t.id);
    redirect(`/siswa/hasil/${t.id}`);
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
