"use server";

// Server Action langkah 2 "Otak": paket, kelas, slot jadwal, silabus, dan penempatan siswa.
// Semua hanya untuk ADMIN.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { logActivity } from "@/lib/aktivitas";
import { parseDateOnly } from "@/lib/date";
import { DEFAULT_WEEKLY_SLOTS, MAX_LATE_DAYS, SUBJECTS, parseTime, todayDate } from "@/lib/jadwal";
import { computeAccessUntil, effectiveStart } from "@/lib/jadwal-db";
import { parseSyllabusCsv } from "@/lib/silabus";
import { slugify } from "@/lib/siswa-baru";
import { fieldErrors, type FormState } from "@/lib/validation";

const MAX_CSV_BYTES = 500_000;

const dateOnly = z.string().transform((v, ctx) => {
  const d = parseDateOnly(v);
  if (!d || d.getUTCFullYear() < 2024 || d.getUTCFullYear() > 2100) {
    ctx.addIssue({ code: "custom", message: "Tanggal tidak valid." });
    return z.NEVER;
  }
  return d;
});

const optionalDate = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const d = parseDateOnly(v);
    if (!d) {
      ctx.addIssue({ code: "custom", message: "Tanggal tidak valid." });
      return z.NEVER;
    }
    return d;
  });

const time = z.string().transform((v, ctx) => {
  const t = parseTime(v);
  if (!t) {
    ctx.addIssue({ code: "custom", message: "Jam tidak valid. Contoh: 08:00" });
    return z.NEVER;
  }
  return t;
});

function refresh(programSlug?: string, classId?: string) {
  revalidatePath("/admin");
  if (programSlug) revalidatePath(`/admin/program/${programSlug}`);
  if (classId) revalidatePath(`/admin/kelas/${classId}`);
}

/** Hitung ulang tanggal mulai & akhir akses semua siswa di sebuah kelas angkatan. */
async function syncClassEnrollments(classGroupId: string) {
  const list = await db.enrollment.findMany({
    where: { classGroupId },
    include: { classGroup: true, package: true },
  });
  for (const e of list) {
    const start = effectiveStart(e);
    await db.enrollment.update({
      where: { id: e.id },
      data: {
        startDate: start,
        accessUntil: computeAccessUntil(start, e.package?.durationMonths),
      },
    });
  }
}

// ---------- Paket ----------

const rupiahField = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return null;
    const n = Number(v.replace(/[.\s]/g, ""));
    if (!Number.isInteger(n) || n < 0) {
      ctx.addIssue({ code: "custom", message: "Harga hanya angka, mis. 3500000." });
      return z.NEVER;
    }
    return n;
  });

const PackageSchema = z.object({
  programId: z.string().min(1),
  deliveryMode: z.enum(["ONLINE", "HYBRID", "TATAP_MUKA"], { error: "Pilih jenis kelas." }),
  name: z.string().trim().min(3, { error: "Nama paket minimal 3 huruf." }).max(80),
  durationMonths: z.enum(["1", "3", "6", "12"], { error: "Pilih durasi 1, 3, 6, atau 12 bulan." }).transform(Number),
  priceRupiah: rupiahField,
  promoPriceRupiah: rupiahField,
  promoUntil: optionalDate,
}).superRefine((v, ctx) => {
  if (v.promoPriceRupiah != null && !v.promoUntil)
    ctx.addIssue({ code: "custom", path: ["promoUntil"], message: "Isi tanggal akhir harga promo." });
});

