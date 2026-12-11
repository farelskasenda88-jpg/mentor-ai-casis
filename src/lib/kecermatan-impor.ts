// Membaca soal kecermatan dari teks lembar latihan (hasil `pdftotext -layout` file PDF di Drive Rumah Binlat).
//
// Bentuk lembar yang dikenali:
//   Kolom 1   Kolom 2 …            <- judul blok (nomor kolom)
//   A  6      A  3 …               <- kunci A–E per kolom (1 karakter = "hilang", 5 karakter = "kelompok")
//   1  7126   1  3510 …            <- soal bernomor per kolom (boleh berlanjut di halaman berikutnya)
//
// Jawaban dihitung sendiri dari kunci, jadi file kunci jawaban tidak diperlukan:
//  - hilang  : soal berisi 4 dari 5 karakter kunci; jawaban = huruf dari karakter yang tidak ada.
//  - kelompok: kunci tiap huruf berisi 5 karakter; soal = 5 karakter yang sama dengan urutan diacak;
//              jawaban = huruf kelompok yang hurufnya sama.
// Soal yang tidak cocok dengan aturan (salah ketik di lembar asli) dilewati dan dilaporkan.

import { LABELS, type KcColumn, type KcItem } from "./kecermatan";

export type ImportResult = { columns: KcColumn[]; skipped: string[] };

const sorted = (s: string) => [...s].sort().join("");

function answerOf(key: string[], item: string): string | null {
  if (key.every((k) => k.length === 1)) {
    if (item.length !== 4 || new Set(item).size !== 4) return null;
    if (![...item].every((ch) => key.includes(ch))) return null;
    const miss = key.findIndex((k) => !item.includes(k));
    return miss >= 0 ? LABELS[miss] : null;
  }
  const s = sorted(item);
  const hits = key.map((k, i) => (sorted(k) === s ? i : -1)).filter((i) => i >= 0);
  return hits.length === 1 ? LABELS[hits[0]] : null;
}

export function parseKecermatanSheet(text: string): ImportResult {
  const cols = new Map<number, { key: string[]; raw: [number, string][] }>();
  let block: number[] = [];
  for (const line of text.split(/\r?\n/)) {
    const heads = [...line.matchAll(/Kolom\s+(\d+)/gi)].map((m) => Number(m[1]));
    if (heads.length > 1 || (heads.length === 1 && /^\s*Kolom\s+\d+\s*$/i.test(line))) {
      block = heads;
      for (const k of block) if (!cols.has(k)) cols.set(k, { key: [], raw: [] });
      continue;
    }
    if (!block.length) continue;
    const keys = [...line.matchAll(/(?:^|\s)([A-E])\s+([0-9A-Z]{1,5})(?=\s|$)/g)];
    if (keys.length === block.length && keys.every((m, i) => i === 0 || m[1] === keys[0][1])) {
      keys.forEach((m, i) => cols.get(block[i])!.key.push(m[2]));
      continue;
    }
    const items = [...line.matchAll(/(?:^|\s)(\d{1,3})\s+([0-9A-Z]{3,6})(?=\s|$)/g)];
    if (items.length === block.length) items.forEach((m, i) => cols.get(block[i])!.raw.push([Number(m[1]), m[2]]));
  }
  const columns: KcColumn[] = [];
  const skipped: string[] = [];
  for (const [no, c] of [...cols.entries()].sort((a, b) => a[0] - b[0])) {
    if (c.key.length !== 5) {
      skipped.push(`Kolom ${no}: kunci tidak lengkap`);
      continue;
    }
    const items: KcItem[] = [];
    for (const [n, s] of c.raw.sort((a, b) => a[0] - b[0])) {
      const answer = answerOf(c.key, s);
      if (answer) items.push({ shown: [...s], answer });
      else skipped.push(`Kolom ${no} soal ${n} (${s})`);
    }
    const single = c.key.every((k) => k.length === 1);
    columns.push({
      kind: single ? (/^\d$/.test(c.key[0]) ? "ANGKA" : "HURUF") : "KELOMPOK",
      key: c.key,
      items,
    });
  }
  return { columns, skipped };
}
