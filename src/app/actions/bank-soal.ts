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
import { LABELS, LEGACY_CATEGORY, type OptionLabel, fingerprint, imageKey, parseQuestionRows, referencedImages } from "@/lib/bank-soal";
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
  let activated = 0;
  const missingImages = new Set<string>();
  for (const d of result.drafts) {
    const cat = category || (d.legacyCategoryId != null ? LEGACY_CATEGORY[d.legacyCategoryId] : undefined) || "Umum";
    const fp = fingerprint(d, cat);
    const imageId = (name: string | null | undefined) => (name ? (uploaded.get(imageKey(name)) ?? null) : null);
    const options = d.options.map((o) => ({
      label: o.label,
      text: o.text,
      imageId: imageId(o.image),
      ...(o.points != null ? { points: o.points } : {}),
    }));
    const qImage = imageId(d.image);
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
      const finalImage = qImage ?? existing.imageId;
      const finalOptions = options.map((o, i) => ({ ...o, imageId: o.imageId ?? oldOptions[i]?.imageId ?? null }));
      const missing = missingFor(d, finalImage, finalOptions);
      missing.forEach((m) => missingImages.add(m));
      // Dulu nonaktif karena gambarnya kurang, sekarang gambarnya lengkap: aktifkan otomatis.
      const lackedBefore =
        existing.missingImages.length > 0 ||
        (!!d.image && !existing.imageId) ||
        d.options.some((o, i) => o.image && !oldOptions[i]?.imageId);
      const reactivate = !existing.active && lackedBefore && missing.length === 0 && !unfinished;
      await db.question.update({
        where: { id: existing.id },
        data: {
          ...data,
          imageId: finalImage,
          options: finalOptions,
          missingImages: missing,
          ...(missing.length ? { active: false } : reactivate ? { active: true } : {}),
        },
      });
      if (reactivate) activated++;
      updated++;
    } else {
      // Soal yang gambarnya belum diunggah / opsinya masih "UBAH" disimpan NONAKTIF supaya tidak muncul rusak di kuis.
      const missing = missingFor(d, qImage, options);
      missing.forEach((m) => missingImages.add(m));
      await db.question.create({
        data: { ...data, programId, fingerprint: fp, imageId: qImage, missingImages: missing, active: !missing.length && !unfinished },
      });
      created++;
    }
  }

  revalidatePath(`/admin/program/${program.slug}/soal`);
  const lines = [`${created} soal baru, ${updated} soal diperbarui (kategori: ${category || "sesuai JenisGuruID"}).`];
  if (activated) lines.push(`${activated} soal yang tadinya menunggu gambar sekarang lengkap dan sudah diaktifkan.`);
  if (missingImages.size)
    lines.push(
      `${missingImages.size} gambar belum diunggah (${[...missingImages].slice(0, 8).join(", ")}${missingImages.size > 8 ? ", …" : ""}). Soal yang membutuhkannya disimpan nonaktif. Impor ulang file Excel yang sama bersama gambarnya (boleh dicicil beberapa kali), soal itu akan aktif otomatis.`,
    );
  lines.push(...warnings.slice(0, 10));
  await logActivity(user, "soal.impor", `Mengimpor bank soal ${program.name}: ${created} baru, ${updated} diperbarui`);
  return { ok: true, message: lines.join("\n") };
}

/** Nama gambar yang dirujuk soal tetapi belum punya berkas. */
function missingFor(
  d: { image: string | null; options: { image?: string | null }[] },
  qImage: string | null,
  options: { imageId?: string | null }[],
): string[] {
  const out: string[] = [];
  if (d.image && !qImage) out.push(d.image);
  d.options.forEach((o, i) => {
    if (o.image && !options[i]?.imageId) out.push(o.image);
  });
  return [...new Set(out)];
}

const BulkSchema = z.object({
  ids: z.array(z.string().min(1).max(40)).min(1, { error: "Centang dulu soal yang ingin diubah." }).max(500),
  aksi: z.enum(["aktifkan", "nonaktifkan"]),
});

