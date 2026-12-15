// Data paket untuk landing page (halaman depan sebelum login).
// Angka harga SELALU dari database paket (diatur admin); di sini hanya disusun untuk ditampilkan.
import { currentPrice, type DeliveryMode } from "./paket";

export const LANDING_MODES: DeliveryMode[] = ["ONLINE", "HYBRID", "TATAP_MUKA"];

/** Penjelasan singkat tiap jenis kelas (rujukan: aturan-bisnis/harga-paket-polri.md). */
export const MODE_INFO: Record<DeliveryMode, { tab: string; note: string; meeting: (months: number) => string }> = {
  ONLINE: {
    tab: "Online",
    note: "8 kelas Zoom per bulan + Mentor AI. Harga sama untuk semua daerah.",
    meeting: (m) => `${8 * m} kelas Zoom`,
  },
  HYBRID: {
    tab: "Hybrid (Manado)",
    note: "±12 tatap muka per bulan di Manado + tryout & PKJ bulanan + Mentor AI.",
    meeting: () => "±12 tatap muka per bulan",
  },
  TATAP_MUKA: {
    tab: "Tatap muka",
    note: "±48 tatap muka per bulan (akademik, psikotes, jasmani) + tryout & PKJ + Mentor AI sebagai bonus.",
    meeting: () => "±48 tatap muka per bulan",
  },
};

export type LandingPkgInput = {
  id: string;
  durationMonths: number;
  deliveryMode: DeliveryMode;
  priceRupiah: number | null;
  promoPriceRupiah: number | null;
  promoLabel: string | null;
  promoUntil: Date | null;
  intensive: boolean;
};

export type LandingCard = {
  id: string;
  months: number;
  price: number | null;
  /** Harga normal yang dicoret bila harga promo berlaku. */
  oldPrice: number | null;
  promoLabel: string | null;
  /** Kira-kira per bulan, dibulatkan ke ribuan; hanya untuk paket lebih dari 1 bulan. */
  perMonth: number | null;
  /** Kartu yang disorot "Paling diminati" (paket 6 bulan). */
  best: boolean;
};

export type LandingGroup = { mode: DeliveryMode; cards: LandingCard[] };

/** Susun paket aktif (bukan paket padat) per jenis kelas, urut durasi. */
export function buildLandingGroups(pkgs: LandingPkgInput[], today: Date): LandingGroup[] {
  return LANDING_MODES.map((mode) => ({
    mode,
    cards: pkgs
      .filter((p) => p.deliveryMode === mode && !p.intensive)
      .sort((a, b) => a.durationMonths - b.durationMonths)
      .map((p) => {
        const { price, promo } = currentPrice(p, today);
        return {
          id: p.id,
          months: p.durationMonths,
          price,
          oldPrice: promo ? p.priceRupiah : null,
          promoLabel: promo ? (p.promoLabel ?? "Harga promo") : null,
          perMonth: price != null && p.durationMonths > 1 ? Math.round(price / p.durationMonths / 1000) * 1000 : null,
          best: p.durationMonths === 6,
        };
      }),
  })).filter((g) => g.cards.length > 0);
}

/** "Rp999rb" / "Rp1.299rb" / "Rp1,5jt" / "Rp20jt": versi pendek untuk angka besar di kartu paket. */
export function shortRupiah(n: number): string {
  if (n >= 1_000_000 && n % 100_000 === 0) return `Rp${(n / 1_000_000).toLocaleString("id-ID")}jt`;
  return `Rp${Math.round(n / 1000).toLocaleString("id-ID")}rb`;
}
