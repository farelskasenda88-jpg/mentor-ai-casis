import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { ageOn } from "@/lib/date";
import { formatPhone } from "@/lib/phone";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui";
import { ManualConsentForm, StaffForm, StaffRow } from "./forms";
import { ResetLinkForm } from "@/app/sandi-forms";

export const metadata: Metadata = { title: "Admin" };

const ROLE = { SISWA: "Siswa", WALI: "Wali", PELATIH: "Pelatih", ADMIN: "Admin" } as const;
const LINK_STATUS = { MENUNGGU: "Menunggu wali", DITOLAK: "Ditolak wali", DITARIK: "Ditarik wali", DISETUJUI: "Disetujui" } as const;

export default async function AdminPage() {
  const user = await requireRole("ADMIN");
  const [counts, pending, programs, staff] = await Promise.all([
    db.user.groupBy({ by: ["role"], where: { status: "AKTIF" }, _count: true }),
    db.guardianLink.findMany({
      where: { status: { in: ["MENUNGGU", "DITOLAK", "DITARIK"] } },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        student: {
          select: { name: true, birthDate: true, enrollments: { select: { program: { select: { name: true } } } } },
        },
      },
    }),
    db.program.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { enrollments: true, packages: true, classGroups: true, syllabusItems: true } } },
    }),
    db.user.findMany({
      where: { role: { in: ["ADMIN", "PELATIH"] } },
      orderBy: [{ role: "asc" }, { name: "asc" }],
      select: { id: true, name: true, phone: true, role: true, status: true },
    }),
  ]);
  const count = (r: keyof typeof ROLE) => counts.find((c) => c.role === r)?._count ?? 0;

  return (
    <AppShell user={user} wide>
      <h1 className="text-2xl font-extrabold">Panel admin</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(["SISWA", "WALI", "PELATIH", "ADMIN"] as const).map((r) => (
          <Card key={r} className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">{ROLE[r]} aktif</span>
            <strong className="text-2xl">{count(r)}</strong>
          </Card>
        ))}
      </div>

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-bold">Menunggu persetujuan wali</h2>
          <span className="text-xs text-muted">Siswa di bawah 18 tahun</span>
        </div>
        {pending.length === 0 ? (
          <p className="text-sm text-muted">Tidak ada.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {pending.map((l) => (
              <li key={l.id} className="flex flex-col gap-2 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
                  <div className="flex flex-col">
                    <strong>{l.student.name}</strong>
                    <span className="text-muted">
                      {l.student.birthDate ? `${ageOn(l.student.birthDate)} th · ` : ""}
                      {l.student.enrollments.map((e) => e.program.name).join(", ")}
                    </span>
                    <span className="text-muted">
                      Wali: {l.guardianName} ({l.relationship ?? "-"}) · {formatPhone(l.guardianPhone)}
                    </span>
                  </div>
                  <span className="rounded-full bg-warn-50 px-2.5 py-1 text-xs font-bold text-warn-800">
                    {LINK_STATUS[l.status]}
                  </span>
                </div>
                <ManualConsentForm linkId={l.id} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="flex flex-col gap-3 overflow-hidden rounded-2xl border border-line bg-white">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
          <h2 className="font-bold">Program</h2>
          <span className="text-xs text-muted">Klik nama program untuk mengatur paket, kelas, jadwal, dan silabus</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-surface text-xs tracking-wide text-muted">
              <tr>
                <th className="px-4 py-2.5">PROGRAM</th>
                <th className="px-4 py-2.5">PENDAFTAR</th>
                <th className="px-4 py-2.5">PAKET</th>
                <th className="px-4 py-2.5">KELAS</th>
                <th className="px-4 py-2.5">SILABUS</th>
                <th className="px-4 py-2.5">STATUS</th>
              </tr>
            </thead>
            <tbody>
              {programs.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="px-4 py-2.5 font-semibold">
                    <Link href={`/admin/program/${p.slug}`} className="text-brand-600 underline">
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">{p._count.enrollments}</td>
                  <td className="px-4 py-2.5">{p._count.packages}</td>
                  <td className="px-4 py-2.5">{p._count.classGroups}</td>
                  <td className="px-4 py-2.5">{p._count.syllabusItems ? "Ada" : "Belum"}</td>
                  <td className="px-4 py-2.5">{p.active ? "Dibuka" : "Ditutup"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <h2 className="font-bold">Akun pelatih & admin</h2>
          <p className="text-xs text-muted">
            Mau pindah ke nomor admin resmi? Klik &quot;Ganti nomor HP&quot; pada akun Anda. Akun yang tidak dipakai lagi
            bisa dinonaktifkan oleh admin lain.
          </p>
          <ul className="flex flex-col divide-y divide-line text-sm">
            {staff.map((s) => (
              <StaffRow
                key={s.id}
                id={s.id}
                name={s.name}
                phoneLabel={formatPhone(s.phone)}
                roleLabel={ROLE[s.role]}
                active={s.status === "AKTIF"}
                isSelf={s.id === user.id}
              />
            ))}
          </ul>
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="font-bold">Tambah pelatih / admin</h2>
          <StaffForm />
        </Card>
      </div>

      <Card className="flex flex-col gap-3">
        <h2 className="font-bold">Atur ulang kata sandi (lupa sandi)</h2>
        <p className="text-xs text-muted">
          Untuk siswa, wali, atau staf yang lupa kata sandi. Sistem membuat tautan sekali pakai (24 jam) yang Anda
          kirim ke WhatsApp pemilik akun. Admin tidak pernah melihat atau menentukan kata sandi orang lain.
        </p>
        <ResetLinkForm />
      </Card>
    </AppShell>
  );
}
