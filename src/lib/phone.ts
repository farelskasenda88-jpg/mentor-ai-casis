/**
 * Menyeragamkan nomor HP Indonesia ke format 62xxxxxxxxxx.
 * Menerima "0812-3456-789", "+62 812 3456 789", "62812...", "812...".
 * Mengembalikan null bila bukan nomor HP Indonesia yang wajar.
 */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[^0-9+]/g, "").replace(/^\+/, "");
  if (!/^[0-9]+$/.test(digits)) return null;
  let local: string;
  if (digits.startsWith("62")) local = digits.slice(2);
  else if (digits.startsWith("0")) local = digits.slice(1);
  else local = digits;
  // Nomor seluler Indonesia: diawali 8, total 9–13 digit setelah kode negara.
  if (!/^8[0-9]{8,12}$/.test(local)) return null;
  return `62${local}`;
}

/** Tampilan ramah: 6281234567890 -> 0812-3456-7890 */
export function formatPhone(normalized: string): string {
  const local = "0" + normalized.replace(/^62/, "");
  return local.replace(/^(\d{4})(\d{4})(\d+)$/, "$1-$2-$3");
}

/** Menyamarkan nomor untuk ditampilkan ke pihak lain: 0812-****-7890 */
export function maskPhone(normalized: string): string {
  const f = formatPhone(normalized);
  return f.replace(/^(\d{4})-(\d{4})-/, "$1-****-");
}
