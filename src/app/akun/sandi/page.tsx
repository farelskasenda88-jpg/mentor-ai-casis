import type { Metadata } from "next";
import Link from "next/link";
import { homePathFor, requireRole } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui";
import { ChangePasswordForm } from "@/app/sandi-forms";

export const metadata: Metadata = { title: "Ganti kata sandi" };

export default async function GantiSandiPage() {
  const user = await requireRole("SISWA", "WALI", "PELATIH", "ADMIN");
  return (
    <AppShell user={user}>
      <Link href={homePathFor(user)} className="text-sm font-semibold text-brand-600 underline">
        ← Kembali
      </Link>
      <h1 className="text-2xl font-extrabold">Ganti kata sandi</h1>
      <Card tone="isi">
        <ChangePasswordForm />
      </Card>
    </AppShell>
  );
}
