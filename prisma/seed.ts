// Mengisi data awal: daftar Program, paket + kelas + silabus uji coba Polri, dan akun admin pertama.
// Tidak membuat data siswa (data siswa dummy: npm run db:dummy).
// Jalankan: npm run db:seed  (aman dijalankan berulang kali)
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { normalizePhone } from "../src/lib/phone";
import { DEFAULT_WEEKLY_SLOTS } from "../src/lib/jadwal";
import { parseSyllabusCsv } from "../src/lib/silabus";
import { DELIVERY_LABEL, PERINTIS, POLRI_PRICES } from "../src/lib/paket";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

// Urutan dan nama dari Silabus Rumah Binlat 2027 + jalur yang direncanakan.
const PROGRAMS = [
  { slug: "polri", name: "Polri", description: "Bintara/Tamtama Polri" },
  { slug: "tni", name: "TNI", description: "Bintara/Tamtama TNI" },
  { slug: "akpol-akmil", name: "Akpol / Akmil", description: "Taruna Akpol dan Akmil" },
  { slug: "sekolah-kedinasan", name: "Sekolah Kedinasan", description: "Akademik SKD" },
  { slug: "smart", name: "SMART (12 bulan, sore)", description: "Program panjang kelas sore" },
  { slug: "cpns", name: "CPNS", description: "Persiapan SKD CPNS" },
  { slug: "sma-taruna-nusantara", name: "SMA Taruna Nusantara", description: "Siswa SMP kelas 3" },
  { slug: "satpam", name: "Satpam", description: "Pelatihan dan sertifikasi satpam" },
];

async function main() {
  for (const [i, p] of PROGRAMS.entries()) {
    await db.program.upsert({
      where: { slug: p.slug },
      update: {},
      create: { ...p, sortOrder: i },
    });
  }
  console.log(`Program: ${PROGRAMS.length} siap.`);
  await seedPolriTrial();
  await recoverAdmin();

  const { SEED_ADMIN_NAME, SEED_ADMIN_PHONE, SEED_ADMIN_PASSWORD } = process.env;
  if (!SEED_ADMIN_PHONE || !SEED_ADMIN_PASSWORD) {
    console.log("Lewati admin: isi SEED_ADMIN_PHONE dan SEED_ADMIN_PASSWORD di .env untuk membuat admin pertama.");
    return;
  }
  const phone = normalizePhone(SEED_ADMIN_PHONE);
  if (!phone) throw new Error("SEED_ADMIN_PHONE tidak valid");
  if (SEED_ADMIN_PASSWORD.length < 10) throw new Error("SEED_ADMIN_PASSWORD minimal 10 karakter");
  // Seed HANYA membuat admin pertama saat database belum punya admin sama sekali.
  // Setelah itu nomor/akun admin diatur dari Panel Admin, bukan dari variabel SEED_ADMIN_*.
  // Ini mencegah nomor lama (mis. nomor pribadi yang sudah diganti di Panel Admin)
  // dibuat ulang atau diaktifkan kembali setiap kali aplikasi di-deploy.
  const adminCount = await db.user.count({ where: { role: { in: ["ADMIN", "SUPERADMIN"] } } });
  if (adminCount > 0) {
    console.log("Admin sudah ada, seed admin dilewati (atur akun admin dari Panel Admin).");
    return;
  }
  const existing = await db.user.findUnique({ where: { phone } });
  if (existing) {
    console.log("SEED_ADMIN_PHONE sudah dipakai akun lain, admin pertama tidak dibuat.");
    return;
  }
  await db.user.create({
    data: {
      name: SEED_ADMIN_NAME || "Admin Rumah Binlat",
      phone,
      // Admin pertama = pemilik = Super Admin.
      role: "SUPERADMIN",
      passwordHash: await bcrypt.hash(SEED_ADMIN_PASSWORD, 12),
    },
  });
  console.log("Admin pertama (Super Admin) dibuat.");
}

/**
 * Akun admin operasional "Admin RUBI 1–3" (RUBI = Rumah Binlat) dengan nomor palsu 0800-0000-000x
 * (nomor bebas pulsa, bukan milik siapa pun). Dibuat NONAKTIF dengan sandi acak yang tidak diketahui siapa pun.
 * Super Admin nanti: Ganti nomor HP -> Aktifkan -> buat tautan atur sandi untuk dikirim ke WhatsApp admin.
 * Hanya dibuat sekali; bila namanya sudah ada (walau nomornya sudah diganti), dilewati.
 */
async function seedRubiAdmins() {
  for (let i = 1; i <= 3; i++) {
    const name = `Admin RUBI ${i}`;
    const phone = `62800000000${String(i).padStart(2, "0")}`; // 0800-0000-000x
    const exists = await db.user.findFirst({ where: { OR: [{ name, role: "ADMIN" }, { phone }] } });
    if (exists) continue;
    await db.user.create({
      data: { name, phone, role: "ADMIN", status: "NONAKTIF", passwordHash: await bcrypt.hash(randomBytes(24).toString("hex"), 12) },
    });
    console.log(`${name} dibuat (nonaktif, nomor sementara).`);
  }
}

