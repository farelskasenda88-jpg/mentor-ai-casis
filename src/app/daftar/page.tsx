import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser, homePathFor } from "@/lib/auth";
import { Logo } from "@/components/ui";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Daftar siswa" };

export default async function DaftarPage() {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user));
  const programs = await db.program.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, description: true },
  });

  return (
    <div className="min-h-dvh">
      <header className="bg-navy-900 px-5 pb-5 pt-5 text-white">
        <div className="mx-auto flex max-w-xl flex-col gap-2">
          <div className="flex items-center gap-2.5">
            <Logo size={36} />
            <span className="font-bold">Mentor AI</span>
          </div>
          <h1 className="mt-2 text-xl font-extrabold">Daftar sebagai siswa</h1>
          <p className="text-sm text-[#b8c2d6]">
            Sudah punya akun?{" "}
            <Link href="/masuk" className="font-semibold text-gold-400 underline">
              Masuk di sini
            </Link>
          </p>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-5">
        <RegisterForm programs={programs} />
      </main>
    </div>
  );
}
