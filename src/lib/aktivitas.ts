import "server-only";
import { db } from "./db";
import type { CurrentUser } from "./auth";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Mencatat aktivitas staf (siapa mengubah apa). Kegagalan mencatat tidak boleh
 * menggagalkan pekerjaan utama, jadi kesalahan hanya ditulis ke log server.
 */
export async function logActivity(actor: CurrentUser, action: string, summary: string) {
  try {
    await db.activityLog.create({
      data: { actorId: actor.id, actorName: actor.name, actorRole: actor.role, action, summary: summary.slice(0, 500) },
    });
  } catch (err) {
    console.error("Gagal mencatat aktivitas", action, err);
  }
}

/** Filter riwayat yang boleh dilihat: aktivitas Super Admin hanya untuk Super Admin. */
export function visibleActivity(viewer: CurrentUser): Prisma.ActivityLogWhereInput {
  return viewer.role === "SUPERADMIN" ? {} : { actorRole: { not: "SUPERADMIN" } };
}
