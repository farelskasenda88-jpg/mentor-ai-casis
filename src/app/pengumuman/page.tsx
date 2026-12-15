import type { Metadata } from "next";
import Link from "next/link";
import { isAdminRole, requireRole } from "@/lib/auth";
import { formatDateId, formatDateTimeWita } from "@/lib/date";
import { listForStaff, targetOptions } from "@/lib/pengumuman-db";
import { fromLabel } from "@/lib/pengumuman";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui";
import { todayDate } from "@/lib/jadwal";
import { AnnouncementForm, DeleteAnnouncementButton } from "./forms";

export const metadata: Metadata = { title: "Pengumuman" };

/** Panel pengumuman untuk Super Admin, Admin, dan Guru. Tampil di kolom Pengumuman beranda siswa. */
export default async function PengumumanPage() {
  const user = await requireRole("ADMIN", "PELATIH");
  const admin = isAdminRole(user.role);
  const [options, items] = await Promise.all([
    targetOptions(user),
    listForStaff(user),
  ]);
  const today = todayDate();

  return (
    <AppShell user={user} wide>
      <div className="flex flex-col gap-2">
        <Link
          href={admin ? "/admin" : "/pelatih"}
          className="text-sm font-semibold text-brand-600 underline"
        >
          ← {admin ? "Panel admin" : "Kelas saya"}
        </Link>
        <h1 className="text-2xl font-extrabold">Pengumuman</h1>
        <p className="text-sm text-muted">
          Pengumuman langsung tampil di kolom Pengumuman pada beranda siswa yang
          dituju.
          {admin
            ? " Admin bisa mengirim ke semua siswa, satu program, atau satu kelas."
            : " Guru bisa mengirim ke kelas yang dipegangnya."}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-5">
        <Card tone="isi" className="flex flex-col gap-3 md:col-span-2">
          <h2 className="font-bold">Tulis pengumuman</h2>
          <AnnouncementForm {...options} />
        </Card>

        <Card tone="daftar" className="flex flex-col gap-2 md:col-span-3">
          <h2 className="font-bold">
            {admin ? "Semua pengumuman" : "Pengumuman saya"} · {items.length}
          </h2>
          {items.length === 0 ? (
            <p className="text-sm text-muted">Belum ada pengumuman.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {items.map((a) => {
                const target = a.classGroup
                  ? `Kelas ${a.classGroup.program.name} · ${a.classGroup.name}`
                  : a.program
                    ? `Program ${a.program.name}`
                    : "Semua siswa";
                const ended = a.showUntil && a.showUntil < today;
                return (
                  <li key={a.id} className="flex flex-col gap-1 py-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 font-bold text-brand-600">
                        {target}
                      </span>
                      {ended ? (
                        <span className="rounded-full bg-surface px-2 py-0.5 font-bold text-muted">
                          Sudah tidak tampil
                        </span>
                      ) : (
                        <span className="rounded-full bg-ok-50 px-2 py-0.5 font-bold text-ok-700">
                          Tampil
                        </span>
                      )}
                    </div>
                    <strong className="break-words">{a.title}</strong>
                    <p className="text-sm break-words whitespace-pre-line">
                      {a.body}
                    </p>
                    <span className="text-xs text-muted">
                      {a.authorRole === "SUPERADMIN" &&
                      user.role !== "SUPERADMIN"
                        ? "Admin"
                        : `${a.authorName} (${fromLabel(a.authorRole)})`}{" "}
                      · {formatDateTimeWita(a.createdAt)} WITA
                      {a.showUntil &&
                        ` · tampil sampai ${formatDateId(a.showUntil)}`}
                    </span>
                    {(admin || a.authorId === user.id) && (
                      <DeleteAnnouncementButton id={a.id} />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
