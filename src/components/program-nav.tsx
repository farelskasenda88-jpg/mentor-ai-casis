import Link from "next/link";

// Menu halaman sebuah program di panel admin/pelatih.

const TABS = [
  { id: "atur", path: "", label: "Paket, kelas & silabus", adminOnly: true },
  { id: "materi", path: "/materi", label: "Bahan belajar", adminOnly: false },
  { id: "soal", path: "/soal", label: "Bank soal", adminOnly: false },
  { id: "kuis", path: "/kuis", label: "Kuis & try out", adminOnly: false },
  { id: "nilai", path: "/nilai", label: "Rekap nilai & penempatan", adminOnly: false },
] as const;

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
      <h1 className="text-2xl font-extrabold">Program {name}</h1>
      <nav aria-label="Menu program" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {TABS.filter((t) => isAdmin || !t.adminOnly).map((t) => {
          const on = t.id === active;
          return (
            <Link
              key={t.id}
              href={`/admin/program/${slug}${t.path}`}
              aria-current={on ? "page" : undefined}
              className={`flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-semibold ${
                on ? "border-navy-900 bg-navy-900 text-white" : "border-line bg-white text-ink hover:border-brand-600"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
