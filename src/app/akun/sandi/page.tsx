import type { Metadata } from "next";
import Link from "next/link";
import { homePathFor, requireRoleAllowingInitialPassword } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { Card, Notice } from "@/components/ui";
import { ChangePasswordForm } from "@/app/sandi-forms";

export const metadata: Metadata = { title: "Ganti kata sandi" };

export default async function GantiSandiPage() {
  const user = await requireRoleAllowingInitialPassword("SISWA", "WALI", "PELATIH", "ADMIN");
  return (
    <AppShell user={user}>
      <Link href={homePathFor(user)} className="text-sm font-semibold text-brand-600 underline">
        ← Kembali
      </Link>
      <h1 className="text-2xl font-extrabold">Ganti kata sandi</h1>
      {user.mustChangePassword && (
        <Notice tone="warn">
          Selamat datang, {user.name}! Akun Anda dibuat oleh admin Rumah Binlat dengan <strong>sandi awal</strong>. Demi
          keamanan, buat kata sandi baru Anda sendiri dulu. Isi &quot;Kata sandi lama&quot; dengan sandi awal dari admin.
        </Notice>
      )}
      <Card tone="isi">
        <ChangePasswordForm />
      </Card>
    </AppShell>
  );
}
