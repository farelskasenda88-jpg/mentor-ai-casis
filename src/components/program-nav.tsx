import Link from "next/link";

// Menu halaman sebuah program di panel admin/pelatih.

// Tiap menu punya warna sendiri (sama seperti menu siswa) agar mudah diingat:
// Paket/kelas biru, Bahan belajar kuning, Bank soal merah, Kuis hijau, Nilai ungu.
const TABS = [
  { id: "atur", path: "", label: "Paket, kelas & silabus", adminOnly: true },
  { id: "materi", path: "/materi", label: "Bahan belajar", adminOnly: false },
  { id: "soal", path: "/soal", label: "Bank soal", adminOnly: false },
  { id: "kuis", path: "/kuis", label: "Kuis & try out", adminOnly: false },
  { id: "nilai", path: "/nilai", label: "Rekap nilai & penempatan", adminOnly: false },
] as const;

export const PROGRAM_TAB_COLOR = {
  atur: { on: "border-rb-blue bg-rb-blue text-white", off: "bg-white border-rb-blue/40 text-rb-blue hover:bg-brand-50", dot: "bg-rb-blue", bar: "bg-rb-blue" },
  materi: { on: "border-rb-yellow bg-rb-yellow text-rb-black", off: "bg-white border-rb-yellow text-[#7a4f00] hover:bg-warn-50", dot: "bg-rb-yellow", bar: "bg-rb-yellow" },
  soal: { on: "border-rb-red bg-rb-red text-white", off: "bg-white border-rb-red/40 text-rb-red hover:bg-danger-50", dot: "bg-rb-red", bar: "bg-rb-red" },
  kuis: { on: "border-ok-700 bg-ok-700 text-white", off: "bg-white border-ok-700/40 text-ok-700 hover:bg-ok-50", dot: "bg-ok-700", bar: "bg-ok-700" },
  nilai: { on: "border-grape-600 bg-grape-600 text-white", off: "bg-white border-grape-600/40 text-grape-600 hover:bg-grape-50", dot: "bg-grape-600", bar: "bg-grape-600" },
} as const;

export type ProgramTab = (typeof TABS)[number]["id"];

export function ProgramNav({
  slug,
  name,
  active,
  isAdmin,
}: {
  slug: string;
  name: string;
  active: ProgramTab;
  isAdmin: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <Link href={isAdmin ? "/admin" : "/pelatih"} className="text-sm font-semibold text-brand-600 underline">
        ← {isAdmin ? "Panel admin" : "Kelas saya"}
      </Link>
      <h1 className="flex items-center gap-2.5 text-2xl font-extrabold">
        <span aria-hidden className={`h-7 w-2 rounded-full ${PROGRAM_TAB_COLOR[active].bar}`} />
        Program {name}
      </h1>
      <nav aria-label="Menu program" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {TABS.filter((t) => isAdmin || !t.adminOnly).map((t) => {
          const on = t.id === active;
          const c = PROGRAM_TAB_COLOR[t.id];
          return (
            <Link
              key={t.id}
              href={`/admin/program/${slug}${t.path}`}
              aria-current={on ? "page" : undefined}
              className={`flex h-10 shrink-0 items-center gap-2 rounded-full border-2 px-4 text-sm font-bold ${
                on ? `${c.on} shadow-[3px_3px_0_var(--color-rb-black)]` : c.off
              }`}
            >
              {!on && <span aria-hidden className={`size-2.5 rounded-full ${c.dot}`} />}
              {t.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
