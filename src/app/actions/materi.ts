"use server";

// Server Action bahan belajar (PDF, gambar, video, tautan) per materi silabus.
// Admin, dan pelatih untuk program kelas yang dipegangnya.

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logActivity } from "@/lib/aktivitas";
import { canManageProgram } from "@/lib/akses";
import { isHttpsUrl } from "@/lib/materi";
import { MAX_FILE_BYTES, deleteFile, putFile, sniffType, storageReady } from "@/lib/storage";
import { fieldErrors, type FormState } from "@/lib/validation";

const MaterialSchema = z.object({
  syllabusItemId: z.string().min(1),
  title: z.string().trim().min(3, { error: "Judul minimal 3 huruf." }).max(120),
  kind: z.enum(["FILE", "VIDEO", "TAUTAN"]),
  url: z.string().trim().max(500).optional().default(""),
});

export async function addMaterial(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const parsed = MaterialSchema.safeParse({
    syllabusItemId: formData.get("syllabusItemId"),
    title: formData.get("title"),
    kind: formData.get("kind"),
    url: formData.get("url") ?? "",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { syllabusItemId, title, kind, url } = parsed.data;
  const item = await db.syllabusItem.findUnique({ where: { id: syllabusItemId }, include: { program: true } });
  if (!item || !(await canManageProgram(user, item.programId))) return { message: "Materi tidak ditemukan." };
  const position = (await db.material.count({ where: { syllabusItemId } })) + 1;

  if (kind === "FILE") {
    const ready = storageReady();
    if (!ready.ok) return { message: ready.reason };
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { errors: { file: ["Pilih file PDF atau gambar."] } };
    if (file.size > MAX_FILE_BYTES)
      return { errors: { file: ["File maks. 25 MB. Perkecil PDF (mis. ilovepdf.com → Compress) atau pecah per bab."] } };
    const buf = Buffer.from(await file.arrayBuffer());
    const type = sniffType(buf);
    if (!type) return { errors: { file: ["Hanya PDF, JPG, PNG, WEBP, atau GIF."] } };
    const storageKey = await putFile("materi", item.programId, buf, type);
    const stored = await db.storedFile.create({
      data: {
        programId: item.programId,
        scope: "MATERI",
        storageKey,
        name: file.name.slice(0, 120),
        contentType: type,
        size: buf.length,
        uploadedById: user.id,
      },
    });
    await db.material.create({
      data: {
        programId: item.programId,
        syllabusItemId,
        title,
        kind: type === "application/pdf" ? "PDF" : "GAMBAR",
        fileId: stored.id,
        position,
        createdById: user.id,
      },
    });
  } else {
    if (!isHttpsUrl(url)) return { errors: { url: ["Isi tautan lengkap yang diawali https://"] } };
    await db.material.create({
      data: { programId: item.programId, syllabusItemId, title, kind, url, position, createdById: user.id },
    });
  }
  await logActivity(user, "materi.tambah", `Menambah bahan belajar "${title}" (${item.program.name})`);
  revalidatePath(`/admin/program/${item.program.slug}/materi`);
  return { ok: true, message: "Bahan belajar ditambahkan. Siswa melihatnya saat pertemuan ini terbuka." };
}

export async function deleteMaterial(formData: FormData): Promise<void> {
  const user = await requireRole("ADMIN", "PELATIH");
  const id = String(formData.get("id") ?? "");
  const m = await db.material.findUnique({ where: { id }, include: { program: true, file: true } });
  if (!m || !(await canManageProgram(user, m.programId))) return;
  await db.material.delete({ where: { id } });
  await logActivity(user, "materi.hapus", `Menghapus bahan belajar "${m.title}" (${m.program.name})`);
  if (m.file) {
    const stillUsed = await db.material.count({ where: { fileId: m.file.id } });
    if (!stillUsed) {
      await db.storedFile.delete({ where: { id: m.file.id } });
      await deleteFile(m.file.storageKey);
    }
  }
  revalidatePath(`/admin/program/${m.program.slug}/materi`);
}
