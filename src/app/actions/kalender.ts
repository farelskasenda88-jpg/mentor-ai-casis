"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { newToken } from "@/lib/tokens";

/**
 * Siswa membuat (atau mengganti) tautan langganan kalender pribadinya.
 * Mengganti = tautan lama langsung mati, berguna bila tautan sempat terkirim ke orang lain.
 */
export async function resetCalendarLink(): Promise<void> {
  const user = await requireRole("SISWA");
  await db.user.update({ where: { id: user.id }, data: { calendarToken: newToken() } });
  revalidatePath("/siswa/jadwal");
}

/** Siswa mematikan tautan langganan kalender (jadwal di Google/iPhone berhenti diperbarui). */
export async function disableCalendarLink(): Promise<void> {
  const user = await requireRole("SISWA");
  await db.user.update({ where: { id: user.id }, data: { calendarToken: null } });
  revalidatePath("/siswa/jadwal");
}
