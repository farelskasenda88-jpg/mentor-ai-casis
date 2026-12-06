import type { ReactNode } from "react";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { Logo } from "./ui";

const ROLE_LABEL = { SISWA: "Siswa", WALI: "Orang tua / wali", PELATIH: "Pelatih", ADMIN: "Admin" } as const;

export function AppShell({
  user,
  children,
  wide = false,
}: {
  user: { name: string; role: keyof typeof ROLE_LABEL };
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="min-h-dvh">
      <header className="bg-navy-900 text-white">
        <div className={`mx-auto flex items-center gap-3 px-4 py-3 ${wide ? "max-w-6xl" : "max-w-xl"}`}>
          <Logo size={36} />
          <div className="flex min-w-0 grow flex-col">
            <span className="truncate text-[15px] font-extrabold">{user.name}</span>
            <span className="text-xs text-[#b8c2d6]">{ROLE_LABEL[user.role]}</span>
          </div>
          <Link
            href="/akun/sandi"
            className="flex h-11 items-center rounded-xl px-3 text-sm font-semibold text-[#dce3f0] hover:bg-navy-800"
          >
            Ganti sandi
          </Link>
          <form action={logout}>
            <button className="h-11 rounded-xl bg-navy-800 px-4 text-sm font-semibold hover:bg-navy-700">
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
