import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

// Penyimpanan file unggahan (PDF materi, gambar soal).
// Berkas ini tanpa "server-only" supaya bisa dipakai skrip seed (prisma/seed.ts);
// kode aplikasi mengimpornya lewat src/lib/storage.ts.
//
// - Di Vercel: Vercel Blob PRIVAT (gratis 1 GB di paket Hobby). Aktif bila BLOB_STORE_ID
//   (Blob store yang disambungkan ke proyek) atau BLOB_READ_WRITE_TOKEN tersedia.
// - Di VPS/komputer sendiri: folder UPLOAD_DIR (bawaan ./uploads), di luar folder publik.
// File TIDAK PERNAH dibuka langsung oleh browser; selalu lewat /berkas/[id] yang memeriksa hak akses.

export const MAX_FILE_BYTES = 4 * 1024 * 1024; // batas kiriman ke server Vercel ±4,5 MB
export const MAX_IMAGE_BYTES = 1024 * 1024;

export const ALLOWED_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** Cek isi file benar-benar sesuai jenisnya (bukan hanya nama/ekstensinya). */
export function sniffType(buf: Buffer): string | null {
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP")
    return "image/webp";
  if (buf.subarray(0, 4).toString("latin1") === "GIF8") return "image/gif";
  return null;
}

function blobEnabled(): boolean {
  return !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

function uploadDir(): string {
  // turbopackIgnore: folder unggahan ditentukan saat jalan, jangan ikut dibundel saat build.
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "uploads");
}

function diskPath(key: string): string {
  return path.join(/*turbopackIgnore: true*/ uploadDir(), key);
}

export function storageReady(): { ok: true } | { ok: false; reason: string } {
  if (blobEnabled()) return { ok: true };
  if (process.env.VERCEL)
    return {
      ok: false,
      reason:
        "Penyimpanan file belum disambungkan. Di Vercel: Storage → Create → Blob (akses Private), lalu sambungkan ke proyek mentor-ai-casis dan deploy ulang.",
    };
  return { ok: true };
}

/** Simpan file; mengembalikan kunci penyimpanan acak (nama asli tidak dipakai di jalur file). */
export async function putFile(scope: "materi" | "soal", programId: string, buf: Buffer, contentType: string) {
  const ext = ALLOWED_TYPES[contentType];
  if (!ext) throw new Error("Jenis file tidak diizinkan.");
  const key = `${scope}/${programId}/${randomBytes(16).toString("hex")}.${ext}`;
  if (blobEnabled()) {
    const { put } = await import("@vercel/blob");
    await put(key, buf, { access: "private", contentType, addRandomSuffix: false });
  } else {
    const full = diskPath(key);
    await mkdir(/*turbopackIgnore: true*/ path.dirname(full), { recursive: true });
    await writeFile(/*turbopackIgnore: true*/ full, buf);
  }
  return key;
}

/** Baca file sebagai aliran data (stream) untuk dikirim ke browser. */
export async function getFile(key: string): Promise<ReadableStream<Uint8Array> | Buffer | null> {
  if (!/^(materi|soal)\/[a-z0-9]+\/[a-f0-9]{32}\.[a-z]+$/.test(key)) return null;
  if (blobEnabled()) {
    const { get } = await import("@vercel/blob");
    const r = await get(key, { access: "private" });
    return r && r.statusCode === 200 ? r.stream : null;
  }
  try {
    return await readFile(/*turbopackIgnore: true*/ diskPath(key));
  } catch {
    return null;
  }
}

export async function deleteFile(key: string): Promise<void> {
  try {
    if (blobEnabled()) {
      const { del } = await import("@vercel/blob");
      await del(key);
    } else await unlink(/*turbopackIgnore: true*/ diskPath(key));
  } catch {
    // file sudah tidak ada: abaikan
  }
}
