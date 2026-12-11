import { requireRole } from "@/lib/auth";
import { TEMPLATE_ROWS as ROWS } from "@/lib/template-soal";

// Template bank soal (CSV) — isi sama dengan template Excel (.xlsx).
const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export async function GET() {
  await requireRole("ADMIN", "PELATIH");
  const csv = ROWS.map((r) => r.map(esc).join(",")).join("\r\n");
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="template-bank-soal-mentor-ai.csv"',
      "Cache-Control": "no-store",
    },
  });
}