export async function createPackage(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireRole("ADMIN");
  const parsed = PackageSchema.safeParse({
    programId: formData.get("programId"),
    name: formData.get("name"),
    durationMonths: formData.get("durationMonths"),
    deliveryMode: formData.get("deliveryMode"),
    priceRupiah: formData.get("priceRupiah") ?? "",
    promoPriceRupiah: formData.get("promoPriceRupiah") ?? "",
    promoUntil: formData.get("promoUntil") || undefined,
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const intensive = formData.get("intensive") === "on";
  const program = await db.program.findUnique({ where: { id: parsed.data.programId } });
  if (!program) return { message: "Program tidak ditemukan." };
  const dup = await db.package.findFirst({ where: { programId: program.id, name: parsed.data.name } });
  if (dup) return { errors: { name: ["Nama paket ini sudah ada di program ini."] } };
  const { promoPriceRupiah, promoUntil, ...pkgData } = parsed.data;
  await db.package.create({
    data: {
      ...pkgData,
      intensive,
      promoPriceRupiah,
      promoUntil: promoPriceRupiah != null ? promoUntil : null,
      promoLabel: promoPriceRupiah != null ? "Harga promo" : null,
    },
  });
  await logActivity(actor, "paket.buat", `Menambah paket ${parsed.data.name} di program ${program.name}`);
  refresh(program.slug);
  return { ok: true, message: "Paket ditambahkan." };
}

export async function togglePackage(formData: FormData): Promise<void> {
  const actor = await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  const pkg = await db.package.findUnique({ where: { id }, include: { program: true } });
  if (!pkg) return;
  await db.package.update({ where: { id }, data: { active: !pkg.active } });
  await logActivity(actor, "paket.status", `${pkg.active ? "Menutup" : "Membuka"} paket ${pkg.name} (${pkg.program.name})`);
  refresh(pkg.program.slug);
}

// ---------- Kelas ----------

const ClassSchema = z
  .object({
    programId: z.string().min(1),
    name: z.string().trim().min(3, { error: "Nama kelas minimal 3 huruf." }).max(80),
    mode: z.enum(["ANGKATAN", "MANDIRI"]),
    startDate: optionalDate,
    capacity: z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (v === "") return null;
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 500) {
          ctx.addIssue({ code: "custom", message: "Kapasitas 1–500." });
          return z.NEVER;
        }
        return n;
      }),
    defaultSlots: z.literal("on").optional(),
  })
  .superRefine((v, ctx) => {
    if (v.mode === "ANGKATAN" && !v.startDate)
      ctx.addIssue({ code: "custom", path: ["startDate"], message: "Kelas angkatan wajib punya tanggal mulai." });
  });

