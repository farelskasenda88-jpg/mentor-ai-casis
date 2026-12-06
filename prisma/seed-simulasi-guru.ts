// Situs uji coba saja (UJI_COBA=1): mensimulasikan pekerjaan "Guru Uji Polri" supaya pemilik bisa
// langsung mencoba sebagai murid:
// 1. Guru mengimpor SATU paket soal dari aplikasi lama: Wawasan Kebangsaan (50 soal pilihan ganda, tanpa gambar).
//    Hanya paket ini yang diizinkan pemilik (6 Des 2026); soal dan materi lama lainnya tetap belum dipindah.
// 2. Guru membuat try out dari paket itu (terbuka sepanjang masa paket siswa, boleh diulang).
// Dicatat di riwayat aktivitas atas nama guru uji. Hanya dijalankan sekali (dilewati bila try out sudah ada).
import { readFileSync } from "node:fs";
import type { PrismaClient } from "../src/generated/prisma/client";
import { fingerprint, parseQuestionRows } from "../src/lib/bank-soal";
import { readXlsx } from "../src/lib/xlsx";

const FILE = "paket-soal-wawasan-kebangsaan.xlsx";
const CATEGORY = "Wawasan Kebangsaan";
const TITLE = "Try Out Wawasan Kebangsaan (paket soal lama)";

export async function seedSimulasiGuru(db: PrismaClient) {
  if (process.env.UJI_COBA !== "1") return;
  const polri = await db.program.findUnique({ where: { slug: "polri" } });
  const guru = await db.user.findUnique({ where: { phone: "6280000000201" } });
  if (!polri || !guru) return;
  if (await db.assessment.findFirst({ where: { programId: polri.id, title: TITLE } })) return;

  const result = parseQuestionRows(readXlsx(readFileSync(new URL(`./data/uji/${FILE}`, import.meta.url))));
  if (!result.ok) {
    console.log("Simulasi guru dilewati, file soal tidak terbaca:", result.errors.slice(0, 3).join("; "));
    return;
  }
  const ids: string[] = [];
  for (const d of result.drafts) {
    const fp = fingerprint(d, CATEGORY);
    const q = await db.question.upsert({
      where: { programId_fingerprint: { programId: polri.id, fingerprint: fp } },
      update: {},
      create: {
        programId: polri.id,
        subject: "AKADEMIK",
        category: CATEGORY,
        type: d.type,
        text: d.text,
        options: d.options.map((o) => ({ label: o.label, text: o.text, imageId: null })),
        answer: d.answer,
        explanation: d.explanation,
        videoUrl: d.videoUrl,
        weight: d.weight,
        source: FILE,
        fingerprint: fp,
      },
    });
    if (!ids.includes(q.id)) ids.push(q.id); // file lama bisa berisi soal ganda
  }
  const log = (action: string, summary: string) =>
    db.activityLog.create({ data: { actorId: guru.id, actorName: guru.name, actorRole: guru.role, action, summary } });
  await log("soal.impor", `Mengimpor bank soal Polri: ${ids.length} soal ${CATEGORY} (paket soal aplikasi lama)`);
  await db.assessment.create({
    data: {
      programId: polri.id,
      title: TITLE,
      kind: "TRYOUT",
      subject: "AKADEMIK",
      durationMinutes: 60,
      maxAttempts: 0,
      shuffle: true,
      showReview: true,
      questions: { create: ids.map((questionId, i) => ({ questionId, position: i + 1 })) },
    },
  });
  await log("kuis.buat", `Membuat try out "${TITLE}" (${ids.length} soal)`);
  console.log(`Simulasi guru: ${ids.length} soal ${CATEGORY} + try out dibuat.`);
}
