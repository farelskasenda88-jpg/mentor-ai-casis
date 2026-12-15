"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { isAdminRole, requireRole } from "@/lib/auth";
import { logActivity } from "@/lib/aktivitas";
import { canSeeClass } from "@/lib/akses";
import { parseDateOnly } from "@/lib/date";
import { todayDate } from "@/lib/jadwal";
import { BODY_MAX, TITLE_MAX, parseSasaran } from "@/lib/pengumuman";
import { fieldErrors, type FormState } from "@/lib/validation";

const CreateSchema = z.object({
  title: z.string().trim().min(3, "Judul minimal 3 huruf.").max(TITLE_MAX, `Judul maksimal ${TITLE_MAX} huruf.`),
  body: z.string().trim().min(3, "Isi pengumuman minimal 3 huruf.").max(BODY_MAX, `Isi maksimal ${BODY_MAX} huruf.`),
  sasaran: z.string().min(1, "Pilih untuk siapa pengumuman ini."),
  showUntil: z.string().trim(),
});

/**
 * Admin/Super Admin: pengumuman untuk semua siswa, satu program, atau satu kelas.
 * Guru: hanya untuk kelas yang dipegangnya.
 */
export async function createAnnouncement(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const parsed = CreateSchema.safeParse({
    title: formData.get("title") ?? "",
    body: formData.get("body") ?? "",
    sasaran: formData.get("sasaran") ?? "",
    showUntil: formData.get("showUntil") ?? "",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { title, body, showUntil } = parsed.data;

  const sasaran = parseSasaran(parsed.data.sasaran);
  if (!sasaran) return { errors: { sasaran: ["Pilih untuk siapa pengumuman ini."] } };
  const admin = isAdminRole(user.role);
  if (!admin && sasaran.kind !== "kelas") return { errors: { sasaran: ["Guru hanya bisa mengirim ke kelasnya sendiri."] } };

  let until: Date | null = null;
  if (showUntil) {
    until = parseDateOnly(showUntil);
    if (!until) return { errors: { showUntil: ["Tanggal tidak valid."] } };
    if (until < todayDate()) return { errors: { showUntil: ["Tanggal sudah lewat."] } };
  }

  let programId: string | null = null;
  let classGroupId: string | null = null;
  let targetLabel = "semua siswa";
  if (sasaran.kind === "program") {
    const p = await db.program.findUnique({ where: { id: sasaran.programId }, select: { id: true, name: true } });
    if (!p) return { errors: { sasaran: ["Program tidak ditemukan."] } };
    programId = p.id;
    targetLabel = `program ${p.name}`;
  } else if (sasaran.kind === "kelas") {
    const c = await db.classGroup.findUnique({
      where: { id: sasaran.classGroupId },
      select: { id: true, name: true, programId: true },
    });
    if (!c || !(await canSeeClass(user, c.id))) return { errors: { sasaran: ["Kelas tidak ditemukan."] } };
    programId = c.programId;
    classGroupId = c.id;
    targetLabel = `kelas ${c.name}`;
  }

  await db.announcement.create({
    data: {
      title,
      body,
      authorId: user.id,
      authorName: user.name,
      authorRole: user.role,
      programId,
      classGroupId,
      showUntil: until,
    },
  });
  await logActivity(user, "pengumuman.buat", `Membuat pengumuman "${title}" untuk ${targetLabel}`);
  revalidatePath("/pengumuman");
  revalidatePath("/siswa");
  return { ok: true, message: "Pengumuman terkirim dan langsung tampil di beranda siswa." };
}

/** Hapus pengumuman: admin boleh semua, guru hanya tulisannya sendiri. */
export async function deleteAnnouncement(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const id = String(formData.get("id") ?? "");
  const a = await db.announcement.findUnique({ where: { id }, select: { id: true, title: true, authorId: true } });
  if (!a || (!isAdminRole(user.role) && a.authorId !== user.id)) return { message: "Pengumuman tidak ditemukan." };
  await db.announcement.delete({ where: { id: a.id } });
  await logActivity(user, "pengumuman.hapus", `Menghapus pengumuman "${a.title}"`);
  revalidatePath("/pengumuman");
  revalidatePath("/siswa");
  return { ok: true, message: "Pengumuman dihapus." };
}
