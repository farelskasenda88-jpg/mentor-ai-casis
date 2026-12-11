// Sekali pakai saat pindah dari Vercel ke VPS:
// menyalin semua file unggahan (PDF materi, gambar soal) dari Vercel Blob privat ke folder UPLOAD_DIR.
// Hanya berjalan bila BLOB_READ_WRITE_TOKEN diisi. File yang sudah ada di VPS dilewati.
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";

const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!token) {
  console.log("Impor Blob dilewati: BLOB_READ_WRITE_TOKEN kosong.");
  process.exit(0);
}
const dir = path.resolve(process.env.UPLOAD_DIR || "uploads");
const { list, get } = await import("@vercel/blob");
const KEY = /^(materi|soal)\/[a-z0-9]+\/[a-f0-9]{32}\.[a-z]+$/;

let cursor;
let copied = 0;
let skipped = 0;
do {
  const page = await list({ token, cursor, limit: 1000 });
  for (const b of page.blobs) {
    if (!KEY.test(b.pathname)) continue;
    const full = path.join(dir, b.pathname);
    try {
      await access(full);
      skipped++;
      continue;
    } catch {}
    const r = await get(b.pathname, { access: "private", token });
    if (!r || r.statusCode !== 200) {
      console.log(`Gagal mengambil ${b.pathname}`);
      continue;
    }
    const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, buf);
    copied++;
  }
  cursor = page.hasMore ? page.cursor : undefined;
} while (cursor);
console.log(`Impor Blob selesai: ${copied} file disalin, ${skipped} sudah ada.`);
