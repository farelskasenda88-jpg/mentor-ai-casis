import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { ageOn, formatDateTimeWita } from "@/lib/date";
import { formatPhone } from "@/lib/phone";
import { STUDENT_STATUS_LABEL, loadStudents } from "@/lib/daftar-siswa-db";
import { AppShell } from "@/components/app-shell";
import { Card, Notice } from "@/components/ui";
import { StudentRow } from "./student-row";
import { TambahSiswa } from "./tambah-siswa";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Daftar siswa" };

const pill = (on: boolean) =>
  `flex h-9 items-center rounded-full border px-3 text-sm font-semibold ${on ? "border-brand-600 bg-brand-50 text-brand-600" : "border-line bg-white"}`;

export default async function DaftarSiswaPage({
  searchParams,
}: {
  searchParams: Promise<{ cari?: string; program?: string; status?: string; dihapus?: string }>;
}) {
  const user = await requireRole("ADMIN");
  const sp = await searchParams;
  const { students, programs } = await loadStudents(sp);
  // Semua program, termasuk yang pendaftarannya masih ditutup (mis. program kerja sama sekolah/dinas).
  const openPrograms = (
    await db.program.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, active: true } })
  ).map((p) => ({ id: p.id, name: p.active ? p.name : `${p.name} (pendaftaran ditutup)` }));
  const appUrl = (process.env.APP_URL ?? "https://mentoraicasis.com").replace(/\/$/, "");

  const qs = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ cari: sp.cari, program: sp.program, status: sp.status, ...over })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <AppShell user={user} wide>
      <Link href="/admin" className="text-sm font-semibold text-brand-600 underline">
        ← Panel admin
      </Link>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-extrabold">Daftar siswa · {students.length}</h1>
        <a
          href={`/admin/siswa/unduh${qs({})}`}
          className="flex h-10 items-center rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white"
        >
          Unduh untuk Excel (CSV)
        </a>
      </div>
      <p className="text-sm text-muted">
        Semua siswa yang mendaftar, terbaru di atas. Data ini bersifat rahasia (UU PDP): jangan dibagikan ke luar tim.
      </p>

      {sp.dihapus && <Notice tone="ok">Akun siswa dan seluruh datanya sudah dihapus permanen.</Notice>}

      <Card tone="isi" className="flex flex-col gap-3">
        <h2 className="font-bold">Tambah siswa</h2>
        <p className="text-sm text-muted">
          Untuk siswa tatap muka atau kerja sama sekolah/dinas. Sistem membuat sandi awal; siswa wajib menggantinya saat
          pertama masuk. Paket, kelas, dan tanggal mulai tetap diatur di halaman program.
        </p>
        <TambahSiswa programs={openPrograms} appUrl={appUrl} />
      </Card>

      <Card tone="isi" className="flex flex-col gap-3">
        <form className="flex flex-wrap gap-2">
          {sp.program && <input type="hidden" name="program" value={sp.program} />}
          {sp.status && <input type="hidden" name="status" value={sp.status} />}
          <input
            name="cari"
            defaultValue={sp.cari ?? ""}
            placeholder="Cari nama, nomor HP, atau email"
            className="h-10 min-w-0 flex-1 rounded-xl border border-line px-3 text-sm"
          />
          <button className="h-10 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white">Cari</button>
        </form>
        <div className="flex flex-wrap gap-2">
          <Link href={qs({ program: undefined })} className={pill(!sp.program)}>
            Semua program
          </Link>
          {programs.map((p) => (
            <Link key={p.slug} href={qs({ program: p.slug })} className={pill(sp.program === p.slug)}>
              {p.name}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={qs({ status: undefined })} className={pill(!sp.status)}>
            Semua status
          </Link>
          {Object.entries(STUDENT_STATUS_LABEL).map(([k, label]) => (
            <Link key={k} href={qs({ status: k })} className={pill(sp.status === k)}>
              {label}
            </Link>
          ))}
        </div>
      </Card>

      <Card tone="daftar">
        {students.length === 0 ? (
          <p className="text-sm text-muted">Tidak ada siswa yang cocok.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line text-sm">
            {students.map((s) => (
              <StudentRow
                key={s.id}
                id={s.id}
                name={s.name}
                status={s.status}
                statusLabel={STUDENT_STATUS_LABEL[s.status]}
                details={[
                  formatPhone(s.phone),
                  s.email ?? "tanpa email",
                  s.birthDate ? `${ageOn(s.birthDate)} th` : null,
                  `daftar ${formatDateTimeWita(s.createdAt)}`,
                  s.lastLoginAt ? `terakhir masuk ${formatDateTimeWita(s.lastLoginAt)}` : "belum pernah masuk",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                programs={
                  s.enrollments
                    .map((e) => [e.program.name, e.package?.name, e.classGroup?.name].filter(Boolean).join(" · "))
                    .join("; ") || "Belum ada program"
                }
              />
            ))}
          </ul>
        )}
        {students.length >= 500 && (
          <p className="mt-2 text-xs text-muted">Hanya 500 siswa terbaru yang ditampilkan. Gunakan pencarian.</p>
        )}
      </Card>
    </AppShell>
  );
}
