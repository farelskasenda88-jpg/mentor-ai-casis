// Bank soal Polri dari aplikasi Mentor AI lama (mentoraicasis.com, PHP) + Simulasi Cepat.
//
// Sumber: file Excel di Google Drive "BANK SOAL MENTOR AI" (697 soal, sama dengan isi aplikasi lama)
// dan gambar soal kecerdasan dari "49 - 100.zip". Disalin ke prisma/data/bank-soal-polri/.
// Dijalankan oleh prisma/seed.ts (tiap deploy Production). Aman diulang:
// - soal yang sudah ada (sidik jari sama) TIDAK diubah, supaya suntingan admin tidak tertimpa;
// - soal bergambar yang dulu disimpan nonaktif karena penyimpanan file belum siap akan dilengkapi gambarnya.
// Tidak ada data pribadi siswa di sini.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PrismaClient } from "../src/generated/prisma/client";
import { fingerprint, imageKey, parseQuestionRows, referencedImages, type QuestionDraft } from "../src/lib/bank-soal";
import { MAX_IMAGE_BYTES, putFile, sniffType, storageReady } from "../src/lib/storage-core";
import { readXlsx } from "../src/lib/xlsx";

type Subject = "AKADEMIK" | "PSIKOTES" | "JASMANI" | "TAMBAHAN";

/** File soal → bidang dan kategori di bank soal baru. Nama kategori juga dipakai Simulasi Cepat. */
export const BANK_SOAL_POLRI: { file: string; subject: Subject; category: string }[] = [
  { file: "akademik-wawasan-kebangsaan.xlsx", subject: "AKADEMIK", category: "Wawasan Kebangsaan" },
  { file: "akademik-pengetahuan-umum.xlsx", subject: "AKADEMIK", category: "Pengetahuan Umum" },
  { file: "akademik-bahasa-inggris.xlsx", subject: "AKADEMIK", category: "Bahasa Inggris" },
  { file: "akademik-penalaran-numerik.xlsx", subject: "AKADEMIK", category: "Penalaran Numerik" },
  { file: "psikotes-kecerdasan.xlsx", subject: "PSIKOTES", category: "Kecerdasan" },
  { file: "psikotes-kepribadian.xlsx", subject: "PSIKOTES", category: "Kepribadian" },
  { file: "psikotes-kepribadian-ss-sts.xlsx", subject: "PSIKOTES", category: "Kepribadian SS/STS" },
  { file: "tambahan-tes-komputer.xlsx", subject: "TAMBAHAN", category: "Tes Komputer" },
];

// Soal kecerdasan no. 49–67 memakai satu peta yang sama; filenya hanya disimpan sekali (49.png).
const SAME_IMAGE: Record<string, string> = Object.fromEntries(
  Array.from({ length: 18 }, (_, i) => [String(50 + i), "49"]),
);

const DIR = new URL("./data/bank-soal-polri/", import.meta.url);
const SOURCE = "Aplikasi Mentor AI lama";

function readImage(name: string): Buffer | null {
  const key = imageKey(name);
  const file = SAME_IMAGE[key] ?? key;
  try {
    return readFileSync(new URL(`gambar/${file.toUpperCase()}.png`, DIR));
  } catch {
    return null;
  }
}

