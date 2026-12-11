// Mengisi data awal: daftar Program, paket + kelas + silabus uji coba Polri, dan akun admin pertama.
// Tidak membuat data siswa (data siswa dummy: npm run db:dummy).
// Jalankan: npm run db:seed  (aman dijalankan berulang kali)
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { normalizePhone } from "../src/lib/phone";
import { DEFAULT_WEEKLY_SLOTS, accessUntil, todayDate } from "../src/lib/jadwal";
import { parseSyllabusCsv } from "../src/lib/silabus";
import { seedSimulasiGuru } from "./seed-simulasi-guru";
import { seedKecermatanTetap } from "./seed-kecermatan-tetap";
import { DELIVERY_LABEL, PERINTIS, POLRI_PADAT, POLRI_PRICES } from "../src/lib/paket";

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
  await seedKecermatanPolri();
  await seedKecermatanTetap(db);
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

// Sidik sandi (bcrypt, bukan sandi asli) akun uji coba. Sandi aslinya hanya ada di dokumen
// "Daftar akun uji coba" milik pemilik. Hanya dipakai bila UJI_COBA=1 dan akun belum pernah dipakai masuk.
const UJI_HASH = {
  rubi1: "$2b$12$9I1Nf1uS0XIvEsUGSurgd.NQTRFPlJ.FH0fEzvoApwr4/xu5.jeZq",
  rubi2: "$2b$12$NClybCpK94ZTRz7LDOfe6.PcWRonMbCo8Pk.0ei3qahPDVsf22vfu",
  rubi3: "$2b$12$EqhYAmXw0ojmJl0y3O.Txuaou24omT4VljeHmVO./3RZ/SPe5gIcG",
  guru: "$2b$12$9XqyS08HwK5br8tCTJ5oM.oVghMjJZltqD10tVRGXP4dSLGpQ3yj2",
  siswa: "$2b$12$TA/BKWnyTb4kf.NJHGoHoORmoU8PBafcvobgHBcYqTibq86cTy75K",
} as const;

/**
 * Akun admin operasional "Admin RUBI 1–3" (RUBI = Rumah Binlat) dengan nomor sementara 0800-0000-090x
 * (nomor bebas pulsa, bukan milik siapa pun).
 * - Situs uji coba (UJI_COBA=1): aktif dengan sandi uji, selama akun belum pernah dipakai masuk.
 * - Selain itu: dibuat NONAKTIF dengan sandi acak; Super Admin mengganti nomor, mengaktifkan, lalu mengirim tautan atur sandi.
 * Setelah pernah dipakai masuk, seed tidak mengubah akun ini lagi.
 */
async function seedRubiAdmins() {
  const uji = process.env.UJI_COBA === "1";
  for (let i = 1; i <= 3; i++) {
    const name = `Admin RUBI ${i}`;
    const phone = `62800000009${String(i).padStart(2, "0")}`; // 0800-0000-090x
    const oldPhone = `62800000000${String(i).padStart(2, "0")}`; // nomor sementara versi pertama, bentrok dengan data dummy
    const hash = UJI_HASH[`rubi${i}` as "rubi1"];
    let user = await db.user.findFirst({ where: { name, role: "ADMIN" } });
    if (user && user.phone === oldPhone && !(await db.user.findUnique({ where: { phone } }))) {
      user = await db.user.update({ where: { id: user.id }, data: { phone } });
    }
    if (!user) {
      if (await db.user.findUnique({ where: { phone } })) continue;
      await db.user.create({
        data: {
          name,
          phone,
          role: "ADMIN",
          status: uji ? "AKTIF" : "NONAKTIF",
          passwordHash: uji ? hash : await bcrypt.hash(randomBytes(24).toString("hex"), 12),
        },
      });
      console.log(`${name} dibuat.`);
    } else if (uji && !user.lastLoginAt && user.phone === phone) {
      await db.user.update({ where: { id: user.id }, data: { status: "AKTIF", passwordHash: hash } });
    }
  }
}

/**
 * Situs uji coba saja (UJI_COBA=1): satu guru uji dan satu siswa uji (dewasa, data buatan) di Program Polri.
 * Siswa uji masuk kelas mandiri yang mulai pada hari akun dibuat, supaya kuis/try out langsung bisa dicoba.
 */
