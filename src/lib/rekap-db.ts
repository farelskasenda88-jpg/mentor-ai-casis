import "server-only";
import { db } from "./db";
import type { CurrentUser } from "./auth";
import { finalizeExpired } from "./kuis-db";
import {
  latestScore,
  isPlacementItem,
  mergeBreakdowns,
  suggestPlacement,
  weaknesses,
  type Breakdown,
  type PlacementSuggestion,
} from "./penilaian";

// Rekap nilai banyak siswa sekaligus (panel admin & pelatih).

export type StudentSummary = {
  enrollmentId: string;
  studentId: string;
  name: string;
  className: string | null;
  classGroupId: string | null;
  level: "C" | "A" | "B";
  placedAt: Date | null;
  attempts: number;
  tryoutAverage: number | null;
  quizAverage: number | null;
  weakest: string | null;
  needsGrading: number;
  placement: PlacementSuggestion;
};

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null);

export async function programSummary(
  programId: string,
  passScore: number,
  user: CurrentUser,
  classGroupId?: string,
): Promise<StudentSummary[]> {
  const coachScope = user.role === "PELATIH" ? { classGroup: { coaches: { some: { id: user.id } } } } : {};
  const enrollments = await db.enrollment.findMany({
    where: { programId, ...(classGroupId ? { classGroupId } : {}), ...coachScope },
    orderBy: { student: { name: "asc" } },
    include: { student: { select: { id: true, name: true } }, classGroup: { select: { id: true, name: true } } },
    take: 500,
  });
  const ids = enrollments.map((e) => e.id);
  await finalizeExpired({ enrollmentId: { in: ids } });
  const [attempts, manual, items] = await Promise.all([
    db.attempt.findMany({
      where: { enrollmentId: { in: ids }, submittedAt: { not: null } },
      select: {
        enrollmentId: true,
        assessmentId: true,
        score: true,
        submittedAt: true,
        breakdown: true,
        needsGrading: true,
        assessment: { select: { kind: true, syllabusItemId: true } },
      },
    }),
    db.manualScore.findMany({ where: { enrollmentId: { in: ids } }, select: { enrollmentId: true, syllabusItemId: true, score: true } }),
    db.syllabusItem.findMany({
      where: { programId, month: 1, kind: "TRYOUT" },
      orderBy: [{ subject: "asc" }, { position: "asc" }],
      select: { id: true, month: true, kind: true, topic: true, outcome: true },
    }),
  ]);
  const placementItems = items.filter(isPlacementItem);

  return enrollments.map((e) => {
    const mine = attempts.filter((t) => t.enrollmentId === e.id);
    // Nilai terakhir tiap kuis/try out (bukan nilai terbaik).
    const best = new Map<string, { kind: string; score: number | null; at: Date }>();
    for (const t of mine) {
      const cur = best.get(t.assessmentId);
      if (t.submittedAt && (!cur || t.submittedAt > cur.at))
        best.set(t.assessmentId, { kind: t.assessment.kind, score: t.score, at: t.submittedAt });
    }
    const myManual = manual.filter((m) => m.enrollmentId === e.id);
    const tryoutScores = [
      ...[...best.values()].filter((b) => b.kind === "TRYOUT" && b.score != null).map((b) => b.score!),
      ...myManual.map((m) => m.score),
    ];
    const quizScores = [...best.values()].filter((b) => b.kind === "KUIS" && b.score != null).map((b) => b.score!);
    const weak = weaknesses(mergeBreakdowns(mine.map((t) => t.breakdown as Breakdown | null)));
    const parts = placementItems.map((i) => ({
      itemId: i.id,
      label: i.topic,
      score:
        myManual.find((m) => m.syllabusItemId === i.id)?.score ??
        latestScore(mine.filter((t) => t.assessment.syllabusItemId === i.id)),
    }));
    return {
      enrollmentId: e.id,
      studentId: e.student.id,
      name: e.student.name,
      className: e.classGroup?.name ?? null,
      classGroupId: e.classGroup?.id ?? null,
      level: e.level,
      placedAt: e.placedAt,
      attempts: mine.length,
      tryoutAverage: avg(tryoutScores),
      quizAverage: avg(quizScores),
      weakest: weak[0] && weak[0].percent < 70 ? `${weak[0].category} (${weak[0].percent}%)` : null,
      needsGrading: mine.filter((t) => t.needsGrading).length,
      placement: suggestPlacement(parts, passScore),
    };
  });
}
