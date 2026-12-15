import "server-only";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { BCRYPT_COST } from "./password";
import { POLICY_VERSION } from "./consent";
import { generateInitialPassword, type StudentDraft } from "./siswa-baru";

export type CreatedStudent = { name: string; phone: string; password: string; waiting: boolean };

export type ConsentByAdmin = { recordedById: string; note: string } | null;

/**
 * Membuat akun siswa dari daftar yang sudah dicek. Nomor HP/email yang sudah terdaftar dilewati (dilaporkan).
 * Sandi awal dibuat acak, hanya hash yang disimpan; teks sandinya dikembalikan SEKALI untuk ditampilkan ke admin.
 * Siswa < 18 th: data orang tua dicatat. Bila admin sudah memegang persetujuan orang tua (mis. lewat sekolah/dinas),
 * persetujuan dicatat atas nama admin (bukti UU PDP) dan akun langsung aktif; bila belum, akun menunggu persetujuan.
 */
export async function createStudents(
  drafts: StudentDraft[],
  programId: string,
  consent: ConsentByAdmin,
): Promise<{ created: CreatedStudent[]; skipped: string[] }> {
  const existing = await db.user.findMany({
    where: {
      OR: [
        { phone: { in: drafts.map((d) => d.phone) } },
        { email: { in: drafts.flatMap((d) => (d.email ? [d.email] : [])) } },
      ],
    },
    select: { phone: true, email: true },
  });
  const takenPhone = new Set(existing.map((e) => e.phone));
  const takenEmail = new Set(existing.flatMap((e) => (e.email ? [e.email] : [])));

  const skipped: string[] = [];
  const todo = drafts.filter((d) => {
    const where = d.row > 0 ? `Baris ${d.row} (${d.name})` : d.name;
    if (takenPhone.has(d.phone)) return (skipped.push(`${where}: nomor HP sudah terdaftar, dilewati.`), false);
    if (d.email && takenEmail.has(d.email)) return (skipped.push(`${where}: email sudah terdaftar, dilewati.`), false);
    return true;
  });

  // Hash sandi dulu (lambat, ±0,25 detik per siswa) di luar transaksi database.
  const prepared = await Promise.all(
    todo.map(async (d) => {
      const password = generateInitialPassword();
      return { d, password, hash: await bcrypt.hash(password, BCRYPT_COST) };
    }),
  );

  const now = new Date();
  await db.$transaction(
    prepared.map(({ d, hash }) => {
      const waiting = d.minor && !consent;
      return db.user.create({
        data: {
          name: d.name,
          phone: d.phone,
          email: d.email,
          passwordHash: hash,
          mustChangePassword: true,
          role: "SISWA",
          birthDate: d.birthDate,
          status: waiting ? "MENUNGGU_PERSETUJUAN_WALI" : "AKTIF",
          enrollments: { create: { programId } },
          ...(d.guardian
            ? {
                guardians: {
                  create: {
                    guardianName: d.guardian.name,
                    guardianPhone: d.guardian.phone,
                    relationship: d.guardian.relationship,
                    policyVersion: POLICY_VERSION,
                    ...(consent
                      ? {
                          status: "DISETUJUI" as const,
                          method: "MANUAL_ADMIN" as const,
                          consentProgram: true,
                          consentData: true,
                          decidedAt: now,
                          recordedById: consent.recordedById,
                          note: consent.note,
                        }
                      : {}),
                  },
                },
              }
            : {}),
        },
      });
    }),
  );

  return {
    created: prepared.map(({ d, password }) => ({ name: d.name, phone: d.phone, password, waiting: d.minor && !consent })),
    skipped,
  };
}