async function seedTestAccounts() {
  if (process.env.UJI_COBA !== "1") return;
  const polri = await db.program.findUniqueOrThrow({ where: { slug: "polri" } });
  const mandiri =
    (await db.classGroup.findFirst({ where: { programId: polri.id, mode: "MANDIRI" } })) ??
    (await db.classGroup.create({
      data: {
        programId: polri.id,
        name: "Polri Mandiri Uji Coba",
        mode: "MANDIRI",
        slots: { create: DEFAULT_WEEKLY_SLOTS.map((s) => ({ ...s, level: null })) },
      },
    }));
  const angkatan = await db.classGroup.findFirst({ where: { programId: polri.id, mode: "ANGKATAN" } });

  if (!(await db.user.findUnique({ where: { phone: "6280000000201" } }))) {
    await db.user.create({
      data: {
        name: "Guru Uji Polri",
        phone: "6280000000201",
        role: "PELATIH",
        passwordHash: UJI_HASH.guru,
        coachedClasses: { connect: [mandiri, ...(angkatan ? [angkatan] : [])].map((c) => ({ id: c.id })) },
      },
    });
    console.log("Guru Uji Polri dibuat.");
  }

  if (!(await db.user.findUnique({ where: { phone: "6280000000301" } }))) {
    const pkg = await db.package.findFirst({
      where: { programId: polri.id, durationMonths: 3, deliveryMode: "ONLINE" },
    });
    const start = todayDate();
    await db.user.create({
      data: {
        name: "Siswa Uji Polri",
        phone: "6280000000301",
        role: "SISWA",
        birthDate: new Date(Date.UTC(2005, 0, 1)),
        passwordHash: UJI_HASH.siswa,
        enrollments: {
          create: {
            programId: polri.id,
            packageId: pkg?.id,
            classGroupId: mandiri.id,
            startDate: start,
            accessUntil: pkg ? accessUntil(start, pkg.durationMonths) : null,
          },
        },
      },
    });
    console.log("Siswa Uji Polri dibuat.");
  }
}

/**
 * Saat mode uji coba DIMATIKAN (UJI_COBA bukan "1"): kunci semua akun uji yang masih memakai sandi uji,
 * supaya sandi uji yang pernah dibagikan tidak bisa dipakai masuk di situs sungguhan.
 * - Admin RUBI 1–3, Guru Uji Polri, Siswa Uji Polri yang sandinya belum pernah diganti: NONAKTIF + sandi acak.
 *   (Super Admin bisa mengaktifkan lagi Admin RUBI lalu mengirim tautan atur sandi.)
 * - Akun data dummy (nama "... Dummy ...", nomor 0800-0000-00xx): NONAKTIF.
 * Sesi masuk akun-akun itu juga dihapus. Aman dijalankan berulang kali.
 */
async function lockTestAccounts() {
  if (process.env.UJI_COBA === "1") return;
  const ujiHashes = Object.values(UJI_HASH) as string[];
  const targets = await db.user.findMany({
    where: {
      status: { not: "NONAKTIF" },
      OR: [
        { passwordHash: { in: ujiHashes } },
        { name: { contains: "Dummy" }, phone: { startsWith: "62800000000" } },
      ],
    },
    select: { id: true, name: true, passwordHash: true },
  });
  for (const u of targets) {
    await db.user.update({
      where: { id: u.id },
      data: {
        status: "NONAKTIF",
        ...(ujiHashes.includes(u.passwordHash)
          ? { passwordHash: await bcrypt.hash(randomBytes(24).toString("hex"), 12) }
          : {}),
      },
    });
    await db.session.deleteMany({ where: { userId: u.id } });
    console.log(`Mode uji coba mati: akun uji "${u.name}" dinonaktifkan.`);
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

  // Paket padat (sementara): dibuat sekali bila belum ada; sesudahnya harga diatur dari Panel Admin.
  const padatName = `Polri Padat ${DELIVERY_LABEL[POLRI_PADAT.mode]} ${POLRI_PADAT.months} bulan`;
  if (!(await db.package.findFirst({ where: { programId: polri.id, name: padatName } }))) {
    await db.package.create({
      data: {
        programId: polri.id,
        name: padatName,
        durationMonths: POLRI_PADAT.months,
        deliveryMode: POLRI_PADAT.mode,
        priceRupiah: POLRI_PADAT.price,
        intensive: true,
        description: "Materi 6 bulan dipadatkan dalam 3 bulan (pertemuan lebih rapat).",
      },
    });
    console.log(`${padatName} dibuat.`);
  }

  // 12 paket Polri dengan harga yang dikunci 6 Des 2026 (online / hybrid / tatap muka × 1, 3, 6, 12 bulan).
  const pkgCount = await db.package.count({ where: { programId: polri.id, intensive: false } });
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
  .then(seedTestAccounts)
  .then(lockTestAccounts)
  .then(() => seedSimulasiGuru(db))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

/**
 * Latihan kecermatan Polri bawaan (sekali saja): 10 kolom x 50 soal, 60 detik per kolom, angka/huruf/simbol
 * bergantian, boleh diulang, terbuka selama masa belajar. Admin bisa membuat versi lain di menu Kuis & try out.
 */
async function seedKecermatanPolri() {
  const polri = await db.program.findUniqueOrThrow({ where: { slug: "polri" } });
  const ada = await db.assessment.count({ where: { programId: polri.id, kecermatan: { not: Prisma.DbNull } } });
  if (ada > 0) return;
  await db.assessment.create({
    data: {
      programId: polri.id,
      title: "Latihan Tes Kecermatan (angka, huruf, simbol)",
      kind: "KUIS",
      subject: "PSIKOTES",
      durationMinutes: 10,
      maxAttempts: 0,
      shuffle: false,
      showReview: true,
      psikoLevel: "BINTARA",
      kecermatan: { jenis: "CAMPUR", kolom: 10, detik: 60, butir: 50 },
    },
  });
  console.log("Latihan kecermatan Polri dibuat.");
}
