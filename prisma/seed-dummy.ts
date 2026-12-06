// Data siswa DUMMY untuk uji coba menyeluruh (bukan data siswa sungguhan).
// Jalankan manual: DUMMY_PASSWORD=... npm run db:dummy
// Membuat di Program Polri:
// - 5 siswa dummy dewasa: 3 di kelas angkatan (tingkat C, A, B), 2 di kelas mandiri
//   (Siswa 4 mulai 10 hari lalu, Siswa 5 mulai 30 hari lalu dan sudah ikut semua try out penempatan);
// - 1 pelatih dummy yang memegang kedua kelas;
// - bank soal contoh (soal buatan, bukan soal asli Rumah Binlat), kuis, try out penempatan, dan contoh nilai.
// Nomor HP memakai awalan 62800000000xx yang tidak dipakai operator. Aman dijalankan berulang kali.
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_WEEKLY_SLOTS, accessUntil, addDays, todayDate } from "../src/lib/jadwal";
import { fingerprint, type QuestionDraft } from "../src/lib/bank-soal";
import { gradeAttempt, isPlacementItem, type GradableQuestion } from "../src/lib/penilaian";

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
    { n: 5, level: "C" as const, cls: mandiri, start: addDays(todayDate(), -30) },
  ];
  const enrollmentByN = new Map<number, { id: string; studentId: string }>();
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
    const e = existing
      ? await db.enrollment.update({ where: { id: existing.id }, data })
      : await db.enrollment.create({ data: { ...data, studentId: user.id, programId: polri.id } });
    enrollmentByN.set(p.n, { id: e.id, studentId: user.id });
    console.log(`Siswa Dummy ${p.n}: HP 0${phone.slice(2)} · ${p.cls.name} · tingkat ${p.level}`);
  }

  // ---------- pelatih dummy ----------
  const coach = await db.user.upsert({
    where: { phone: "6280000000010" },
    update: {},
    create: { name: "Pelatih Dummy", phone: "6280000000010", role: "PELATIH", passwordHash: hash },
  });
  for (const cls of [angkatan, mandiri])
    await db.classGroup.update({ where: { id: cls.id }, data: { coaches: { connect: { id: coach.id } } } });
  console.log("Pelatih Dummy: HP 080000000010 · memegang kelas angkatan & mandiri");

  await seedQuizzes(polri.id, enrollmentByN.get(5)!, coach.id);
}

// ---------- bank soal, kuis, try out, contoh nilai ----------

type Seed = Omit<QuestionDraft, "row" | "legacyCategoryId" | "image" | "videoUrl"> & { subject: "AKADEMIK" | "PSIKOTES"; category: string };

const L = ["A", "B", "C", "D", "E"] as const;
const pg = (subject: Seed["subject"], category: string, text: string, options: string[], answer: string, explanation: string): Seed => ({
  subject,
  category,
  type: answer.includes(",") ? "PG_KOMPLEKS" : "PG",
  text,
  options: options.map((t, i) => ({ label: L[i], text: t })),
  answer,
  explanation,
  weight: 1,
});
const tkp = (text: string, points: number[]): Seed => ({
  subject: "PSIKOTES",
  category: "Kepribadian",
  type: "POIN",
  text,
  options: ["Sangat setuju", "Setuju", "Ragu-ragu", "Tidak setuju", "Sangat tidak setuju"].map((t, i) => ({
    label: L[i],
    text: t,
    points: points[i],
  })),
  answer: null,
  explanation: "Soal kepribadian: tiap pilihan punya poin berbeda.",
  weight: 1,
});

