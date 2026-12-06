import * as z from "zod";
import { normalizePhone } from "./phone";
import { parseDateOnly } from "./date";

const phone = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normalizePhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "Nomor HP tidak valid. Contoh: 0812 3456 7890" });
      return z.NEVER;
    }
    return n;
  });

const password = z
  .string()
  .min(8, { error: "Kata sandi minimal 8 karakter." })
  .max(72, { error: "Kata sandi terlalu panjang." })
  .regex(/[A-Za-z]/, { error: "Kata sandi harus mengandung huruf." })
  .regex(/[0-9]/, { error: "Kata sandi harus mengandung angka." });

const name = z
  .string()
  .trim()
  .min(3, { error: "Nama minimal 3 huruf." })
  .max(100, { error: "Nama terlalu panjang." });

export const LoginSchema = z.object({
  identifier: z.string().trim().min(1, { error: "Isi nomor HP atau email." }),
  password: z.string().min(1, { error: "Isi kata sandi." }),
});

export const RegisterSchema = z.object({
  name,
  phone,
  email: z
    .union([z.literal(""), z.email({ error: "Email tidak valid." })])
    .transform((v) => (v === "" ? null : v.toLowerCase())),
  birthDate: z.string().transform((v, ctx) => {
    const d = parseDateOnly(v);
    if (!d || d.getUTCFullYear() < 1950 || d.getTime() > Date.now()) {
      ctx.addIssue({ code: "custom", message: "Tanggal lahir tidak valid." });
      return z.NEVER;
    }
    return d;
  }),
  programId: z.string().min(1, { error: "Pilih program." }),
  password,
  // Diisi bila siswa di bawah 18 tahun (dicek di Server Action setelah usia diketahui).
  guardianName: z.string().trim().max(100).optional().default(""),
  guardianPhone: z.string().trim().optional().default(""),
  guardianRelationship: z.string().trim().max(30).optional().default(""),
  agree: z.literal("on", { error: "Anda perlu menyetujui kebijakan privasi." }),
});

export const GuardianSchema = z.object({
  guardianName: name,
  guardianPhone: phone,
  guardianRelationship: z.string().trim().max(30),
});

export const ConsentSchema = z.object({
  token: z.string().min(20),
  decision: z.enum(["setuju", "tolak"]),
  consentProgram: z.literal("on").optional(),
  consentData: z.literal("on").optional(),
  consentPhoto: z.literal("on").optional(),
  // Akun wali: dibuat baru atau login dengan akun wali yang sudah ada
  password: z.string().optional().default(""),
});

export const NewPasswordSchema = z.object({ password });

export const StaffSchema = z.object({
  name,
  phone,
  role: z.enum(["PELATIH", "ADMIN"], { error: "Pilih peran." }),
});

export type FieldErrors = Record<string, string[] | undefined>;
export type FormState = { errors?: FieldErrors; message?: string; ok?: boolean } | undefined;

export function fieldErrors(error: z.ZodError): FieldErrors {
  return z.flattenError(error).fieldErrors as FieldErrors;
}

export const StaffPhoneSchema = z.object({
  userId: z.string().min(1),
  phone,
});

export const StaffStatusSchema = z.object({
  userId: z.string().min(1),
  action: z.enum(["nonaktifkan", "aktifkan"]),
});
