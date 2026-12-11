import { formatDateId } from "@/lib/date";
import { DELIVERY_HINT, DELIVERY_LABEL, currentPrice, formatRupiah, type DeliveryMode } from "@/lib/paket";

type Pkg = {
  id: string;
  name: string;
  durationMonths: number;
  deliveryMode: DeliveryMode;
  priceRupiah: number | null;
  promoPriceRupiah: number | null;
  promoLabel: string | null;
  promoUntil: Date | null;
  intensive?: boolean;
};

const MODES: DeliveryMode[] = ["ONLINE", "HYBRID", "TATAP_MUKA"];

/**
 * Daftar harga paket. Angka harga SELALU dari database (diatur admin), tidak ditulis di kode,
 * supaya harga perintis bisa diubah kapan saja tanpa mengubah aplikasi.
 */
export function PriceList({ packages, today, currentId }: { packages: Pkg[]; today: Date; currentId?: string | null }) {
  const groups = MODES.map((m) => ({ mode: m, list: packages.filter((p) => p.deliveryMode === m) })).filter(
    (g) => g.list.length > 0,
  );
  if (groups.length === 0) return <p className="text-sm text-muted">Belum ada paket yang dibuka untuk program ini.</p>;

  return (
    <div className="flex flex-col gap-3">
      {groups.map((g) => (
        <section key={g.mode} className="rounded-2xl border border-line bg-white">
          <header className="border-b border-line px-4 py-3">
            <h3 className="text-sm font-extrabold">{DELIVERY_LABEL[g.mode]}</h3>
            <p className="text-xs text-muted">{DELIVERY_HINT[g.mode]}</p>
          </header>
          <ul className="divide-y divide-line">
            {g.list.map((p) => {
              const { price, promo } = currentPrice(p, today);
              return (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex grow flex-col">
                    <span className="text-sm font-bold">
                      {p.durationMonths} bulan{p.intensive ? ` · padat (materi ${p.durationMonths * 2} bulan)` : ""}
                      {p.id === currentId && (
                        <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] text-brand-600">
                          Paketmu
                        </span>
                      )}
                    </span>
                    {promo && (
                      <span className="text-[11px] font-semibold text-danger-600">
                        {p.promoLabel ?? "Harga promo"}
                        {p.promoUntil && ` · s.d. ${formatDateId(p.promoUntil)}`}
                      </span>
                    )}
                  </span>
                  <span className="flex flex-col items-end">
                    {promo && p.priceRupiah != null && (
                      <s className="text-xs text-muted">{formatRupiah(p.priceRupiah)}</s>
                    )}
                    <strong className="text-sm">{price != null ? formatRupiah(price) : "Hubungi admin"}</strong>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
