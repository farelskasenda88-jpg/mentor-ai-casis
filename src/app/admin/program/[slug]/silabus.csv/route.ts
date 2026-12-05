import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { toSyllabusCsv } from "@/lib/silabus";

/** Unduh silabus program sebagai CSV (hanya admin). */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  await requireRole("ADMIN");
  const { slug } = await ctx.params;
  const program = await db.program.findUnique({ where: { slug } });
  if (!program) return new Response("Program tidak ditemukan", { status: 404 });
  const items = await db.syllabusItem.findMany({ where: { programId: program.id }, orderBy: { position: "asc" } });
  // BOM supaya Excel membaca huruf seperti "–" dan "≥" dengan benar.
  return new Response("﻿" + toSyllabusCsv(items), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="silabus-${program.slug}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
