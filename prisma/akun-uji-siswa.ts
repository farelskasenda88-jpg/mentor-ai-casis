// Akun murid UJI COBA (data buatan, bukan siswa sungguhan) untuk mencoba aplikasi di mentoraicasis.com.
// Permintaan pemilik 11 Des 2026: 5 murid Polri, 3 murid TNI, 3 murid Sekolah Kedinasan.
//
// Jalankan di VPS: docker compose run --rm migrate "npx tsx prisma/akun-uji-siswa.ts"
// - Nomor HP buatan 0800-0000-03xx (bukan nomor sungguhan), umur 19 tahun (tidak perlu persetujuan orang tua).
// - Sandi acak dan tidak diketahui siapa pun: admin membuat tautan atur sandi di Panel Admin
//   ("Atur ulang kata sandi"), lalu membuka tautan itu untuk membuat sandi.
// - Polri: paket 3 bulan online + kelas mandiri, mulai hari ini (jadwal & materi langsung terbuka).
//   TNI & Sekolah Kedinasan: hanya terdaftar di programnya; paket, kelas, dan silabus program itu belum ada.
// Aman diulang: akun yang nomornya sudah ada dilewati.
import "dotenv/config";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { accessUntil, todayDate } from "../src/lib/jadwal";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const AKUN: { slug: string; label: string; phones: string[] }[] = [
  { slug: "polri", label: "Polri", phones: ["302", "303", "304", "305", "306"] },
  { slug: "tni", label: "TNI", phones: ["311", "312", "313"] },
  { slug: "sekolah-kedinasan", label: "Kedinasan", phones: ["321", "322", "323"] },
];

async function main() {
  const start = todayDate();
  for (const grup of AKUN) {
    const program = await db.program.findUniqueOrThrow({ where: { slug: grup.slug } });
    const pkg = await db.package.findFirst({
      where: { programId: program.id, durationMonths: 3, deliveryMode: "ONLINE", active: true },
    });
    const kelas = await db.classGroup.findFirst({
      where: { programId: program.id, mode: "MANDIRI", active: true },
      orderBy: { createdAt: "asc" },
    });
    let no = grup.slug === "polri" ? 2 : 1; // "Siswa Uji Polri" (0301) sudah ada
    for (const p of grup.phones) {
      const phone = `6280000000${p}`;
      const name = `Siswa Uji ${grup.label} ${no++}`;
      if (await db.user.findUnique({ where: { phone } })) {
        console.log(` - ${name} (0800-0000-0${p}): sudah ada, dilewati`);
        continue;
      }
      await db.user.create({
        data: {
          name,
          phone,
          role: "SISWA",
          birthDate: new Date(Date.UTC(2007, 0, 1)),
          passwordHash: await bcrypt.hash(randomBytes(24).toString("hex"), 12),
          enrollments: {
            create: {
              programId: program.id,
              packageId: pkg?.id ?? null,
              classGroupId: kelas?.id ?? null,
              startDate: start,
              accessUntil: pkg ? accessUntil(start, pkg.durationMonths) : null,
            },
          },
        },
      });
      console.log(` - ${name} (0800-0000-0${p}): DIBUAT${pkg ? ` · ${pkg.name}` : " · tanpa paket"}${kelas ? ` · ${kelas.name}` : " · tanpa kelas"}`);
    }
  }
  await db.activityLog.create({
    data: {
      actorName: "Sistem (akun uji)",
      actorRole: "SUPERADMIN",
      action: "siswa.uji",
      summary: "Membuat akun murid uji coba: 5 Polri, 3 TNI, 3 Sekolah Kedinasan (data buatan)",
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
