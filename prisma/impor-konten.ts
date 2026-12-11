// Impor bahan belajar Rumah Binlat (dari Google Drive pemilik) ke Program Polri.
//
// Isi folder konten/ (disalin dari Drive 11 Des 2026, atas izin pemilik):
// - konten/bank-soal/*.xlsx + gambar/  : bank soal aplikasi Mentor AI lama (folder Drive "BANK SOAL MENTOR AI")
// - konten/materi/*.pdf                : materi & latihan per pertemuan (folder Drive "MATERI PER TANGGAL (SESUAI JURNAL)")
//                                        dan folder "PSIKOTES POLRI". File PowerPoint/Word sudah diubah ke PDF.
// Tidak ada data pribadi siswa di folder ini.
//
// Cara menjalankan di VPS (setelah git pull):
//   docker compose run --rm migrate "npx tsx prisma/impor-konten.ts"
// Tambahkan --aktifkan-akun-uji untuk mengaktifkan lagi Guru Uji Polri, Siswa Uji Polri dan membuat
// Guru Uji Polri 2. Sandinya tetap acak: admin membuat tautan atur sandi di Panel Admin.
//
// Aman diulang:
// - soal yang sudah ada (sidik jari sama) tidak diubah, supaya suntingan guru tidak tertimpa;
// - PDF yang sudah pernah disimpan tidak disimpan dua kali;
// - materi dipasang ke materi silabus yang cocok (kata kunci). Bila silabus diganti (materi lama ikut terhapus),
//   jalankan lagi skrip ini supaya PDF dipasang ke silabus yang baru.
import "dotenv/config";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import type { Subject } from "../src/generated/prisma/enums";
import { fingerprint, imageKey, parseQuestionRows, referencedImages, type QuestionDraft } from "../src/lib/bank-soal";
import { readXlsx } from "../src/lib/xlsx";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const KONTEN = new URL("../konten/", import.meta.url);
const SUMBER = "Drive Rumah Binlat";

