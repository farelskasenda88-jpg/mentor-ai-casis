import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Pelatih" };

export default async function PelatihPage() {
  const user = await requireRole("PELATIH");
  return (
    <AppShell user={user} wide>
      <h1 className="text-2xl font-extrabold">Kelas saya</h1>
      <Notice tone="info">
        Daftar kelas, absensi, dan perkembangan siswa akan tampil di sini setelah jadwal dan kuis dibangun.
      </Notice>
    </AppShell>
  );
}