/**
 * Pemulihan darurat bila SEMUA admin lupa kata sandi (tidak ada admin lain yang bisa membuat tautan).
 * Isi PULIHKAN_ADMIN_HP (nomor akun admin) dan PULIHKAN_ADMIN_SANDI (sandi baru, min. 10 karakter)
 * di Vercel, deploy ulang, masuk, lalu HAPUS kedua variabel itu.
 */
async function recoverAdmin() {
  const { PULIHKAN_ADMIN_HP, PULIHKAN_ADMIN_SANDI } = process.env;
  if (!PULIHKAN_ADMIN_HP && !PULIHKAN_ADMIN_SANDI) return;
  const phone = normalizePhone(PULIHKAN_ADMIN_HP ?? "");
  if (!phone || !PULIHKAN_ADMIN_SANDI) {
    console.log("Pemulihan admin dilewati: isi PULIHKAN_ADMIN_HP dan PULIHKAN_ADMIN_SANDI dengan benar.");
    return;
  }
  if (PULIHKAN_ADMIN_SANDI.length < 10 || !/[A-Za-z]/.test(PULIHKAN_ADMIN_SANDI) || !/[0-9]/.test(PULIHKAN_ADMIN_SANDI)) {
    console.log("Pemulihan admin dilewati: PULIHKAN_ADMIN_SANDI minimal 10 karakter, berisi huruf dan angka.");
    return;
  }
  const admin = await db.user.findUnique({ where: { phone } });
  if (!admin || (admin.role !== "ADMIN" && admin.role !== "SUPERADMIN")) {
    console.log("Pemulihan admin dilewati: nomor itu bukan akun admin.");
    return;
  }
  if (await bcrypt.compare(PULIHKAN_ADMIN_SANDI, admin.passwordHash)) {
    console.log("Pemulihan admin: sandi sudah sama. HAPUS variabel PULIHKAN_ADMIN_* di Vercel.");
    return;
  }
  await db.user.update({
    where: { id: admin.id },
    data: {
      passwordHash: await bcrypt.hash(PULIHKAN_ADMIN_SANDI, 12),
      status: "AKTIF",
      failedLogins: 0,
      lockedUntil: null,
    },
  });
  await db.session.deleteMany({ where: { userId: admin.id } });
  console.log("Pemulihan admin: kata sandi admin diganti. SEGERA HAPUS variabel PULIHKAN_ADMIN_* di Vercel.");
}

/**
 * Uji coba pertama: Program Polri, satu paket, satu kelas angkatan, silabus Rumah Binlat 2027.
 * Hanya dibuat bila belum ada; perubahan admin di panel tidak ditimpa.
 */
async function seedPolriTrial() {
  const polri = await db.program.findUniqueOrThrow({ where: { slug: "polri" } });

  const itemCount = await db.syllabusItem.count({ where: { programId: polri.id } });
  if (itemCount === 0) {
    const csv = readFileSync(new URL("./data/silabus-polri-2027.csv", import.meta.url), "utf8");
    const parsed = parseSyllabusCsv(csv);
    if (!parsed.ok) throw new Error(`Silabus Polri tidak valid: ${parsed.errors.join("; ")}`);
    await db.syllabusItem.createMany({
      data: parsed.rows.map((r) => ({ ...r, programId: polri.id, source: "Silabus Rumah Binlat 2027" })),
    });
    console.log(`Silabus Polri: ${parsed.rows.length} materi diimpor.`);
  }

  // 12 paket Polri dengan harga yang dikunci 6 Des 2026 (online / hybrid / tatap muka × 1, 3, 6, 12 bulan).
  const pkgCount = await db.package.count({ where: { programId: polri.id } });
  if (pkgCount === 0) {
    await db.package.createMany({
      data: POLRI_PRICES.map((p) => ({
        programId: polri.id,
        name: `Polri ${DELIVERY_LABEL[p.mode]} ${p.months} bulan`,
        durationMonths: p.months,
        deliveryMode: p.mode,
        priceRupiah: p.price,
        promoPriceRupiah: p.perintis ?? null,
        promoLabel: p.perintis ? PERINTIS.label : null,
        promoUntil: p.perintis ? PERINTIS.until : null,
        description:
          p.mode === "TATAP_MUKA" && p.months === 12 ? "6 bulan tatap muka + 6 bulan hybrid" : null,
      })),
    });
    console.log(`Paket Polri: ${POLRI_PRICES.length} paket dibuat.`);
  }

  const classCount = await db.classGroup.count({ where: { programId: polri.id } });
  if (classCount === 0) {
    await db.classGroup.create({
      data: {
        programId: polri.id,
        name: "Polri Angkatan Uji Coba",
        mode: "ANGKATAN",
        startDate: new Date(Date.UTC(2027, 0, 4)), // Senin, 4 Januari 2027
        capacity: 20,
        slots: { create: DEFAULT_WEEKLY_SLOTS.map((s) => ({ ...s, level: null })) },
      },
    });
    console.log("Kelas Polri Angkatan Uji Coba dibuat.");
  }
}

// Admin RUBI dibuat setelah Super Admin pertama, supaya pemilik tetap menjadi Super Admin.
main()
  .then(seedRubiAdmins)
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