/** File bank soal → bidang dan kategori di bank soal Polri. */
const BANK_SOAL: { file: string; subject: Subject; category: string }[] = [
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
const GAMBAR_SAMA: Record<string, string> = Object.fromEntries(Array.from({ length: 18 }, (_, i) => [String(50 + i), "49"]));

/**
 * PDF materi → materi silabus. Kata kunci dicocokkan (urut prioritas) dengan nama materi + sub-materi
 * pada bidang yang sama; dipilih pertemuan paling awal yang cocok.
 */
const MATERI: { file: string; title: string; subject: Subject; keys: string[] }[] = [
  // Psikotes
  { file: "6-strategi-lulus-masuk-polri.pdf", title: "6 Strategi Lulus Masuk Polri", subject: "PSIKOTES", keys: ["kenal diri", "peta tes", "kepribadian"] },
  { file: "pemahaman-diri-strategi-lulus-psikologi.pdf", title: "Pemahaman Diri & Strategi Lulus Psikologi", subject: "PSIKOTES", keys: ["kenal diri", "pemahaman diri", "kepribadian"] },
  { file: "psikologi-numerik-satuan-ukur.pdf", title: "Materi Numerik: Satuan Ukur", subject: "PSIKOTES", keys: ["satuan", "numerik"] },
  { file: "psikologi-numerik-perbandingan.pdf", title: "Materi Numerik: Perbandingan (Rasio)", subject: "PSIKOTES", keys: ["perbandingan", "numerik"] },
  { file: "psikologi-numerik-jkw.pdf", title: "Materi Numerik: Jarak, Kecepatan, Waktu", subject: "PSIKOTES", keys: ["jarak, kecepatan", "jarak-kecepatan", "kecepatan, waktu", "numerik"] },
  { file: "latihan-figural-serial-1.pdf", title: "Latihan Soal Figural Serial 1", subject: "PSIKOTES", keys: ["serial", "pola gambar", "figural"] },
  { file: "latihan-figural-analogi-1.pdf", title: "Latihan Soal Figural Analogi 1", subject: "PSIKOTES", keys: ["analogi gambar", "pola gambar", "figural"] },
  { file: "latihan-figural-ketaksamaan-1.pdf", title: "Latihan Soal Figural Ketaksamaan 1", subject: "PSIKOTES", keys: ["beda gambar", "ketaksamaan", "pola gambar", "figural"] },
  { file: "latihan-figural-ketaksamaan-2.pdf", title: "Latihan Soal Figural Ketaksamaan 2", subject: "PSIKOTES", keys: ["beda gambar", "ketaksamaan", "pola gambar", "figural"] },
  { file: "latihan-menyusun-gambar.pdf", title: "Latihan Soal Menyusun Gambar", subject: "PSIKOTES", keys: ["menyusun potongan", "menyusun gambar", "figural"] },
  { file: "materi-jejaring-kerja.pdf", title: "Materi Kepribadian: Jejaring Kerja", subject: "PSIKOTES", keys: ["jejaring", "kerja sama", "kepribadian"] },
  { file: "latihan-jejaring-kerja-1.pdf", title: "Latihan Soal Jejaring Kerja 1", subject: "PSIKOTES", keys: ["jejaring", "kerja sama", "kepribadian"] },
  { file: "latihan-jejaring-kerja-3.pdf", title: "Latihan Soal Jejaring Kerja 3", subject: "PSIKOTES", keys: ["jejaring", "kerja sama", "kepribadian"] },
  { file: "materi-profesionalisme.pdf", title: "Materi Kepribadian: Profesionalisme", subject: "PSIKOTES", keys: ["profesionalisme", "kepribadian"] },
  { file: "latihan-profesionalisme-2.pdf", title: "Latihan Soal Profesionalisme 2", subject: "PSIKOTES", keys: ["profesionalisme", "kepribadian"] },
  { file: "latihan-tkp-pelayanan-publik-1.pdf", title: "Latihan Soal TKP Pelayanan Publik 1", subject: "PSIKOTES", keys: ["pelayanan publik", "tkp", "kepribadian"] },
  { file: "latihan-pelayanan-publik-3.pdf", title: "Latihan Soal TKP Pelayanan Publik 3", subject: "PSIKOTES", keys: ["pelayanan publik", "tkp", "kepribadian"] },
  // Akademik
  { file: "bilangan-real.pdf", title: "Materi Matematika: Bilangan Real", subject: "AKADEMIK", keys: ["bilangan real", "bilangan", "matematika"] },
  { file: "aljabar-persamaan-linear.pdf", title: "Materi Aljabar dan Persamaan Linear (1)", subject: "AKADEMIK", keys: ["aljabar", "persamaan linear", "matematika"] },
  { file: "aljabar-persamaan-linear-pertemuan-2.pdf", title: "Materi Aljabar dan Persamaan Linear (2)", subject: "AKADEMIK", keys: ["aljabar", "persamaan linear", "matematika"] },
  { file: "pertidaksamaan-linear-nilai-mutlak.pdf", title: "Materi Pertidaksamaan Linear dan Nilai Mutlak", subject: "AKADEMIK", keys: ["pertidaksamaan", "persamaan linear", "matematika"] },
  { file: "vocabulary-parts-of-speech.pdf", title: "Bahasa Inggris: Vocabulary dan Parts of Speech", subject: "AKADEMIK", keys: ["vocabulary", "parts of speech", "bahasa inggris"] },
  { file: "basic-english-grammar.pdf", title: "Bahasa Inggris: Basic Grammar", subject: "AKADEMIK", keys: ["grammar", "tenses", "bahasa inggris"] },
  { file: "subject-verb-agreement.pdf", title: "Bahasa Inggris: Subject-Verb Agreement", subject: "AKADEMIK", keys: ["subjek-verb", "sva", "subject", "bahasa inggris"] },
  { file: "sejarah-indonesia.pdf", title: "Pengetahuan Umum: Sejarah Indonesia & Sejarah Polri", subject: "AKADEMIK", keys: ["sejarah indonesia", "sejarah polri", "sejarah", "pengetahuan umum"] },
  { file: "hubungan-internasional-iptek.pdf", title: "Pengetahuan Umum: Hubungan Internasional & IPTEK", subject: "AKADEMIK", keys: ["hubungan internasional", "iptek", "pengetahuan umum"] },
  { file: "ekonomi-keuangan-dasar.pdf", title: "Pengetahuan Umum: Ekonomi dan Keuangan Dasar", subject: "AKADEMIK", keys: ["ekonomi", "pengetahuan umum"] },
  { file: "uu-2-2002-kepolisian.pdf", title: "UU No. 2 Tahun 2002 tentang Kepolisian", subject: "AKADEMIK", keys: ["uu no. 2", "uu 2/2002", "kepolisian"] },
  // Jasmani
  { file: "jogging-strava.pdf", title: "Jasmani: Jogging dengan Strava", subject: "JASMANI", keys: ["teknik dasar lari", "lari 12 menit", "lari"] },
];

// ---------- Penyimpanan file (disk VPS, sama dengan src/lib/storage.ts) ----------
// src/lib/storage.ts tidak bisa dipakai di luar Next.js ("server-only"), jadi ditulis ulang singkat di sini.
function uploadDir() {
  return path.resolve(process.env.UPLOAD_DIR || "uploads");
}
function sniff(buf: Buffer): "application/pdf" | "image/png" | "image/jpeg" | null {
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  return null;
}
async function simpan(scope: "materi" | "soal", programId: string, buf: Buffer, type: string) {
  if (process.env.BLOB_STORE_ID || process.env.VERCEL) throw new Error("Skrip ini hanya untuk penyimpanan disk (VPS).");
  const ext = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" }[type];
  const key = `${scope}/${programId}/${randomBytes(16).toString("hex")}.${ext}`;
  const full = path.join(uploadDir(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf);
  return key;
}
const sidik = (buf: Buffer) => createHash("sha256").update(buf).digest("hex").slice(0, 16);

// ---------- Bank soal ----------
async function imporBankSoal(programId: string) {
  const existing = new Map(
    (await db.question.findMany({ where: { programId }, select: { id: true, fingerprint: true, imageId: true, source: true } })).map((q) => [q.fingerprint, q]),
  );
  const stored = new Map(
    (await db.storedFile.findMany({ where: { programId, scope: "SOAL", name: { startsWith: "lama-" } }, select: { id: true, name: true } })).map(
      (f) => [f.name.split(":")[1] ?? "", f.id],
    ),
  );

  async function gambarId(name: string | null | undefined): Promise<string | null> {
    if (!name) return null;
    const key = imageKey(name);
    let buf: Buffer;
    try {
      buf = readFileSync(new URL(`bank-soal/gambar/${(GAMBAR_SAMA[key] ?? key).toUpperCase()}.png`, KONTEN));
    } catch {
      return null;
    }
    const hash = sidik(buf);
    const hit = stored.get(hash);
    if (hit) return hit;
    const type = sniff(buf);
    if (!type || type === "application/pdf") return null;
    const storageKey = await simpan("soal", programId, buf, type);
    const f = await db.storedFile.create({
      data: { programId, scope: "SOAL", storageKey, name: `lama-${key}.png:${hash}`, contentType: type, size: buf.length },
    });
    stored.set(hash, f.id);
    return f.id;
  }

  async function gambarSoal(d: QuestionDraft) {
    const imageId = await gambarId(d.image);
    let lengkap = !d.image || !!imageId;
    const options = [];
    for (const o of d.options) {
      const id = await gambarId(o.image);
      if (o.image && !id) lengkap = false;
      options.push({ label: o.label, text: o.text, imageId: id, ...(o.points != null ? { points: o.points } : {}) });
    }
    return { imageId, options, lengkap };
  }

  const ringkasan: string[] = [];
  for (const src of BANK_SOAL) {
    const parsed = parseQuestionRows(readXlsx(readFileSync(new URL(`bank-soal/${src.file}`, KONTEN))));
    if (!parsed.ok) {
      ringkasan.push(`${src.category}: DILEWATI, file tidak terbaca (${parsed.errors.slice(0, 2).join("; ")})`);
      continue;
    }
    let baru = 0;
    let dilengkapi = 0;
    let nonaktif = 0;
    for (const d of parsed.drafts) {
      const fp = fingerprint(d, src.category);
      const old = existing.get(fp);
      const butuhGambar = referencedImages([d]).length > 0;
      const belumDiisi = d.options.some((o) => /^ubah$/i.test(o.text.trim()));
      if (old) {
        // Soal lama yang dulu tersimpan tanpa gambar dilengkapi; soal lain tidak disentuh.
        if (!butuhGambar || old.imageId) continue;
        const g = await gambarSoal(d);
        if (!g.lengkap) continue;
        await db.question.update({ where: { id: old.id }, data: { imageId: g.imageId, options: g.options, missingImages: [] } });
        dilengkapi++;
        continue;
      }
      const g = await gambarSoal(d);
      const aktif = g.lengkap && !belumDiisi;
      if (!aktif) nonaktif++;
      const q = await db.question.create({
        data: {
          programId,
          subject: src.subject,
          category: src.category,
          type: d.type,
          text: d.text,
          imageId: g.imageId,
          options: g.options,
          answer: d.answer,
          explanation: d.explanation,
          videoUrl: d.videoUrl,
          weight: d.weight,
          source: `${SUMBER}: ${src.file}`,
          fingerprint: fp,
          active: aktif,
          missingImages: g.lengkap ? [] : referencedImages([d]),
        },
      });
      // File lama memuat beberapa soal ganda (teks dan opsi sama): cukup disimpan sekali.
      existing.set(fp, { id: q.id, fingerprint: fp, imageId: q.imageId, source: q.source });
      baru++;
    }
    ringkasan.push(
      `${src.category}: ${parsed.drafts.length} soal di file, ${baru} baru` +
        (dilengkapi ? `, ${dilengkapi} dilengkapi gambarnya` : "") +
        (nonaktif ? `, ${nonaktif} disimpan NONAKTIF (opsi "UBAH"/gambar kurang)` : ""),
    );
  }
  return ringkasan;
}

// ---------- Materi PDF ----------
async function imporMateri(programId: string) {
  const items = await db.syllabusItem.findMany({
    where: { programId },
    orderBy: [{ month: "asc" }, { position: "asc" }],
    select: { id: true, month: true, subject: true, topic: true, subtopic: true },
  });
  const ringkasan: string[] = [];
  for (const m of MATERI) {
    const buf = readFileSync(new URL(`materi/${m.file}`, KONTEN));
    if (sniff(buf) !== "application/pdf") {
      ringkasan.push(`${m.title}: DILEWATI, bukan PDF`);
      continue;
    }
    let item: (typeof items)[number] | undefined;
    for (const k of m.keys) {
      item = items.find((i) => i.subject === m.subject && `${i.topic} ${i.subtopic ?? ""}`.toLowerCase().includes(k));
      if (item) break;
    }
    if (!item) {
      ringkasan.push(`${m.title}: DILEWATI, belum ada materi silabus yang cocok`);
      continue;
    }
    const nama = `${m.file}:${sidik(buf)}`;
    const file =
      (await db.storedFile.findFirst({ where: { programId, scope: "MATERI", name: nama } })) ??
      (await db.storedFile.create({
        data: {
          programId,
          scope: "MATERI",
          storageKey: await simpan("materi", programId, buf, "application/pdf"),
          name: nama,
          contentType: "application/pdf",
          size: buf.length,
        },
      }));
    const ada = await db.material.findFirst({ where: { programId, fileId: file.id } });
    if (ada) {
      ringkasan.push(`${m.title}: sudah ada`);
      continue;
    }
    const position = await db.material.count({ where: { syllabusItemId: item.id } });
    await db.material.create({
      data: { programId, syllabusItemId: item.id, title: m.title, kind: "PDF", fileId: file.id, position },
    });
    ringkasan.push(`${m.title} → bulan ${item.month}, "${item.topic}"`);
  }
  return ringkasan;
}

// ---------- Akun uji (opsional) ----------
async function aktifkanAkunUji(programId: string) {
  const ringkasan: string[] = [];
  for (const phone of ["6280000000201", "6280000000301"]) {
    const u = await db.user.findUnique({ where: { phone } });
    if (!u) {
      ringkasan.push(`Akun ${phone} tidak ditemukan`);
      continue;
    }
    await db.user.update({ where: { id: u.id }, data: { status: "AKTIF", failedLogins: 0, lockedUntil: null } });
    ringkasan.push(`${u.name}: AKTIF (buat tautan atur sandi di Panel Admin)`);
  }
  if (!(await db.user.findUnique({ where: { phone: "6280000000202" } }))) {
    const guru1 = await db.user.findUnique({ where: { phone: "6280000000201" }, include: { coachedClasses: { select: { id: true } } } });
    const kelas = guru1?.coachedClasses.length
      ? guru1.coachedClasses
      : await db.classGroup.findMany({ where: { programId }, select: { id: true } });
    await db.user.create({
      data: {
        name: "Guru Uji Polri 2",
        phone: "6280000000202",
        role: "PELATIH",
        passwordHash: await bcrypt.hash(randomBytes(24).toString("hex"), 12),
        coachedClasses: { connect: kelas.map((c) => ({ id: c.id })) },
      },
    });
    ringkasan.push("Guru Uji Polri 2 (0800-0000-0202): DIBUAT (buat tautan atur sandi di Panel Admin)");
  }
  return ringkasan;
}

async function main() {
  const polri = await db.program.findUniqueOrThrow({ where: { slug: "polri" } });
  console.log("== Bank soal Polri");
  for (const l of await imporBankSoal(polri.id)) console.log(" -", l);
  console.log("== Materi PDF");
  for (const l of await imporMateri(polri.id)) console.log(" -", l);
  if (process.argv.includes("--aktifkan-akun-uji")) {
    console.log("== Akun uji");
    for (const l of await aktifkanAkunUji(polri.id)) console.log(" -", l);
  }
  await db.activityLog.create({
    data: {
      actorName: "Sistem (impor konten)",
      actorRole: "SUPERADMIN",
      action: "konten.impor",
      summary: "Mengimpor bank soal dan materi PDF Rumah Binlat dari Google Drive ke Program Polri",
    },
  });
  console.log("Selesai.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