/** Aktifkan / nonaktifkan banyak soal sekaligus dari kotak centang di bank soal. */
export async function setQuestionsActive(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const parsed = BulkSchema.safeParse({ ids: formData.getAll("ids").map(String), aksi: formData.get("aksi") });
  if (!parsed.success) return { message: parsed.error.issues[0]?.message ?? "Permintaan tidak valid." };
  const { ids, aksi } = parsed.data;
  const qs = await db.question.findMany({
    where: { id: { in: ids } },
    select: { id: true, programId: true, active: true, missingImages: true, program: { select: { name: true, slug: true } } },
  });
  const allowed = new Map<string, boolean>();
  for (const pid of new Set(qs.map((q) => q.programId))) allowed.set(pid, await canManageProgram(user, pid));
  const mine = qs.filter((q) => allowed.get(q.programId));
  if (!mine.length) return { message: "Soal tidak ditemukan." };

  const on = aksi === "aktifkan";
  // Soal yang gambarnya belum diunggah tidak boleh aktif: di kuis siswa akan tampil tanpa gambar.
  const blocked = on ? mine.filter((q) => q.missingImages.length > 0) : [];
  const targets = mine.filter((q) => q.active !== on && !blocked.includes(q));
  if (targets.length) {
    await db.question.updateMany({ where: { id: { in: targets.map((q) => q.id) } }, data: { active: on } });
    const names = [...new Set(mine.map((q) => q.program.name))].join(", ");
    await logActivity(user, "soal.status", `${on ? "Mengaktifkan" : "Menonaktifkan"} ${targets.length} soal ${names}`);
  }
  for (const slug of new Set(mine.map((q) => q.program.slug))) revalidatePath(`/admin/program/${slug}/soal`);

  const lines = [`${targets.length} soal ${on ? "diaktifkan" : "dinonaktifkan"}.`];
  const same = mine.length - targets.length - blocked.length;
  if (same > 0) lines.push(`${same} soal memang sudah ${on ? "aktif" : "nonaktif"}.`);
  if (blocked.length) {
    const files = [...new Set(blocked.flatMap((q) => q.missingImages))];
    lines.push(
      `${blocked.length} soal belum bisa diaktifkan karena gambarnya belum diunggah (${files.slice(0, 6).join(", ")}${files.length > 6 ? ", …" : ""}). Impor ulang file Excel-nya bersama gambar tersebut.`,
    );
  }
  return { ok: targets.length > 0 || same > 0, message: lines.join("\n") };
}

// ---------- tambah satu soal secara manual ----------

const TYPES = ["PG", "PG_KOMPLEKS", "POIN", "ESSAY"] as const;

const ManualSchema = z.object({
  programId: z.string().min(1),
  subject: z.enum(SUBJECTS, { error: "Pilih bidang." }),
  category: z.string().trim().min(2, { error: "Isi kategori, mis. Kecerdasan." }).max(60),
  type: z.enum(TYPES, { error: "Pilih jenis soal." }),
  text: z.string().trim().min(3, { error: "Tulis pertanyaannya." }).max(5000),
  explanation: z.string().trim().max(5000),
  essayAnswer: z.string().trim().max(5000),
  weight: z.coerce.number({ error: "Bobot 1–100." }).int({ error: "Bobot 1–100." }).min(1, { error: "Bobot 1–100." }).max(100, { error: "Bobot 1–100." }),
  active: z.boolean(),
});

type Stored = { id: string | null; error?: undefined } | { id?: undefined; error: string };

async function storeImage(file: FormDataEntryValue | null, programId: string, userId: string, label: string): Promise<Stored> {
  if (!(file instanceof File) || file.size === 0) return { id: null };
  if (file.size > MAX_IMAGE_BYTES) return { error: `Gambar ${label} lebih dari 1 MB. Perkecil dulu.` };
  const data = Buffer.from(await file.arrayBuffer());
  const type = sniffType(data);
  if (!type || type === "application/pdf") return { error: `Gambar ${label} harus JPG, PNG, WEBP, atau GIF.` };
  const ready = storageReady();
  if (!ready.ok) return { error: ready.reason };
  const storageKey = await putFile("soal", programId, data, type);
  const stored = await db.storedFile.create({
    data: { programId, scope: "SOAL", storageKey, name: file.name.slice(0, 120), contentType: type, size: data.length, uploadedById: userId },
  });
  return { id: stored.id };
}

/** Tambah satu soal lewat formulir (untuk guru yang tidak memakai file Excel). */
export async function createQuestion(_prev: FormState, formData: FormData): Promise<FormState> {
  return saveQuestion(formData, null);
}

/** Ubah soal yang sudah ada (teks, kunci, bobot, poin tiap pilihan, gambar). */
export async function updateQuestion(_prev: FormState, formData: FormData): Promise<FormState> {
  return saveQuestion(formData, String(formData.get("id") ?? ""));
}