// Soal contoh buatan untuk uji coba (BUKAN soal asli Rumah Binlat).
const SEED_QUESTIONS: Seed[] = [
  pg("PSIKOTES", "Kecerdasan Numerik", "Deret: 2, 4, 8, 16, …", ["18", "24", "32", "30", "20"], "C", "Tiap suku dikali 2: 16 × 2 = 32."),
  pg("PSIKOTES", "Kecerdasan Numerik", "Deret: 3, 6, 5, 10, 9, …", ["18", "12", "8", "16", "20"], "A", "Pola ×2, −1 berulang: 9 × 2 = 18."),
  pg("PSIKOTES", "Kecerdasan Numerik", "Satu lusin pensil dibagi rata kepada 4 anak. Tiap anak mendapat …", ["2", "3", "4", "6", "12"], "B", "1 lusin = 12; 12 : 4 = 3."),
  pg("PSIKOTES", "Kecerdasan Numerik", "Mobil melaju 60 km/jam selama 2,5 jam. Jarak yang ditempuh …", ["120 km", "130 km", "140 km", "150 km", "160 km"], "D", "Jarak = 60 × 2,5 = 150 km."),
  pg("PSIKOTES", "Kecerdasan Numerik", "Perbandingan uang A dan B = 2 : 3. Jumlahnya Rp500.000. Uang B …", ["Rp200.000", "Rp250.000", "Rp300.000", "Rp350.000", "Rp400.000"], "C", "B = 3/5 × 500.000 = 300.000."),
  pg("PSIKOTES", "Kecerdasan Numerik", "25% dari 480 adalah …", ["100", "110", "120", "125", "140"], "C", "480 : 4 = 120."),
  pg("PSIKOTES", "Kecerdasan Verbal", "Sinonim kata AKURAT adalah …", ["Cepat", "Tepat", "Kuat", "Rapi", "Lambat"], "B", "Akurat = tepat/teliti."),
  pg("PSIKOTES", "Kecerdasan Verbal", "Antonim kata OPTIMIS adalah …", ["Pesimis", "Realistis", "Gigih", "Ragu", "Berani"], "A", "Lawan optimis = pesimis."),
  pg("PSIKOTES", "Kecerdasan Verbal", "Pilih DUA kata yang maknanya sama: Marah, Murka, Senang, Riang, Sedih", ["Marah", "Murka", "Senang", "Riang", "Sedih"], "A,B", "Marah dan murka bermakna sama."),
  pg("PSIKOTES", "Kecerdasan Verbal", "Polisi : Pistol = Nelayan : …", ["Laut", "Ikan", "Jala", "Perahu", "Pantai"], "C", "Alat kerja: polisi–pistol, nelayan–jala."),
  pg("PSIKOTES", "Kecerdasan Verbal", "Semua taruna disiplin. Andi seorang taruna. Maka …", ["Andi mungkin disiplin", "Andi disiplin", "Andi tidak disiplin", "Sebagian taruna disiplin", "Tidak dapat disimpulkan"], "B", "Silogisme: semua taruna disiplin, Andi taruna → Andi disiplin."),
  pg("PSIKOTES", "Kecerdasan Verbal", "Kata yang TIDAK termasuk kelompok: Mawar, Melati, Anggrek, Beringin, Kenanga", ["Mawar", "Melati", "Anggrek", "Beringin", "Kenanga"], "D", "Beringin adalah pohon, sisanya bunga."),
  tkp("Saya tetap tenang ketika diberi tugas mendadak oleh atasan.", [5, 4, 3, 2, 1]),
  tkp("Saya lebih suka menyelesaikan masalah sendiri tanpa melibatkan tim.", [1, 2, 3, 4, 5]),
  tkp("Saya mengakui kesalahan saya di depan teman.", [5, 4, 3, 2, 1]),
  tkp("Saya mudah tersinggung jika dikritik.", [1, 2, 3, 4, 5]),
  tkp("Saya menepati janji walaupun merugikan diri sendiri.", [5, 4, 3, 2, 1]),
  tkp("Aturan boleh dilanggar jika tidak ada yang melihat.", [1, 2, 3, 4, 5]),
  pg("AKADEMIK", "Pengetahuan Umum", "Ibu kota Provinsi Sulawesi Utara adalah …", ["Gorontalo", "Manado", "Bitung", "Tomohon", "Palu"], "B", "Ibu kota Sulut: Manado."),
  pg("AKADEMIK", "Pengetahuan Umum", "Lembaga yang bertugas memelihara keamanan dan ketertiban masyarakat adalah …", ["TNI", "Polri", "BIN", "Kejaksaan", "KPK"], "B", "UU No. 2 Tahun 2002 tentang Polri."),
  pg("AKADEMIK", "Pengetahuan Umum", "Semboyan Bhinneka Tunggal Ika berasal dari kitab …", ["Negarakertagama", "Sutasoma", "Arjunawiwaha", "Pararaton", "Ramayana"], "B", "Kitab Sutasoma karya Mpu Tantular."),
  pg("AKADEMIK", "Pengetahuan Umum", "Sila ke-3 Pancasila adalah …", ["Ketuhanan Yang Maha Esa", "Kemanusiaan yang adil dan beradab", "Persatuan Indonesia", "Kerakyatan …", "Keadilan sosial …"], "C", "Sila ke-3: Persatuan Indonesia."),
  pg("AKADEMIK", "Matematika", "Hasil dari 3² + 4² adalah …", ["7", "12", "25", "49", "14"], "C", "9 + 16 = 25."),
  pg("AKADEMIK", "Matematika", "Jika 2x + 5 = 17, maka x = …", ["5", "6", "7", "8", "11"], "B", "2x = 12 → x = 6."),
  pg("AKADEMIK", "Matematika", "Luas persegi panjang 8 m × 5 m adalah …", ["13 m²", "26 m²", "40 m²", "45 m²", "80 m²"], "C", "8 × 5 = 40 m²."),
  pg("AKADEMIK", "Bahasa Indonesia", "Penulisan kata yang BAKU adalah …", ["Apotik", "Apotek", "Apotiek", "Apothek", "Apoteik"], "B", "Bentuk baku: apotek."),
  pg("AKADEMIK", "Bahasa Indonesia", "Kalimat efektif di bawah ini adalah …", ["Para siswa-siswa berbaris", "Siswa-siswa berbaris rapi", "Bagi para siswa dimohon berbaris", "Para siswa-siswa sedang berbaris", "Kepada siswa-siswa berbaris"], "B", "Tidak ada pemborosan kata."),
];

