import { db } from "@/lib/db";
import { appUrl } from "@/lib/consent";
import { buildIcs } from "@/lib/kalender";
import { isReady, loadPrimarySchedule } from "@/lib/siswa-db";

// Tautan langganan kalender pribadi siswa: /kalender/<token>.ics
// Sengaja TANPA login, karena Google Calendar / iPhone mengambilnya sendiri dari server mereka.
// Pengamannya: token acak 256-bit yang bisa direset siswa. Isinya hanya jadwal belajar,
// tanpa nama, nomor HP, atau nilai siswa (UU PDP: data minimal).

const notFound = () => new Response("Tidak ditemukan", { status: 404 });

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const token = (await ctx.params).token.replace(/\.ics$/, "");
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return notFound();

  const user = await db.user.findUnique({
    where: { calendarToken: token },
    select: { id: true, role: true, status: true },
  });
  if (!user || user.role !== "SISWA" || user.status !== "AKTIF") return notFound();

  const s = await loadPrimarySchedule(user.id);
  const body = isReady(s)
    ? buildIcs({ sessions: s.sessions, lastDay: s.lastDay, uidPrefix: s.enrollmentId, appUrl: appUrl() })
    : buildIcs({ sessions: [], lastDay: new Date(0), uidPrefix: "kosong", appUrl: appUrl() });

  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="jadwal-mentor-ai.ics"',
      "Cache-Control": "private, max-age=900",
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "no-referrer",
    },
  });
}
