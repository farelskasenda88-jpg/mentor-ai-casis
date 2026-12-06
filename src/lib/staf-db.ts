import "server-only";
import { db } from "./db";
import { SUBJECT_LABEL } from "./jadwal";

export const KIND_TEXT = { KUIS: "Kuis", TRYOUT: "Try out", SIMULASI: "Simulasi cepat" } as const;

export type ItemOption = { id: string; label: string; subject: string };

/** Pilihan materi silabus untuk menautkan kuis/try out. */
export async function itemOptions(programId: string): Promise<ItemOption[]> {
  const items = await db.syllabusItem.findMany({
    where: { programId },
    orderBy: [{ month: "asc" }, { subject: "asc" }, { position: "asc" }],
    select: { id: true, month: true, subject: true, kind: true, topic: true },
  });
  return items.map((i) => ({
    id: i.id,
    subject: i.subject,
    label: `Bln ${i.month} · ${SUBJECT_LABEL[i.subject]} · ${i.kind === "TRYOUT" ? "Try out: " : ""}${i.topic}`,
  }));
}
