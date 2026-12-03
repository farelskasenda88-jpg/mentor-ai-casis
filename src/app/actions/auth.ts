"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, deleteSession } from "@/lib/session";
import { getCurrentUser, homePathFor } from "@/lib/auth";
import { normalizePhone } from "@/lib/phone";
import { isMinor } from "@/lib/date";
import { issueGuardianInvite, POLICY_VERSION } from "@/lib/consent";
import { BCRYPT_COST } from "@/lib/password";
import {
  fieldErrors,
  GuardianSchema,
  LoginSchema,
  RegisterSchema,
  type FormState,
} from "@/lib/validation";

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
// Hash pembanding agar waktu respons sama, baik akun ada maupun tidak.
let dummyHash: string | undefined;
function getDummyHash() {
  dummyHash ??= bcrypt.hashSync("akun-tidak-ada", BCRYPT_COST);
  return dummyHash;
}

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = LoginSchema.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const { identifier, password } = parsed.data;
  const phone = normalizePhone(identifier);
  const user = await db.user.findFirst({
    where: phone ? { phone } : { email: identifier.toLowerCase() },
  });

  const generic = { message: "Nomor HP/email atau kata sandi salah." };

  if (!user) {
    await bcrypt.compare(password, getDummyHash());
    return generic;
  }
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    return {
      message: `Terlalu banyak percobaan gagal. Coba lagi setelah ${LOCK_MINUTES} menit, atau hubungi admin.`,
    };
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const failed = user.failedLogins + 1;
    await db.user.update({
      where: { id: user.id },
      data:
        failed >= MAX_FAILED_LOGINS
          ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) }
          : { failedLogins: failed },
    });
    return generic;
  }
  if (user.status === "NONAKTIF") {
    return { message: "Akun ini sedang dinonaktifkan. Hubungi admin Rumah Binlat." };
  }

  await db.user.update({
    where: { id: user.id },
    data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  await createSession(user.id);
  redirect(homePathFor(user));
}

export async function logout() {
  await deleteSession();
  redirect("/masuk");
}

export async function register(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = Object.fromEntries(
    [
      "name",
      "phone",
      "email",
      "birthDate",
      "programId",
      "password",
      "guardianName",
      "guardianPhone",
      "guardianRelationship",
      "agree",
    ].map((k) => [k, formData.get(k) ?? undefined]),
  );
  const parsed = RegisterSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const data = parsed.data;

  const minor = isMinor(data.birthDate);
  let guardian: { guardianName: string; guardianPhone: string; guardianRelationship: string } | null =
    null;
  if (minor) {
    const g = GuardianSchema.safeParse({
      guardianName: data.guardianName,
      guardianPhone: data.guardianPhone,
      guardianRelationship: data.guardianRelationship,
    });
    if (!g.success) {
      return {
        errors: fieldErrors(g.error),
        message: "Karena usia di bawah 18 tahun, data orang tua/wali wajib diisi.",
      };
    }
    if (g.data.guardianPhone === data.phone) {
      return { errors: { guardianPhone: ["Nomor HP wali harus berbeda dari nomor siswa."] } };
    }
    guardian = g.data;
  }

  const program = await db.program.findFirst({ where: { id: data.programId, active: true } });
  if (!program) return { errors: { programId: ["Program tidak ditemukan."] } };

  const existing = await db.user.findFirst({
    where: { OR: [{ phone: data.phone }, ...(data.email ? [{ email: data.email }] : [])] },
    select: { phone: true },
  });
  if (existing) {
    return {
      message:
        existing.phone === data.phone
          ? "Nomor HP ini sudah terdaftar. Silakan masuk atau gunakan Lupa kata sandi."
          : "Email ini sudah terdaftar.",
    };
  }

  const passwordHash = await bcrypt.hash(data.password, BCRYPT_COST);
  const student = await db.user.create({
    data: {
      name: data.name,
      phone: data.phone,
      email: data.email,
      passwordHash,
      role: "SISWA",
      birthDate: data.birthDate,
      status: minor ? "MENUNGGU_PERSETUJUAN_WALI" : "AKTIF",
      enrollments: { create: { programId: program.id } },
      ...(guardian
        ? {
            guardians: {
              create: {
                guardianName: guardian.guardianName,
                guardianPhone: guardian.guardianPhone,
                relationship: guardian.guardianRelationship || null,
                policyVersion: POLICY_VERSION,
              },
            },
          }
        : {}),
    },
  });

  await createSession(student.id);
  redirect(homePathFor(student));
}

/** Siswa yang menunggu persetujuan dapat membuat tautan baru (tautan lama otomatis tidak berlaku). */
export async function renewGuardianInvite(): Promise<{ url?: string; message?: string }> {
  const user = await getCurrentUser();
  if (!user || user.role !== "SISWA" || user.status !== "MENUNGGU_PERSETUJUAN_WALI") {
    return { message: "Tidak diizinkan." };
  }
  const link = await db.guardianLink.findFirst({
    where: { studentId: user.id, status: "MENUNGGU" },
    orderBy: { createdAt: "desc" },
  });
  if (!link) return { message: "Data wali tidak ditemukan. Hubungi admin." };
  const url = await issueGuardianInvite(link.id);
  return { url };
}
