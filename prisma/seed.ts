// Mengisi data awal: daftar Program dan akun admin pertama.
// Jalankan: npm run db:seed  (aman dijalankan berulang kali)
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { normalizePhone } from "../src/lib/phone";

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
  const adminCount = await db.user.count({ where: { role: "ADMIN" } });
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
      role: "ADMIN",
      passwordHash: await bcrypt.hash(SEED_ADMIN_PASSWORD, 12),
    },
  });
  console.log("Admin pertama dibuat.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
