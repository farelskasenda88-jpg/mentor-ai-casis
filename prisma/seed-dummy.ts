// Data siswa DUMMY untuk uji coba menyeluruh (bukan data siswa sungguhan).
// Jalankan manual: DUMMY_PASSWORD=... npm run db:dummy
// Membuat 4 siswa dummy dewasa di Program Polri: 3 di kelas angkatan (tingkat C, A, B) dan 1 di kelas mandiri.
// Nomor HP memakai awalan 62800000000xx yang tidak dipakai operator. Aman dijalankan berulang kali.
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_WEEKLY_SLOTS, accessUntil, addDays, todayDate } from "../src/lib/jadwal";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const password = process.env.DUMMY_PASSWORD;
  if (!password || password.length < 10) throw new Error("Isi DUMMY_PASSWORD (minimal 10 karakter).");
  if (process.env.NODE_ENV === "production" && process.env.UJI_COBA !== "1")
    throw new Error("Data dummy hanya untuk lingkungan uji coba (UJI_COBA=1).");

  const polri = await db.program.findUniqueOrThrow({ where: { slug: "polri" } });
  const pkg = await db.package.findFirstOrThrow({
    where: { programId: polri.id, active: true, durationMonths: 6 },
    orderBy: { deliveryMode: "desc" }, // tatap muka 6 bulan bila ada
  });
  const angkatan = await db.classGroup.findFirstOrThrow({ where: { programId: polri.id, mode: "ANGKATAN" } });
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

  const hash = await bcrypt.hash(password, 12);
  const mandiriStart = addDays(todayDate(), -10); // sudah berjalan 10 hari, supaya ada materi terbuka
  const people = [
    { n: 1, level: "C" as const, cls: angkatan, start: angkatan.startDate },
    { n: 2, level: "A" as const, cls: angkatan, start: angkatan.startDate },
    { n: 3, level: "B" as const, cls: angkatan, start: angkatan.startDate },
    { n: 4, level: "C" as const, cls: mandiri, start: mandiriStart },
  ];
  for (const p of people) {
    const phone = `628000000000${p.n}`;
    const user = await db.user.upsert({
      where: { phone },
      update: {},
      create: {
        name: `Siswa Dummy ${p.n}`,
        phone,
        role: "SISWA",
        birthDate: new Date(Date.UTC(2005, 0, p.n)),
        passwordHash: hash,
      },
    });
    const data = {
      packageId: pkg.id,
      classGroupId: p.cls.id,
      level: p.level,
      startDate: p.start,
      accessUntil: p.start ? accessUntil(p.start, pkg.durationMonths) : null,
    };
    const existing = await db.enrollment.findFirst({ where: { studentId: user.id, programId: polri.id } });
    if (existing) await db.enrollment.update({ where: { id: existing.id }, data });
    else await db.enrollment.create({ data: { ...data, studentId: user.id, programId: polri.id } });
    console.log(`Siswa Dummy ${p.n}: HP 0${phone.slice(2)} · ${p.cls.name} · tingkat ${p.level}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