export async function createClassGroup(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireRole("ADMIN");
  const parsed = ClassSchema.safeParse({
    programId: formData.get("programId"),
    name: formData.get("name"),
    mode: formData.get("mode"),
    startDate: formData.get("startDate") || undefined,
    capacity: formData.get("capacity") ?? "",
    defaultSlots: formData.get("defaultSlots") ?? undefined,
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { defaultSlots, ...data } = parsed.data;
  const program = await db.program.findUnique({ where: { id: data.programId } });
  if (!program) return { message: "Program tidak ditemukan." };
  const dup = await db.classGroup.findFirst({ where: { programId: program.id, name: data.name } });
  if (dup) return { errors: { name: ["Nama kelas ini sudah ada di program ini."] } };
  await db.classGroup.create({
    data: {
      ...data,
      startDate: data.mode === "ANGKATAN" ? data.startDate : null,
      slots: defaultSlots ? { create: DEFAULT_WEEKLY_SLOTS.map((s) => ({ ...s, level: null })) } : undefined,
    },
  });
  await logActivity(actor, "kelas.buat", `Menambah kelas ${data.name} di program ${program.name}`);
  refresh(program.slug);
  return { ok: true, message: "Kelas ditambahkan." };
}

export async function updateClassStart(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireRole("ADMIN");
  const parsed = z
    .object({ classGroupId: z.string().min(1), startDate: dateOnly })
    .safeParse({ classGroupId: formData.get("classGroupId"), startDate: formData.get("startDate") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const cls = await db.classGroup.findUnique({ where: { id: parsed.data.classGroupId }, include: { program: true } });
  if (!cls || cls.mode !== "ANGKATAN") return { message: "Hanya kelas angkatan yang punya tanggal mulai kelas." };
  await db.classGroup.update({ where: { id: cls.id }, data: { startDate: parsed.data.startDate } });
  await syncClassEnrollments(cls.id);
  await logActivity(actor, "kelas.mulai", `Mengubah tanggal mulai kelas ${cls.name} (${cls.program.name})`);
  refresh(cls.program.slug, cls.id);
  return { ok: true, message: "Tanggal mulai diubah. Jadwal semua siswa di kelas ini ikut bergeser." };
}

const SlotSchema = z
  .object({
    classGroupId: z.string().min(1),
    weekdays: z.array(z.enum(["1", "2", "3", "4", "5", "6", "7"])).min(1, { error: "Pilih minimal satu hari." }),
    startTime: time,
    endTime: time,
    subject: z.enum(SUBJECTS),
    level: z.enum(["", "C", "A", "B"]).transform((v) => (v === "" ? null : v)),
    room: z
      .string()
      .trim()
      .max(40)
      .transform((v) => v || null),
  })
  .refine((v) => v.endTime > v.startTime, { path: ["endTime"], message: "Jam selesai harus setelah jam mulai." });

export async function addClassSlots(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireRole("ADMIN");
  const parsed = SlotSchema.safeParse({
    classGroupId: formData.get("classGroupId"),
    weekdays: formData.getAll("weekdays"),
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
    subject: formData.get("subject"),
    level: formData.get("level") ?? "",
    room: formData.get("room") ?? "",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { classGroupId, weekdays, ...slot } = parsed.data;
  const cls = await db.classGroup.findUnique({ where: { id: classGroupId }, include: { program: true } });
  if (!cls) return { message: "Kelas tidak ditemukan." };
  await db.classSlot.createMany({ data: weekdays.map((w) => ({ ...slot, classGroupId, weekday: Number(w) })) });
  await logActivity(actor, "kelas.slot", `Menambah ${weekdays.length} jadwal mingguan di kelas ${cls.name}`);
  refresh(cls.program.slug, cls.id);
  return { ok: true, message: `${weekdays.length} slot ditambahkan.` };
}

export async function deleteClassSlot(formData: FormData): Promise<void> {
  const actor = await requireRole("ADMIN");
  const id = String(formData.get("id") ?? "");
  const slot = await db.classSlot.findUnique({ where: { id }, include: { classGroup: { include: { program: true } } } });
  if (!slot) return;
  await db.classSlot.delete({ where: { id } });
  await logActivity(actor, "kelas.slot-hapus", `Menghapus satu jadwal mingguan di kelas ${slot.classGroup.name}`);
  refresh(slot.classGroup.program.slug, slot.classGroupId);
}

// ---------- Silabus ----------

/** Ganti seluruh silabus sebuah program dengan isi file CSV. */
export async function importSyllabus(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireRole("ADMIN");
  const programId = String(formData.get("programId") ?? "");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { errors: { file: ["Pilih file CSV silabus."] } };
  if (file.size > MAX_CSV_BYTES) return { errors: { file: ["File terlalu besar (maks. 500 KB)."] } };
  if (formData.get("confirm") !== "on")
    return { errors: { confirm: ["Centang konfirmasi: silabus lama akan diganti."] } };
  const program = await db.program.findUnique({ where: { id: programId } });
  if (!program) return { message: "Program tidak ditemukan." };

  const result = parseSyllabusCsv(await file.text());
  if (!result.ok) return { message: `File tidak bisa dibaca:\n${result.errors.join("\n")}` };

  await db.$transaction([
    db.syllabusItem.deleteMany({ where: { programId } }),
    db.syllabusItem.createMany({
      data: result.rows.map((r) => ({ ...r, programId, source: file.name.slice(0, 120) })),
    }),
  ]);
  refresh(program.slug);
  const total = result.rows.reduce((n, r) => n + r.sessions, 0);
  await logActivity(actor, "silabus.impor", `Mengganti silabus ${program.name} dari file ${file.name.slice(0, 80)}`);
  return { ok: true, message: `Silabus diganti: ${result.rows.length} materi, ${total} pertemuan.` };
}

// ---------- Penempatan siswa ----------

const EnrollmentSchema = z.object({
  enrollmentId: z.string().min(1),
  packageId: z.string().transform((v) => v || null),
  classGroupId: z.string().transform((v) => v || null),
  level: z.enum(["C", "A", "B"]),
  startDate: optionalDate,
});

export async function updateEnrollment(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireRole("ADMIN");
  const parsed = EnrollmentSchema.safeParse({
    enrollmentId: formData.get("enrollmentId"),
    packageId: formData.get("packageId") ?? "",
    classGroupId: formData.get("classGroupId") ?? "",
    level: formData.get("level"),
    startDate: formData.get("startDate") || undefined,
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { enrollmentId, packageId, classGroupId, level, startDate } = parsed.data;

  const e = await db.enrollment.findUnique({
    where: { id: enrollmentId },
    include: { program: true, student: { select: { name: true } } },
  });
  if (!e) return { message: "Data pendaftaran tidak ditemukan." };
  // Paket dan kelas harus milik program yang sama dengan pendaftaran siswa.
  const pkg = packageId ? await db.package.findFirst({ where: { id: packageId, programId: e.programId } }) : null;
  if (packageId && !pkg) return { errors: { packageId: ["Paket tidak sesuai program."] } };
  const cls = classGroupId
    ? await db.classGroup.findFirst({ where: { id: classGroupId, programId: e.programId } })
    : null;
  if (classGroupId && !cls) return { errors: { classGroupId: ["Kelas tidak sesuai program."] } };
  if (cls?.mode === "MANDIRI" && !startDate)
    return { errors: { startDate: ["Kelas mandiri: isi tanggal mulai siswa."] } };

  // Matrikulasi (sementara): masuk kelas angkatan yang sudah berjalan = kejar materi yang terlewat.
  let joinedAt: Date | null = null;
  if (cls?.mode === "ANGKATAN" && cls.startDate) {
    if (e.classGroupId === cls.id) joinedAt = e.joinedAt;
    else {
      const today = todayDate();
      if (today > cls.startDate) {
        if (today.getTime() - cls.startDate.getTime() > MAX_LATE_DAYS * 86_400_000)
          return {
            errors: {
              classGroupId: [
                "Kelas ini sudah berjalan lebih dari 3 bulan belajar. Pilih angkatan berikutnya atau kelas mandiri.",
              ],
            },
          };
        joinedAt = today;
      }
    }
  }

  const start = effectiveStart({ startDate, classGroup: cls });
  await db.enrollment.update({
    where: { id: e.id },
    data: {
      packageId,
      classGroupId,
      level,
      // Tingkat A/B yang dipilih admin dianggap sudah ditetapkan; kembali ke C = belum ditempatkan.
      placedAt: level === "C" ? null : level === e.level ? e.placedAt ?? new Date() : new Date(),
      startDate: start,
      accessUntil: computeAccessUntil(start, pkg?.durationMonths),
      joinedAt,
    },
  });
  await logActivity(
    actor,
    "siswa.penempatan",
    `Mengatur paket/kelas ${e.student.name}: ${pkg?.name ?? "tanpa paket"}, ${cls?.name ?? "tanpa kelas"}, tingkat ${level}${joinedAt ? " (matrikulasi)" : ""}`,
  );
  refresh(e.program.slug);
  return {
    ok: true,
    message: joinedAt
      ? "Tersimpan. Kelas sudah berjalan: siswa ikut matrikulasi (materi yang terlewat dibuka bertahap, 2 minggu per bulan tertinggal)."
      : "Tersimpan. Jadwal siswa dihitung otomatis.",
  };
}

// ---------- Program ----------

const ProgramSchema = z.object({
  name: z.string().trim().min(3, { error: "Nama program minimal 3 huruf." }).max(60, { error: "Nama terlalu panjang." }),
  description: z
    .string()
    .trim()
    .max(200, { error: "Keterangan maksimal 200 huruf." })
    .transform((v) => v || null),
});

/**
 * Admin menambah program baru (mis. "Kelas Dinas Pendidikan 2027").
 * Program baru dibuat TERTUTUP: belum muncul di halaman daftar sampai admin membukanya
 * (setelah paket dan kelas diatur). Admin tetap bisa menambah siswa ke program tertutup.
 */
export async function createProgram(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireRole("ADMIN");
  const parsed = ProgramSchema.safeParse({ name: formData.get("name"), description: formData.get("description") ?? "" });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { name, description } = parsed.data;
  if (await db.program.findFirst({ where: { name: { equals: name, mode: "insensitive" } } }))
    return { errors: { name: ["Program dengan nama ini sudah ada."] } };

  const base = slugify(name);
  let slug = base;
  for (let n = 2; await db.program.findUnique({ where: { slug } }); n++) slug = `${base}-${n}`;
  const last = await db.program.aggregate({ _max: { sortOrder: true } });
  await db.program.create({
    data: { name, description, slug, active: false, sortOrder: (last._max.sortOrder ?? 0) + 1 },
  });
  await logActivity(actor, "program.buat", `Menambah program ${name}`);
  revalidatePath("/admin");
  redirect(`/admin/program/${slug}?baru=1`);
}

/** Buka/tutup program di halaman pendaftaran siswa. */
export async function toggleProgram(formData: FormData): Promise<void> {
  const actor = await requireRole("ADMIN");
  const program = await db.program.findUnique({ where: { id: String(formData.get("id") ?? "") } });
  if (!program) return;
  await db.program.update({ where: { id: program.id }, data: { active: !program.active } });
  await logActivity(actor, "program.status", `${program.active ? "Menutup" : "Membuka"} pendaftaran program ${program.name}`);
  revalidatePath("/");
  revalidatePath("/daftar");
  refresh(program.slug);
}
