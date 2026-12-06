"use server";

// Server Action bank soal (langkah 4 "Tangan"): impor soal dari template Excel/CSV lama Mentor AI.
// Admin dan pelatih (untuk program kelas yang dipegangnya).

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logActivity } from "@/lib/aktivitas";
import { canManageProgram } from "@/lib/akses";
import { SUBJECTS } from "@/lib/jadwal";
import { parseCsv } from "@/lib/silabus";
import { readXlsx } from "@/lib/xlsx";
import { LEGACY_CATEGORY, fingerprint, imageKey, parseQuestionRows, referencedImages } from "@/lib/bank-soal";
import { MAX_IMAGE_BYTES, putFile, sniffType, storageReady } from "@/lib/storage";
import { fieldErrors, type FormState } from "@/lib/validation";

const MAX_SHEET_BYTES = 3 * 1024 * 1024;

const ImportSchema = z.object({
  programId: z.string().min(1),
  subject: z.enum(SUBJECTS, { error: "Pilih bidang." }),
  category: z.string().trim().max(60).optional().default(""),
});

export async function importQuestions(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const parsed = ImportSchema.safeParse({
    programId: formData.get("programId"),
    subject: formData.get("subject"),
    category: formData.get("category") ?? "",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { programId, subject, category } = parsed.data;
  const program = await db.program.findUnique({ where: { id: programId } });
  if (!program || !(await canManageProgram(user, programId))) return { message: "Program tidak ditemukan." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { errors: { file: ["Pilih file Excel (.xlsx) atau CSV."] } };
  if (file.size > MAX_SHEET_BYTES) return { errors: { file: ["File terlalu besar (maks. 3 MB). Pecah menjadi beberapa file."] } };
  const buf = Buffer.from(await file.arrayBuffer());

  let rows: string[][];
  try {
    rows = /\.csv$/i.test(file.name) ? parseCsv(buf.toString("utf8")) : readXlsx(buf);
  } catch (e) {
    return { message: `File tidak bisa dibaca: ${(e as Error).message} Simpan ulang sebagai .xlsx atau .csv.` };
  }
  const result = parseQuestionRows(rows);
  if (!result.ok) return { message: `Soal belum diimpor. Perbaiki dulu:\n${result.errors.join("\n")}` };

  // Gambar soal/opsi: dicocokkan dengan nama di kolom NamaFileGambar / Gambar A..E.
  const images = formData.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  const needed = referencedImages(result.drafts);
  const byKey = new Map(images.map((f) => [imageKey(f.name), f]));
  const warnings = [...result.warnings];
  if (needed.length && images.length) {
    const ready = storageReady();
    if (!ready.ok) return { message: ready.reason };
  }
  const uploaded = new Map<string, string>(); // imageKey -> StoredFile.id
  for (const name of needed) {
    const key = imageKey(name);
    if (uploaded.has(key)) continue;
    const f = byKey.get(key);
    if (!f) continue;
    if (f.size > MAX_IMAGE_BYTES) {
      warnings.push(`Gambar ${f.name} lebih dari 1 MB, dilewati. Perkecil dulu.`);
      continue;
    }
    const data = Buffer.from(await f.arrayBuffer());
    const type = sniffType(data);
    if (!type || type === "application/pdf") {
      warnings.push(`File ${f.name} bukan gambar JPG/PNG/WEBP/GIF, dilewati.`);
      continue;
    }
    const storageKey = await putFile("soal", programId, data, type);
    const stored = await db.storedFile.create({
      data: { programId, scope: "SOAL", storageKey, name: f.name.slice(0, 120), contentType: type, size: data.length, uploadedById: user.id },
    });
    uploaded.set(key, stored.id);
  }

  let created = 0;
  let updated = 0;
  const missingImages = new Set<string>();
  for (const d of result.drafts) {
    const cat = category || (d.legacyCategoryId != null ? LEGACY_CATEGORY[d.legacyCategoryId] : undefined) || "Umum";
    const fp = fingerprint(d, cat);
    const imageId = (name: string | null | undefined) => {
      if (!name) return null;
      const id = uploaded.get(imageKey(name));
      if (!id) missingImages.add(name);
      return id ?? null;
    };
    const options = d.options.map((o) => ({
      label: o.label,
      text: o.text,
      imageId: imageId(o.image),
      ...(o.points != null ? { points: o.points } : {}),
    }));
    const qImage = imageId(d.image);
    const lacksImage = (!!d.image && !qImage) || d.options.some((o, i) => o.image && !options[i].imageId);
    const unfinished = d.options.some((o) => /^ubah$/i.test(o.text.trim()));
    const existing = await db.question.findUnique({ where: { programId_fingerprint: { programId, fingerprint: fp } } });
    const data = {
      subject,
      category: cat,
      type: d.type,
      text: d.text,
      options,
      answer: d.answer,
      explanation: d.explanation,
      videoUrl: d.videoUrl,
      weight: d.weight,
      source: file.name.slice(0, 120),
    };
    if (existing) {
      // Impor ulang = perbarui kunci/pembahasan; gambar lama dipakai bila kali ini tidak diunggah.
      const oldOptions = Array.isArray(existing.options) ? (existing.options as { imageId?: string | null }[]) : [];
      await db.question.update({
        where: { id: existing.id },
        data: {
          ...data,
          imageId: qImage ?? existing.imageId,
          options: options.map((o, i) => ({ ...o, imageId: o.imageId ?? oldOptions[i]?.imageId ?? null })),
        },
      });
      updated++;
    } else {
      // Soal yang gambarnya belum diunggah / opsinya masih "UBAH" disimpan NONAKTIF supaya tidak muncul rusak di kuis.
      await db.question.create({
        data: { ...data, programId, fingerprint: fp, imageId: qImage, active: !lacksImage && !unfinished },
      });
      created++;
    }
  }

  revalidatePath(`/admin/program/${program.slug}/soal`);
  const lines = [`${created} soal baru, ${updated} soal diperbarui (kategori: ${category || "sesuai JenisGuruID"}).`];
  if (missingImages.size)
    lines.push(
      `${missingImages.size} gambar belum diunggah (${[...missingImages].slice(0, 8).join(", ")}${missingImages.size > 8 ? ", …" : ""}). Soal baru yang membutuhkannya disimpan nonaktif; impor ulang file yang sama bersama gambarnya.`,
    );
  lines.push(...warnings.slice(0, 10));
  await logActivity(user, "soal.impor", `Mengimpor bank soal ${program.name}: ${created} baru, ${updated} diperbarui`);
  return { ok: true, message: lines.join("\n") };
}

export async function toggleQuestion(formData: FormData): Promise<void> {
  const user = await requireRole("ADMIN", "PELATIH");
  const id = String(formData.get("id") ?? "");
  const q = await db.question.findUnique({ where: { id }, include: { program: true } });
  if (!q || !(await canManageProgram(user, q.programId))) return;
  await db.question.update({ where: { id }, data: { active: !q.active } });
  await logActivity(user, "soal.status", `${q.active ? "Menonaktifkan" : "Mengaktifkan"} satu soal ${q.program.name}`);
  revalidatePath(`/admin/program/${q.program.slug}/soal`);
}
