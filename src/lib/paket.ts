// Label dan harga paket. Harga Polri dikunci pemilik 6 Des 2026
// (rujukan: aturan-bisnis/harga-paket-polri.md di berkas proyek).

export type DeliveryMode = "ONLINE" | "HYBRID" | "TATAP_MUKA";

export const DELIVERY_LABEL: Record<DeliveryMode, string> = {
  ONLINE: "Online",
  HYBRID: "Hybrid",
  TATAP_MUKA: "Tatap muka",
};

export const DELIVERY_HINT: Record<DeliveryMode, string> = {
  ONLINE: "Semua daerah · kelas Zoom + LMS",
  HYBRID: "Manado · sebagian tatap muka + LMS",
  TATAP_MUKA: "Tatap muka penuh + LMS",
};

export function formatRupiah(n: number): string {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
}

/** Harga yang berlaku pada tanggal `today` (WITA): harga promo bila masih berlaku, selain itu harga normal. */
export function currentPrice(
  pkg: { priceRupiah: number | null; promoPriceRupiah: number | null; promoUntil: Date | null },
  today: Date,
): { price: number | null; promo: boolean } {
  if (pkg.promoPriceRupiah != null && pkg.promoUntil && today <= pkg.promoUntil)
    return { price: pkg.promoPriceRupiah, promo: true };
  return { price: pkg.priceRupiah, promo: false };
}

/** Daftar harga Program Polri (DIKUNCI 6 Des 2026). Dipakai oleh seed. */
export const POLRI_PRICES: { mode: DeliveryMode; months: 1 | 3 | 6 | 12; price: number; perintis?: number }[] = [
  { mode: "ONLINE", months: 1, price: 499_000 },
  { mode: "ONLINE", months: 3, price: 1_299_000 },
  { mode: "ONLINE", months: 6, price: 2_199_000, perintis: 999_000 },
  { mode: "ONLINE", months: 12, price: 3_599_000, perintis: 1_999_000 },
  { mode: "HYBRID", months: 1, price: 1_500_000 },
  { mode: "HYBRID", months: 3, price: 3_900_000 },
  { mode: "HYBRID", months: 6, price: 7_200_000, perintis: 6_000_000 },
  { mode: "HYBRID", months: 12, price: 12_900_000 },
  { mode: "TATAP_MUKA", months: 1, price: 3_900_000 },
  { mode: "TATAP_MUKA", months: 3, price: 10_500_000 },
  { mode: "TATAP_MUKA", months: 6, price: 20_000_000 },
  { mode: "TATAP_MUKA", months: 12, price: 27_000_000 },
];

/**
 * Paket padat Polri (SEMENTARA, keputusan pemilik 11 Des 2026): materi 6 bulan dalam 3 bulan.
 * Baru versi tatap muka; harga online/hybrid belum ditentukan.
 */
export const POLRI_PADAT = { mode: "TATAP_MUKA" as DeliveryMode, months: 3, price: 3_000_000 };

/** Harga perintis: 100 pendaftar pertama atau sampai 31 Jan 2027. Batas 100 orang dicek saat pembayaran (Versi 2). */
export const PERINTIS = { label: "Harga perintis (100 pendaftar pertama)", until: new Date(Date.UTC(2027, 0, 31)) };

/**
 * Sisa kursi harga perintis yang tampil di landing page (angka pemasaran dari pemilik, 15 Des 2026).
 * SEMENTARA ditulis di sini; nanti diatur admin dan berkurang otomatis setiap ada pendaftar yang membayar.
 */
export const PERINTIS_SISA_KURSI = 27;