async function saveQuestion(formData: FormData, editId: string | null): Promise<FormState> {
  const user = await requireRole("ADMIN", "PELATIH");
  const parsed = ManualSchema.safeParse({
    programId: formData.get("programId"),
    subject: formData.get("subject"),
    category: formData.get("category") ?? "",
    type: formData.get("type"),
    text: formData.get("text") ?? "",
    explanation: formData.get("explanation") ?? "",
    essayAnswer: formData.get("essayAnswer") ?? "",
    weight: formData.get("weight") || "1",
    active: formData.get("active") === "on",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const d = parsed.data;
  const existing = editId ? await db.question.findUnique({ where: { id: editId } }) : null;
  if (editId && (!existing || existing.programId !== d.programId)) return { message: "Soal tidak ditemukan." };
  const program = await db.program.findUnique({ where: { id: d.programId } });
  if (!program || !(await canManageProgram(user, d.programId))) return { message: "Program tidak ditemukan." };
  const oldOptions = existing ? asStoredOptions(existing.options) : [];

  // Pilihan A–E: teks dan/atau gambar; untuk soal berpoin juga poin tiap pilihan.
  const raw = LABELS.map((label) => {
    const img = formData.get(`img${label}`);
    const keepOld = formData.get(`hapusImg${label}`) !== "on" ? (oldOptions.find((o) => o.label === label)?.imageId ?? null) : null;
    return {
      label,
      text: String(formData.get(`opt${label}`) ?? "").trim().slice(0, 1000),
      img,
      hasImg: (img instanceof File && img.size > 0) || !!keepOld,
      oldImageId: keepOld,
      pts: String(formData.get(`pts${label}`) ?? "").trim(),
    };
  });
  const filled = d.type === "ESSAY" ? [] : raw.filter((o) => o.text || o.hasImg);
  const errors: Record<string, string[]> = {};
  if (d.type !== "ESSAY") {
    if (filled.length < 2) errors.options = ["Isi minimal 2 pilihan jawaban (A dan B)."];
    else if (filled.some((o, i) => o.label !== LABELS[i])) errors.options = ["Isi pilihan berurutan dari A tanpa melompat."];
  }
  let answer: string | null = null;
  const points = new Map<string, number>();
  if (d.type === "PG") {
    answer = String(formData.get("answer") ?? "");
    if (!filled.some((o) => o.label === answer)) errors.answer = ["Pilih kunci jawaban dari pilihan yang terisi."];
  } else if (d.type === "PG_KOMPLEKS") {
    const picks = formData.getAll("answers").map(String).filter((a) => filled.some((o) => o.label === a));
    if (picks.length < 2) errors.answer = ["Centang minimal 2 kunci jawaban untuk PG kompleks."];
    answer = picks.sort().join(",");
  } else if (d.type === "POIN") {
    for (const o of filled) {
      const n = Number(o.pts);
      if (o.pts === "" || !Number.isInteger(n) || n < 0 || n > 100) errors.answer = ["Isi poin 0–100 untuk setiap pilihan."];
      else points.set(o.label, n);
    }
  } else {
    answer = d.essayAnswer || null;
  }
  if (Object.keys(errors).length) return { errors };

  const keepQImage = existing && formData.get("hapusImage") !== "on" ? existing.imageId : null;
  const newQImg = await storeImage(formData.get("image"), d.programId, user.id, "soal");
  if (newQImg.error) return { errors: { image: [newQImg.error] } };
  const qImageId = newQImg.id ?? keepQImage;
  const options: { label: OptionLabel; text: string; imageId: string | null; points?: number }[] = [];
  let uploadedAny = !!newQImg.id;
  for (const o of filled) {
    const img = o.img instanceof File && o.img.size > 0 ? await storeImage(o.img, d.programId, user.id, `pilihan ${o.label}`) : { id: null };
    if (img.error) return { errors: { options: [img.error] } };
    if (img.id) uploadedAny = true;
    options.push({
      label: o.label,
      text: o.text,
      imageId: img.id ?? o.oldImageId,
      ...(points.has(o.label) ? { points: points.get(o.label) } : {}),
    });
  }
  const data = {
    subject: d.subject,
    category: d.category,
    type: d.type,
    text: d.text,
    imageId: qImageId,
    options,
    answer,
    explanation: d.explanation || null,
    weight: d.weight,
  };

  if (existing) {
    // Sidik soal tidak diubah supaya impor ulang file lama tetap mengenali soal ini.
    // Soal yang masih menunggu gambar tetap nonaktif sampai gambarnya lengkap.
    // Bila guru mengunggah gambar lewat formulir ini, tanda "menunggu gambar" dihapus.
    const stillMissing = uploadedAny ? [] : existing.missingImages;
    await db.question.update({
      where: { id: existing.id },
      data: { ...data, missingImages: stillMissing, active: d.active && !stillMissing.length },
    });
    await logActivity(user, "soal.ubah", `Mengubah satu soal ${d.category} di ${program.name}`);
    revalidatePath(`/admin/program/${program.slug}/soal`);
    return { ok: true, message: stillMissing.length ? "Perubahan tersimpan. Soal masih menunggu gambar, jadi tetap nonaktif." : "Perubahan tersimpan." };
  }

  // Sidik soal (pencegah dobel). Soal bergambar ikut memakai id gambarnya, supaya soal gambar dengan teks sama tidak dianggap dobel.
  const imageIds = [qImageId, ...options.map((o) => o.imageId)].filter(Boolean).join(",");
  const fp = fingerprint({ text: d.text + (imageIds ? ` [gambar ${imageIds}]` : ""), options }, d.category);
  const dup = await db.question.findUnique({ where: { programId_fingerprint: { programId: d.programId, fingerprint: fp } } });
  if (dup) return { message: "Soal yang sama persis sudah ada di bank soal program ini." };

  await db.question.create({ data: { ...data, programId: d.programId, active: d.active, source: "Input manual", fingerprint: fp } });
  await logActivity(user, "soal.tambah", `Menambah satu soal ${d.category} secara manual di ${program.name}`);
  revalidatePath(`/admin/program/${program.slug}/soal`);
  return { ok: true, message: `Soal tersimpan${d.active ? " dan langsung aktif" : " (nonaktif)"}. Formulir siap untuk soal berikutnya.` };
}

function asStoredOptions(v: unknown): { label: string; imageId?: string | null }[] {
  return Array.isArray(v) ? (v as { label: string; imageId?: string | null }[]) : [];
}
