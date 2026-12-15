import type { ReactNode } from "react";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { Logo } from "./ui";
import { ROLE_LABEL } from "@/lib/peran";

/**
 * Warna kepala (header) berbeda untuk tiap peran, supaya langsung terlihat
 * sedang masuk sebagai siapa: Super Admin merah, Admin biru, Guru hijau.
 * Garis kuning di bawah kepala = ciri warna Rumah Binlat.
 */
const ROLE_THEME: Record<keyof typeof ROLE_LABEL, { bar: string; btn: string; sub: string; badge: string }> = {
  SUPERADMIN: { bar: "bg-rb-red", btn: "bg-rb-red-700 hover:bg-[#8f0c10]", sub: "hover:bg-rb-red-700", badge: "text-rb-red" },
  ADMIN: { bar: "bg-rb-blue", btn: "bg-[#143d7d] hover:bg-[#0f2f61]", sub: "hover:bg-[#143d7d]", badge: "text-rb-blue" },
  PELATIH: { bar: "bg-ok-700", btn: "bg-[#10512c] hover:bg-[#0b3d21]", sub: "hover:bg-[#10512c]", badge: "text-ok-700" },
  SISWA: { bar: "bg-navy-900", btn: "bg-navy-800 hover:bg-navy-700", sub: "hover:bg-navy-800", badge: "text-navy-900" },
  WALI: { bar: "bg-navy-900", btn: "bg-navy-800 hover:bg-navy-700", sub: "hover:bg-navy-800", badge: "text-navy-900" },
};

export function AppShell({
  user,
  children,
  wide = false,
}: {
  user: { name: string; role: keyof typeof ROLE_LABEL };
  children: ReactNode;
  wide?: boolean;
}) {
  const t = ROLE_THEME[user.role];
  return (
    <div className="min-h-dvh">
      <header className={`border-b-[5px] border-rb-yellow text-white ${t.bar}`}>
        <div className={`mx-auto flex items-center gap-3 px-4 py-3 ${wide ? "max-w-6xl" : "max-w-xl"}`}>
          <Logo size={36} />
          <div className="flex min-w-0 grow flex-col">
            <span className="truncate text-[15px] font-extrabold">{user.name}</span>
            <span
              className={`mt-0.5 self-start rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold tracking-wide uppercase ${t.badge}`}
            >
              {ROLE_LABEL[user.role]}
            </span>
          </div>
          <Link
            href="/akun/sandi"
            className={`flex h-11 items-center rounded-xl px-3 text-sm font-semibold text-white/90 ${t.sub}`}
          >
            Ganti sandi
          </Link>
          <form action={logout}>
            <button className={`h-11 rounded-xl px-4 text-sm font-semibold ${t.btn}`}>
              Keluar
            </button>
          </form>
        </div>
      </header>
      <main className={`mx-auto flex flex-col gap-4 px-4 py-5 ${wide ? "max-w-6xl" : "max-w-xl"}`}>
        {children}
      </main>
    </div>
  );
}
