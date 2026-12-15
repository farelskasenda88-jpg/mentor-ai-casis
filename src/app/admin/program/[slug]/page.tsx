import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { dateKey, todayDate } from "@/lib/jadwal";
import { DELIVERY_LABEL, currentPrice, formatRupiah } from "@/lib/paket";
import { formatDateId } from "@/lib/date";
import { SUBJECTS, SUBJECT_LABEL, monthLabel } from "@/lib/jadwal";
import { togglePackage, toggleProgram } from "@/app/actions/otak";
import { AppShell } from "@/components/app-shell";
import { ProgramNav } from "@/components/program-nav";
import { Card, Notice, toneCls } from "@/components/ui";
import { ClassForm, EnrollmentForm, PackageForm, SyllabusImportForm } from "../../otak-forms";

export const metadata: Metadata = { title: "Program" };


export default async function ProgramPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ baru?: string }>;
}) {
  const user = await requireRole("ADMIN");
  const { slug } = await params;
  const sp = await searchParams;
  const program = await db.program.findUnique({
    where: { slug },
    include: {
      packages: { orderBy: [{ deliveryMode: "asc" }, { durationMonths: "asc" }, { name: "asc" }], include: { _count: { select: { enrollments: true } } } },
      classGroups: {
        orderBy: [{ active: "desc" }, { startDate: "desc" }, { name: "asc" }],
        include: { _count: { select: { enrollments: true, slots: true } } },
      },
      enrollments: {
        orderBy: { createdAt: "desc" },
        take: 200,
        include: { student: { select: { name: true, status: true } } },
      },
    },
  });
  if (!program) notFound();

  const syllabus = await db.syllabusItem.groupBy({
    by: ["month", "subject"],
    where: { programId: program.id },
    _sum: { sessions: true },
  });
  const months = [...new Set(syllabus.map((s) => s.month))].sort((a, b) => a - b);
  const cell = (m: number, s: string) => syllabus.find((x) => x.month === m && x.subject === s)?._sum.sessions ?? 0;
  const usedSubjects = SUBJECTS.filter((s) => syllabus.some((x) => x.subject === s));
  const totalSessions = syllabus.reduce((n, x) => n + (x._sum.sessions ?? 0), 0);

  const packageOptions = program.packages
    .filter((p) => p.active)
    .map((p) => ({ id: p.id, label: `${p.name} (${DELIVERY_LABEL[p.deliveryMode]}, ${p.durationMonths} bln${p.intensive ? ", padat" : ""})` }));
  const today = todayDate();
  const classOptions = program.classGroups
    .filter((c) => c.active)
    .map((c) => ({
      id: c.id,
      mode: c.mode,
      label: c.mode === "ANGKATAN" && c.startDate ? `${c.name} · mulai ${formatDateId(c.startDate)}` : `${c.name} · mandiri`,
    }));

  return (
    <AppShell user={user} wide>
      <ProgramNav slug={program.slug} name={program.name} active="atur" isAdmin />

      {sp.baru && (
        <Notice tone="ok">
          Program {program.name} sudah dibuat. Langkah berikutnya: tambah paket dan kelas di bawah, impor silabus bila ada,
          lalu klik &quot;Buka pendaftaran&quot;. Siswa juga bisa ditambahkan admin lewat menu Daftar siswa.
        </Notice>
      )}
      <form action={toggleProgram} className="flex flex-wrap items-center gap-3 text-sm">
        <input type="hidden" name="id" value={program.id} />
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${program.active ? "bg-ok-50 text-ok-700" : "bg-danger-50 text-danger-600"}`}>
          {program.active ? "Pendaftaran dibuka" : "Pendaftaran ditutup"}
        </span>
        <span className="text-muted">
          {program.active ? "Program tampil di halaman daftar siswa." : "Program tidak tampil di halaman daftar; admin tetap bisa menambah siswa."}
        </span>
        <button className="font-semibold text-brand-600 underline">{program.active ? "Tutup pendaftaran" : "Buka pendaftaran"}</button>
      </form>

      {/* ---------- Paket ---------- */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card tone="daftar" className="flex flex-col gap-3 md:col-span-2">
          <h2 className="font-bold">Paket</h2>
          {program.packages.length === 0 ? (
            <p className="text-sm text-muted">Belum ada paket.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {program.packages.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="flex flex-col">
                    <strong>{p.name}</strong>
                    <span className="text-muted">
                      {DELIVERY_LABEL[p.deliveryMode]} · {p.durationMonths} bulan{p.intensive ? " (padat: materi 2x lipat)" : ""} ·{" "}
                      {p.priceRupiah != null ? formatRupiah(p.priceRupiah) : "harga belum diisi"} · {p._count.enrollments}{" "}
                      siswa
                    </span>
                    {p.promoPriceRupiah != null && p.promoUntil && (
                      <span className={currentPrice(p, today).promo ? "text-ok-700" : "text-muted line-through"}>
                        {p.promoLabel ?? "Harga promo"}: {formatRupiah(p.promoPriceRupiah)} s.d. {formatDateId(p.promoUntil)}
                      </span>
                    )}
                  </span>
                  <form action={togglePackage} className="flex items-center gap-3">
                    <input type="hidden" name="id" value={p.id} />
                    <span className={`text-xs font-bold ${p.active ? "text-ok-700" : "text-muted"}`}>
                      {p.active ? "Dijual" : "Tidak dijual"}
                    </span>
                    <button className="text-sm font-semibold text-brand-600 underline">
                      {p.active ? "Hentikan" : "Jual lagi"}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">
            Paket N bulan membuka bulan belajar 1 sampai N dari silabus (1 bulan belajar = 4 minggu). Paket 1 bulan = Kelas
            C saja.
          </p>
        </Card>
        <Card tone="isi" className="flex flex-col gap-3">
          <h2 className="font-bold">Tambah paket</h2>
          <PackageForm programId={program.id} />
        </Card>
      </div>

      {/* ---------- Kelas ---------- */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card tone="daftar" className="flex flex-col gap-3 md:col-span-2">
          <h2 className="font-bold">Kelas</h2>
          {program.classGroups.length === 0 ? (
            <p className="text-sm text-muted">Belum ada kelas.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {program.classGroups.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="flex flex-col">
                    <strong>{c.name}</strong>
                    <span className="text-muted">
                      {c.mode === "ANGKATAN"
                        ? `Angkatan · mulai ${c.startDate ? formatDateId(c.startDate) : "-"}`
                        : "Mandiri · mulai per siswa"}{" "}
                      · {c._count.slots} slot/minggu · {c._count.enrollments} siswa
                    </span>
                  </span>
                  <Link href={`/admin/kelas/${c.id}`} className="font-semibold text-brand-600 underline">
                    Atur jadwal & pratinjau
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card tone="isi" className="flex flex-col gap-3">
          <h2 className="font-bold">Tambah kelas</h2>
          <ClassForm programId={program.id} />
        </Card>
      </div>

      {/* ---------- Silabus ---------- */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className={`flex flex-col gap-3 overflow-hidden rounded-2xl border border-line bg-white md:col-span-2 ${toneCls("daftar")}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
            <h2 className="font-bold">Silabus · {totalSessions} pertemuan</h2>
            {totalSessions > 0 && (
              <a href={`/admin/program/${program.slug}/silabus.csv`} className="text-sm font-semibold text-brand-600 underline">
                Unduh CSV
              </a>
            )}
          </div>
          {months.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-muted">Belum ada silabus. Impor file CSV di samping.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-surface text-xs tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2.5">BULAN BELAJAR</th>
                    {usedSubjects.map((s) => (
                      <th key={s} className="px-4 py-2.5">
                        {SUBJECT_LABEL[s].toUpperCase()}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m} className="border-t border-line">
                      <td className="px-4 py-2.5 font-semibold">{monthLabel(m)}</td>
                      {usedSubjects.map((s) => (
                        <td key={s} className="px-4 py-2.5">
                          {cell(m, s)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <Card tone="isi" className="flex flex-col gap-3">
          <h2 className="font-bold">Impor silabus</h2>
          <p className="text-xs text-muted">
            Kolom: bulan, bidang, jenis, modul, materi, sub_materi, pertemuan, capaian, penekanan_a, penekanan_b. Cara
            termudah: unduh CSV yang ada, ubah di Excel/Google Sheets, lalu unggah kembali.
          </p>
          <SyllabusImportForm programId={program.id} hasItems={totalSessions > 0} />
        </Card>
      </div>

      {/* ---------- Siswa ---------- */}
      <Card tone="daftar" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-bold">Siswa terdaftar · {program.enrollments.length}</h2>
          <span className="text-xs text-muted">Tentukan paket, kelas, dan tingkat. Jadwal siswa langsung terhitung.</span>
        </div>
        {program.enrollments.length === 0 ? (
          <p className="text-sm text-muted">Belum ada siswa di program ini.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {program.enrollments.map((e) => (
              <li key={e.id} className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <strong>{e.student.name}</strong>
                  <span className="text-muted">
                    {e.student.status === "AKTIF" ? "" : "Akun belum aktif · "}
                    {e.startDate && e.accessUntil
                      ? `Belajar ${formatDateId(e.startDate)} – ${formatDateId(e.accessUntil)}`
                      : "Jadwal belum lengkap"}
                    {e.joinedAt && ` · matrikulasi sejak ${formatDateId(e.joinedAt)}`}
                  </span>
                </div>
                <EnrollmentForm
                  enrollmentId={e.id}
                  packages={packageOptions}
                  classes={classOptions}
                  value={{
                    packageId: e.packageId ?? "",
                    classGroupId: e.classGroupId ?? "",
                    level: e.level,
                    startDate: e.startDate ? dateKey(e.startDate) : "",
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AppShell>
  );
}
