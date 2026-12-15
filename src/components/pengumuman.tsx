import { formatDateTimeWita } from "@/lib/date";
import { Icon } from "@/components/siswa-shell";

// Kolom Pengumuman di beranda siswa.
// Diisi dari pengumuman yang ditulis admin atau guru di halaman /pengumuman
// (untuk semua siswa, satu program, atau satu kelas).

export type PengumumanItem = {
  id: string;
  title: string;
  body: string;
  from: "ADMIN" | "GURU";
  date: Date;
};

const FROM_LABEL = { ADMIN: "Admin", GURU: "Guru" } as const;
const FROM_STYLE = { ADMIN: "bg-rb-red text-white", GURU: "bg-rb-blue text-white" } as const;

export function PengumumanCard({ items }: { items: PengumumanItem[] }) {
  return (
    <section
      aria-labelledby="judul-pengumuman"
      className="flex flex-col gap-2.5 rounded-2xl border-2 border-rb-yellow bg-white px-4 py-3.5"
    >
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-rb-yellow text-rb-black">
          <Icon size={20}>
            <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z" />
            <path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12" />
          </Icon>
        </span>
        <h2 id="judul-pengumuman" className="text-base font-extrabold">
          Pengumuman
        </h2>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted">
          Belum ada pengumuman. Pengumuman dari admin dan guru Rumah Binlat akan muncul di sini.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {items.map((p) => (
            <li key={p.id} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-center gap-2 text-[11px] text-muted">
                <span className={`rounded-full px-2 py-0.5 font-bold ${FROM_STYLE[p.from]}`}>
                  {FROM_LABEL[p.from]}
                </span>
                {formatDateTimeWita(p.date)} WITA
              </div>
              <strong className="text-sm leading-snug">{p.title}</strong>
              <p className="text-sm whitespace-pre-line text-ink">{p.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
