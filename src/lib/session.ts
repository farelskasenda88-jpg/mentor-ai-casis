import "server-only";
import { cookies, headers } from "next/headers";
import { db } from "./db";
import { hashToken, newToken } from "./tokens";

const COOKIE_NAME = "mentorai_sesi";
const SESSION_DAYS = 30;
// Perpanjang sesi otomatis bila sisa umurnya kurang dari ini.
const REFRESH_WHEN_LESS_THAN_DAYS = 15;
const DAY_MS = 24 * 60 * 60 * 1000;
// "Terakhir aktif" dicatat paling sering tiap 2 menit agar database tidak sibuk.
const SEEN_THROTTLE_MS = 2 * 60 * 1000;

function cookieOptions(expires: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

/** Membuat sesi baru (dipanggil dari Server Action setelah login berhasil). */
export async function createSession(userId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY_MS);
  const userAgent = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  await db.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt, userAgent },
  });
  (await cookies()).set(COOKIE_NAME, token, cookieOptions(expiresAt));
}

/** Membaca sesi yang masih berlaku beserta penggunanya. Null bila tidak login. */
export async function readSession() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        select: { id: true, name: true, role: true, status: true, phone: true, mustChangePassword: true },
      },
    },
  });
  if (!session || session.expiresAt.getTime() < Date.now()) return null;

  // Sesi digeser maju di database; cookie mengikuti saat Server Action berikutnya.
  const extend = session.expiresAt.getTime() - Date.now() < REFRESH_WHEN_LESS_THAN_DAYS * DAY_MS;
  const seen = Date.now() - session.lastSeenAt.getTime() > SEEN_THROTTLE_MS;
  if (extend || seen) {
    await db.session.update({
      where: { id: session.id },
      data: {
        lastSeenAt: new Date(),
        ...(extend ? { expiresAt: new Date(Date.now() + SESSION_DAYS * DAY_MS) } : {}),
      },
    });
  }
  return session;
}

/** Menghapus sesi saat ini (logout). Hanya bisa dari Server Action. */
export async function deleteSession() {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  store.delete(COOKIE_NAME);
}

/** Mengeluarkan pengguna dari semua perangkat (mis. setelah ganti kata sandi atau akun dinonaktifkan). */
export async function deleteAllSessionsFor(userId: string) {
  await db.session.deleteMany({ where: { userId } });
}