export async function seedBankSoalPolri(db: PrismaClient, programId: string) {
  const existing = new Map(
    (await db.question.findMany({ where: { programId }, select: { id: true, fingerprint: true, imageId: true, options: true, active: true, source: true } })).map(
      (q) => [q.fingerprint, q],
    ),
  );
  const ready = storageReady().ok;
  // Gambar yang sudah pernah diunggah seed ini, dikenali dari sidik isi file.
  const stored = new Map(
    (await db.storedFile.findMany({ where: { programId, scope: "SOAL", name: { startsWith: "lama-" } }, select: { id: true, name: true } })).map(
      (f) => [f.name.split(":")[1] ?? "", f.id],
    ),
  );
  let warnedStorage = false;

  async function imageIdFor(name: string | null | undefined): Promise<string | null> {
    if (!name) return null;
    const buf = readImage(name);
    if (!buf) return null;
    const hash = createHash("sha256").update(buf).digest("hex").slice(0, 16);
    const hit = stored.get(hash);
    if (hit) return hit;
    if (!ready) {
      if (!warnedStorage) console.log("Bank soal: penyimpanan file belum siap, soal bergambar disimpan nonaktif dulu.");
      warnedStorage = true;
      return null;
    }
    const type = sniffType(buf);
    if (!type || type === "application/pdf" || buf.length > MAX_IMAGE_BYTES) return null;
    const storageKey = await putFile("soal", programId, buf, type);
    const f = await db.storedFile.create({
      data: { programId, scope: "SOAL", storageKey, name: `lama-${imageKey(name)}.png:${hash}`, contentType: type, size: buf.length },
    });
    stored.set(hash, f.id);
    return f.id;
  }

  let created = 0;
  let completed = 0;
  for (const src of BANK_SOAL_POLRI) {
    const parsed = parseQuestionRows(readXlsx(readFileSync(new URL(src.file, DIR))));
    if (!parsed.ok) throw new Error(`Bank soal ${src.file} tidak valid: ${parsed.errors.slice(0, 3).join("; ")}`);
    for (const d of parsed.drafts) {
      const fp = fingerprint(d, src.category);
      const old = existing.get(fp);
      const needsImages = referencedImages([d]).length > 0;
      if (old) {
        // Lengkapi gambar soal seed yang dulu tersimpan tanpa gambar; soal lain tidak disentuh.
        if (!needsImages || old.imageId || !old.source?.startsWith(SOURCE)) continue;
        const built = await buildImages(d, imageIdFor);
        if (!built.complete) continue;
        await db.question.update({
          where: { id: old.id },
          data: { imageId: built.imageId, options: built.options, active: !unfinished(d) },
        });
        completed++;
        continue;
      }
      const built = await buildImages(d, imageIdFor);
      const q = await db.question.create({
        data: {
          programId,
          subject: src.subject,
          category: src.category,
          type: d.type,
          text: d.text,
          imageId: built.imageId,
          options: built.options,
          answer: d.answer,
          explanation: d.explanation,
          videoUrl: d.videoUrl,
          weight: d.weight,
          source: `${SOURCE}: ${src.file}`,
          fingerprint: fp,
          // Soal tanpa gambarnya, atau opsinya masih "UBAH", disimpan nonaktif supaya tidak muncul rusak.
          active: built.complete && !unfinished(d),
        },
      });
      // File lama memuat beberapa soal ganda (teks dan opsi sama): cukup disimpan sekali.
      existing.set(fp, { id: q.id, fingerprint: fp, imageId: q.imageId, options: q.options, active: q.active, source: q.source });
      created++;
    }
  }
  if (created || completed) console.log(`Bank soal Polri: ${created} soal baru, ${completed} soal dilengkapi gambarnya.`);
  await seedSimulasiCepat(db, programId);
}

function unfinished(d: QuestionDraft) {
  return d.options.some((o) => /^ubah$/i.test(o.text.trim()));
}

async function buildImages(d: QuestionDraft, imageIdFor: (n: string | null | undefined) => Promise<string | null>) {
  const imageId = await imageIdFor(d.image);
  let complete = !d.image || !!imageId;
  const options = [];
  for (const o of d.options) {
    const id = await imageIdFor(o.image);
    if (o.image && !id) complete = false;
    options.push({ label: o.label, text: o.text, imageId: id, ...(o.points != null ? { points: o.points } : {}) });
  }
  return { imageId, options, complete };
}

/** Simulasi Cepat seperti aplikasi lama: 10 soal acak, 10 menit, boleh diulang. Dibuat sekali saja. */
async function seedSimulasiCepat(db: PrismaClient, programId: string) {
  const count = await db.assessment.count({ where: { programId, kind: "SIMULASI" } });
  if (count > 0) return;
  await db.assessment.createMany({
    data: BANK_SOAL_POLRI.map((s) => ({
      programId,
      title: `Simulasi ${s.category}`,
      kind: "SIMULASI" as const,
      subject: s.subject,
      drawCategory: s.category,
      drawCount: 10,
      durationMinutes: 10,
      maxAttempts: 0,
      shuffle: true,
      showReview: true,
    })),
  });
  console.log(`Simulasi Cepat Polri: ${BANK_SOAL_POLRI.length} latihan dibuat.`);
}
