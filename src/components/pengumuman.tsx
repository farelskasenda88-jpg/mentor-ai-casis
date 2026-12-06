import type { AnnouncementItem } from "@/lib/pengumuman";

// Daftar pengumuman di beranda siswa. Isi panjang dilipat; siswa menekan judul untuk membuka.

const dateFmt = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Makassar", day: "numeric", month: "short" });

export function AnnouncementList({ items }: { items: AnnouncementItem[] }) {
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-2.5" aria-label="Pengumuman">
      <h2 className="text-base font-extrabold">Pengumuman</h2>
      {items.map((a, i) => (
        <details
          key={a.id}
          open={i === 0}
          className={`group rounded-2xl border bg-white px-4 py-3 ${a.pinned ? "border-gold-400" : "border-line"}`}
        >
          <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
            <span className="flex flex-col">
              <strong className="text-sm leading-snug">{a.title}</strong>
              <span className="text-xs text-muted">
                {a.pinned ? "Penting · " : ""}
                {dateFmt.format(a.createdAt)}
              </span>
            </span>
            <span className="shrink-0 text-xs font-bold text-brand-600 group-open:hidden">Baca</span>
          </summary>
          <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{a.body}</p>
          {a.url && (
            <a
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-sm font-bold text-brand-600 underline"
            >
              Buka tautan
            </a>
          )}
        </details>
      ))}
    </section>
  );
}