async function seedQuizzes(programId: string, student5: { id: string; studentId: string }, coachId: string) {
  const ids = new Map<string, string>(); // fingerprint -> id
  for (const q of SEED_QUESTIONS) {
    const fp = fingerprint(q, q.category);
    const data = {
      subject: q.subject,
      category: q.category,
      type: q.type,
      text: q.text,
      options: q.options.map((o) => ({ label: o.label, text: o.text, imageId: null, ...(o.points != null ? { points: o.points } : {}) })),
      answer: q.answer,
      explanation: q.explanation,
      weight: q.weight,
      source: "Soal contoh uji coba",
    };
    const row = await db.question.upsert({
      where: { programId_fingerprint: { programId, fingerprint: fp } },
      update: data,
      create: { ...data, programId, fingerprint: fp },
    });
    ids.set(fp, row.id);
  }
  console.log(`Bank soal contoh: ${SEED_QUESTIONS.length} soal.`);
  const byCat = (cat: string) => SEED_QUESTIONS.filter((q) => q.category === cat).map((q) => ids.get(fingerprint(q, q.category))!);

  const items = await db.syllabusItem.findMany({ where: { programId, month: 1 } });
  const find = (topic: string) => items.find((i) => i.topic === topic);
  const placement = items.filter(isPlacementItem);

  const quizzes = [
    { title: "Kuis Numerik 1 (contoh)", kind: "KUIS" as const, subject: "PSIKOTES" as const, item: find("Pengenalan numerik 1"), q: byCat("Kecerdasan Numerik"), minutes: 10, max: 0, review: true },
    { title: "Kuis Verbal 1 (contoh)", kind: "KUIS" as const, subject: "PSIKOTES" as const, item: find("Pengenalan verbal 1"), q: byCat("Kecerdasan Verbal"), minutes: 10, max: 0, review: true },
    { title: "Latihan Pengetahuan Umum (contoh)", kind: "KUIS" as const, subject: "AKADEMIK" as const, item: undefined, q: byCat("Pengetahuan Umum"), minutes: 10, max: 0, review: true },
    { title: "Try Out Penempatan Psikotes (contoh)", kind: "TRYOUT" as const, subject: "PSIKOTES" as const, item: placement.find((p) => p.subject === "PSIKOTES"), q: [...byCat("Kecerdasan Numerik"), ...byCat("Kecerdasan Verbal"), ...byCat("Kepribadian")], minutes: 30, max: 1, review: false },
    { title: "Try Out Penempatan Akademik (contoh)", kind: "TRYOUT" as const, subject: "AKADEMIK" as const, item: placement.find((p) => p.subject === "AKADEMIK"), q: [...byCat("Pengetahuan Umum"), ...byCat("Matematika"), ...byCat("Bahasa Indonesia")], minutes: 30, max: 1, review: false },
  ];
  const created: { id: string; item?: string; q: string[] }[] = [];
  for (const z of quizzes) {
    let a = await db.assessment.findFirst({ where: { programId, title: z.title } });
    if (!a)
      a = await db.assessment.create({
        data: {
          programId,
          title: z.title,
          kind: z.kind,
          subject: z.subject,
          syllabusItemId: z.item?.id ?? null,
          durationMinutes: z.minutes,
          maxAttempts: z.max,
          showReview: z.review,
          questions: { create: z.q.map((questionId, i) => ({ questionId, position: i + 1 })) },
        },
      });
    created.push({ id: a.id, item: z.item?.id, q: z.q });
  }
  console.log(`Kuis & try out contoh: ${quizzes.length}.`);

  // Siswa Dummy 5 (mulai 30 hari lalu) sudah mengerjakan kedua try out penempatan + tes jasmani,
  // supaya admin bisa mencoba tombol "Tetapkan A/B" dari usulan sistem.
  const done = await db.attempt.count({ where: { enrollmentId: student5.id } });
  if (done === 0) {
    for (const c of created.slice(3)) {
      const qs = await db.question.findMany({ where: { id: { in: c.q } } });
      const gq: GradableQuestion[] = qs.map((q) => ({
        id: q.id,
        type: q.type,
        category: q.category,
        answer: q.answer,
        options: q.options as unknown as GradableQuestion["options"],
        weight: q.weight,
      }));
      // Jawaban contoh: sekitar 70% benar.
      const answers: Record<string, string> = {};
      gq.forEach((q, i) => {
        if (q.type === "POIN") answers[q.id] = i % 2 ? "B" : "A";
        else answers[q.id] = i % 3 === 2 ? "E" : (q.answer ?? "A");
      });
      const g = gradeAttempt(gq, answers);
      const started = addDays(new Date(), -3);
      await db.attempt.create({
        data: {
          assessmentId: c.id,
          studentId: student5.studentId,
          enrollmentId: student5.id,
          startedAt: started,
          deadline: new Date(started.getTime() + 30 * 60_000),
          submittedAt: new Date(started.getTime() + 20 * 60_000),
          questionIds: c.q,
          answers,
          score: g.score,
          points: g.points,
          maxPoints: g.maxPoints,
          correct: g.correct,
          breakdown: g.breakdown,
        },
      });
    }
    const jasmani = placement.find((p) => p.subject === "JASMANI");
    if (jasmani)
      await db.manualScore.upsert({
        where: { enrollmentId_syllabusItemId: { enrollmentId: student5.id, syllabusItemId: jasmani.id } },
        update: {},
        create: { enrollmentId: student5.id, syllabusItemId: jasmani.id, score: 72, recordedById: coachId, note: "Contoh" },
      });
    console.log("Siswa Dummy 5: nilai try out penempatan + jasmani contoh dibuat.");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
