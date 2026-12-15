import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { ageOn, formatDateId } from "@/lib/date";
import { addDays, todayDate } from "@/lib/jadwal";
import { formatPhone } from "@/lib/phone";
import { ROLE_LABEL, canManageStaff, creatableRoles } from "@/lib/peran";
import { guardianWhatsappUrl } from "@/lib/consent";
import { visibleActivity } from "@/lib/aktivitas";
import { ONLINE_MINUTES, onlineUsers, workingNow } from "@/lib/dasbor-db";
import { AppShell } from "@/components/app-shell";
import { AktivitasList } from "@/components/aktivitas-list";
import { Card, KPI_COLOR, toneCls } from "@/components/ui";
import { ManualConsentForm, StaffForm, StaffRow } from "./forms";
import { ResetLinkForm } from "@/app/sandi-forms";

export const metadata: Metadata = { title: "Admin" };

const LINK_STATUS = { MENUNGGU: "Menunggu orang tua", DITOLAK: "Ditolak orang tua", DITARIK: "Ditarik orang tua", DISETUJUI: "Disetujui" } as const;
const KIND = { KUIS: "Kuis", TRYOUT: "Try out" } as const;
const EXPIRING_DAYS = 14;

export default async function AdminPage() {
  const user = await requireRole("ADMIN");
  const isSuper = user.role === "SUPERADMIN";
  // Keberadaan Super Admin tidak ditampilkan kepada admin operasional.
  const hideSuper = isSuper ? {} : { role: { not: "SUPERADMIN" as const } };
  const today = todayDate();

  const [counts, classCount, questionCount, pending, programs, staff, online, working, expiring, activity] =
    await Promise.all([
      db.user.groupBy({ by: ["role", "status"], _count: true }),
      db.classGroup.count({ where: { active: true } }),
      db.question.count({ where: { active: true } }),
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
        where: { role: { in: isSuper ? ["SUPERADMIN", "ADMIN", "PELATIH"] : ["ADMIN", "PELATIH"] } },
        orderBy: [{ role: "asc" }, { name: "asc" }],
        select: { id: true, name: true, phone: true, role: true, status: true, lastLoginAt: true },
      }),
      onlineUsers(hideSuper),
      workingNow(),
      db.enrollment.findMany({
        where: { accessUntil: { gte: today, lte: addDays(today, EXPIRING_DAYS) }, student: { status: "AKTIF" } },
        orderBy: { accessUntil: "asc" },
        take: 30,
        select: {
          id: true,
          accessUntil: true,
          student: { select: { name: true, phone: true } },
          package: { select: { name: true } },
          program: { select: { name: true } },
        },
      }),
      db.activityLog.findMany({ where: visibleActivity(user), orderBy: { createdAt: "desc" }, take: 8 }),
    ]);
  const count = (role: string, status = "AKTIF") =>
    counts.filter((c) => c.role === role && c.status === status).reduce((n, c) => n + c._count, 0);
  const onlineStudents = online.filter((o) => o.role === "SISWA");
  const onlineStaff = online.filter((o) => o.role !== "SISWA");

  const kpis = [
    { label: "Siswa aktif", value: count("SISWA") },
    { label: "Menunggu persetujuan orang tua", value: count("SISWA", "MENUNGGU_PERSETUJUAN_WALI") },
    { label: "Guru aktif", value: count("PELATIH") },
    { label: "Kelas berjalan", value: classCount },
    { label: "Soal aktif di bank soal", value: questionCount },
    { label: `Online (${ONLINE_MINUTES} menit terakhir)`, value: online.length },
  ];

  return (
    <AppShell user={user} wide>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-extrabold">{isSuper ? "Panel Super Admin" : "Panel admin"}</h1>
        <nav className="flex flex-wrap gap-2 text-sm font-semibold">
          <Link href="/pengumuman" className="rounded-xl border-2 bg-white px-3 py-2 border-rb-red text-rb-red hover:bg-danger-50">
            Pengumuman
          </Link>
          <Link href="/admin/siswa" className="rounded-xl border-2 bg-white px-3 py-2 border-rb-blue text-rb-blue hover:bg-brand-50">
            Daftar siswa
          </Link>
          <Link href="/pelatih/jadwal" className="rounded-xl border-2 bg-white px-3 py-2 border-ok-700 text-ok-700 hover:bg-ok-50">
            Kalender mengajar
          </Link>
          <Link href="/admin/peringkat" className="rounded-xl border-2 bg-white px-3 py-2 border-grape-600 text-grape-600 hover:bg-grape-50">
            Peringkat siswa
          </Link>
          <Link href="/admin/aktivitas" className="rounded-xl border-2 bg-white px-3 py-2 border-rb-black text-rb-black hover:bg-surface">
            Riwayat aktivitas
          </Link>
        </nav>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {kpis.map((k, i) => (
          <Card key={k.label} className={`flex flex-col gap-1 border-l-[6px] ${KPI_COLOR[i % KPI_COLOR.length]}`}>
            <span className="text-xs font-semibold text-muted">{k.label}</span>
            <strong className="text-2xl">{k.value}</strong>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card tone="langsung" className="flex flex-col gap-3">
          <h2 className="font-bold">Sedang mengerjakan kuis / try out ({working.length})</h2>
          {working.length === 0 ? (
            <p className="text-sm text-muted">Tidak ada yang sedang mengerjakan.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {working.map((w) => (
                <li key={w.id} className="flex flex-col py-2">
                  <strong>{w.student.name}</strong>
                  <span className="text-xs text-muted">
                    {KIND[w.assessment.kind as keyof typeof KIND] ?? "Latihan"}: {w.assessment.title}
                    {w.enrollment.classGroup && ` · ${w.enrollment.classGroup.name}`} · sisa{" "}
                    {w.minutesLeft} menit
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card tone="langsung" className="flex flex-col gap-3">
          <h2 className="font-bold">Sedang online</h2>
          <p className="text-sm">
            <strong>{onlineStudents.length}</strong> siswa · <strong>{onlineStaff.length}</strong> staf
          </p>
          {online.length > 0 && (
            <p className="text-sm text-muted">
              {online
                .slice(0, 30)
                .map((o) => `${o.name} (${ROLE_LABEL[o.role]})`)
                .join(", ")}
              {online.length > 30 && ", …"}
            </p>
          )}
        </Card>
      </div>

      <Card tone="penting" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-bold">Menunggu persetujuan orang tua</h2>
          <span className="text-xs text-muted">Siswa di bawah 18 tahun · tanya lewat WhatsApp, lalu catat di sini</span>
        </div>
        {pending.length === 0 ? (
          <p className="text-sm text-muted">Tidak ada.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {pending.map((l) => {
              const programsText = l.student.enrollments.map((e) => e.program.name).join(", ");
              return (
                <li key={l.id} className="flex flex-col gap-2 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
                    <div className="flex flex-col">
                      <strong>{l.student.name}</strong>
                      <span className="text-muted">
                        {l.student.birthDate ? `${ageOn(l.student.birthDate)} th · ` : ""}
                        {programsText}
                      </span>
                      <span className="text-muted">
                        Orang tua: {l.guardianName} ({l.relationship ?? "-"}) · {formatPhone(l.guardianPhone)}
                      </span>
                    </div>
                    <span className="rounded-full bg-warn-50 px-2.5 py-1 text-xs font-bold text-warn-800">
                      {LINK_STATUS[l.status]}
                    </span>
                  </div>
                  <ManualConsentForm
                    linkId={l.id}
                    waUrl={guardianWhatsappUrl(l.guardianPhone, l.student.name, programsText)}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card tone="penting" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-bold">Paket hampir habis ({EXPIRING_DAYS} hari ke depan)</h2>
          <span className="text-xs text-muted">Hubungi untuk perpanjangan</span>
        </div>
        {expiring.length === 0 ? (
          <p className="text-sm text-muted">Tidak ada.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line text-sm">
            {expiring.map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <strong>{e.student.name}</strong>{" "}
                  <span className="text-muted">
                    · {e.program.name} · {e.package?.name ?? "-"} · {formatPhone(e.student.phone)}
                  </span>
                </span>
                <span className="text-xs font-bold text-warn-800">berakhir {formatDateId(e.accessUntil!)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className={`flex flex-col gap-3 overflow-hidden rounded-2xl border border-line bg-white ${toneCls("daftar")}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
          <h2 className="font-bold">Program</h2>
          <span className="text-xs text-muted">Klik nama program untuk mengatur paket, harga, kelas, jadwal, dan silabus</span>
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
        <Card tone="daftar" className="flex flex-col gap-3">
          <h2 className="font-bold">{isSuper ? "Akun admin & guru" : "Akun guru & admin"}</h2>
          <p className="text-xs text-muted">
            {isSuper
              ? "Sebagai Super Admin, Anda bisa mengatur semua akun admin dan guru. Admin lain tidak melihat akun Super Admin."
              : "Anda bisa mengatur akun guru. Akun admin lain hanya bisa diatur oleh pemilik."}
          </p>
          <ul className="flex flex-col divide-y divide-line text-sm">
            {staff.map((s) => (
              <StaffRow
                key={s.id}
                id={s.id}
                name={s.name}
                phoneLabel={`${formatPhone(s.phone)}${s.lastLoginAt ? ` · terakhir masuk ${formatDateId(s.lastLoginAt)}` : ""}`}
                roleLabel={ROLE_LABEL[s.role]}
                active={s.status === "AKTIF"}
                isSelf={s.id === user.id}
                canManage={canManageStaff(user, s)}
                canToggle={s.role !== "SUPERADMIN"}
              />
            ))}
          </ul>
        </Card>
        <Card tone="isi" className="flex flex-col gap-3">
          <h2 className="font-bold">{isSuper ? "Tambah guru / admin" : "Tambah guru"}</h2>
          <StaffForm canCreateAdmin={creatableRoles(user.role).includes("ADMIN")} />
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card tone="riwayat" className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-bold">Aktivitas terakhir</h2>
            <Link href="/admin/aktivitas" className="text-sm font-semibold text-brand-600 underline">
              Lihat semua
            </Link>
          </div>
          <AktivitasList rows={activity} />
        </Card>
        <Card tone="isi" className="flex flex-col gap-3">
          <h2 className="font-bold">Atur ulang kata sandi (lupa sandi)</h2>
          <p className="text-xs text-muted">
            Untuk siswa, orang tua, atau guru yang lupa kata sandi. Sistem membuat tautan sekali pakai (24 jam) yang
            Anda kirim ke WhatsApp pemilik akun. Admin tidak pernah melihat atau menentukan kata sandi orang lain.
          </p>
          <ResetLinkForm />
        </Card>
      </div>
    </AppShell>
  );
}
