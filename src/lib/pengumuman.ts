import "server-only";
import { db } from "./db";

// Pengumuman dari admin (fitur "Info / News" di aplikasi lama).

export type AnnouncementItem = { id: string; title: string; body: string; url: string | null; pinned: boolean; createdAt: Date };

/** Pengumuman aktif untuk siswa sebuah program (plus yang untuk semua program). Disematkan dulu, lalu terbaru. */
export async function announcementsFor(programId: string | null, take = 5): Promise<AnnouncementItem[]> {
  return db.announcement.findMany({
    where: { active: true, OR: [{ programId: null }, ...(programId ? [{ programId }] : [])] },
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
    take,
    select: { id: true, title: true, body: true, url: true, pinned: true, createdAt: true },
  });
}
