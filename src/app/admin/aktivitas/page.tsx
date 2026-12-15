import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { visibleActivity } from "@/lib/aktivitas";
import { AppShell } from "@/components/app-shell";
import { AktivitasList } from "@/components/aktivitas-list";
import { Card } from "@/components/ui";

export const metadata: Metadata = { title: "Riwayat aktivitas" };

const PAGE = 100;

export default async function AktivitasPage({ searchParams }: { searchParams: Promise<{ siapa?: string; hal?: string }> }) {
  const user = await requireRole("ADMIN");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.hal) || 1);
  const base = visibleActivity(user);
  const where = { ...base, ...(sp.siapa ? { actorId: sp.siapa } : {}) };
  const [rows, total, actors] = await Promise.all([
    db.activityLog.findMany({ where, orderBy: { createdAt: "desc" }, take: PAGE, skip: (page - 1) * PAGE }),
    db.activityLog.count({ where }),
    db.activityLog.groupBy({ by: ["actorId", "actorName"], where: base, _count: true, orderBy: { actorName: "asc" } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const q = (extra: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ siapa: sp.siapa, ...extra })) if (v) p.set(k, String(v));
    const s = p.toString();
    return s ? `?${s}` : "?";
  };

  return (
    <AppShell user={user} wide>
      <Link href="/admin" className="text-sm font-semibold text-brand-600 underline">
        ← Panel admin
      </Link>
      <h1 className="text-2xl font-extrabold">Riwayat aktivitas</h1>
      <p className="text-sm text-muted">
        Catatan otomatis setiap perubahan oleh admin dan guru: membuat akun, mengatur paket/kelas, mengunggah materi,
        membuat kuis, mengisi nilai, mencatat persetujuan orang tua. Catatan tidak bisa diubah atau dihapus dari aplikasi.
      </p>
      <nav aria-label="Saring menurut orang" className="flex flex-wrap gap-2">
        <Link
          href="?"
          className={`flex h-10 items-center rounded-full border px-4 text-sm font-semibold ${!sp.siapa ? "border-brand-600 bg-brand-50 text-brand-600" : "border-line bg-white"}`}
        >
          Semua
        </Link>
        {actors
          .filter((a) => a.actorId)
          .map((a) => (
            <Link
              key={a.actorId}
              href={`?siapa=${a.actorId}`}
              className={`flex h-10 items-center rounded-full border px-4 text-sm font-semibold ${sp.siapa === a.actorId ? "border-brand-600 bg-brand-50 text-brand-600" : "border-line bg-white"}`}
            >
              {a.actorName} ({a._count})
            </Link>
          ))}
      </nav>
      <Card tone="riwayat">
        <AktivitasList rows={rows} />
      </Card>
      {pages > 1 && (
        <div className="flex items-center gap-3 text-sm">
          {page > 1 && (
            <Link href={q({ hal: page - 1 })} className="font-semibold text-brand-600 underline">
              ← Lebih baru
            </Link>
          )}
          <span className="text-muted">
            Halaman {page} dari {pages}
          </span>
          {page < pages && (
            <Link href={q({ hal: page + 1 })} className="font-semibold text-brand-600 underline">
              Lebih lama →
            </Link>
          )}
        </div>
      )}
    </AppShell>
  );
}
