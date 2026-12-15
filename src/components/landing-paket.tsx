"use client";

import Link from "next/link";
import { useState } from "react";
import { MODE_INFO, shortRupiah, type LandingGroup } from "@/lib/landing";
import { formatRupiah } from "@/lib/paket";

const DURATION_HINT: Record<number, string> = {
  1: "Coba dulu",
  3: "Persiapan singkat",
  6: "Persiapan ideal",
  12: "Dari nol sampai siap tes",
};

/** Kartu paket dengan tab Online / Hybrid / Tatap muka. Data harga sudah disiapkan server dari database. */
export function LandingPaket({
  groups,
  promoNote,
  seats,
}: {
  groups: LandingGroup[];
  promoNote: string | null;
  seats: number | null;
}) {
  const [active, setActive] = useState(groups[0]?.mode);
  const group = groups.find((g) => g.mode === active) ?? groups[0];
  if (!group) return <p className="text-center text-sm text-[#555]">Daftar paket segera diumumkan. Hubungi admin.</p>;
  const info = MODE_INFO[group.mode];

  return (
    <div>
      <div role="tablist" className="mx-auto mb-3 flex w-full max-w-md overflow-hidden rounded-xl border-2 border-rb-black sm:w-max">
        {groups.map((g) => (
          <button
            key={g.mode}
            role="tab"
            type="button"
            aria-selected={g.mode === group.mode}
            onClick={() => setActive(g.mode)}
            className={`flex-1 px-3 py-2.5 text-sm font-bold sm:whitespace-nowrap sm:px-6 ${
              g.mode === group.mode ? "bg-rb-black text-rb-yellow" : "bg-white text-rb-black hover:bg-[#f3f3f3]"
            }`}
          >
            {MODE_INFO[g.mode].tab}
          </button>
        ))}
      </div>
      <p className="mb-6 text-center text-sm text-[#555]">{info.note}</p>

      {promoNote && group.cards.some((c) => c.oldPrice != null) && (
        <div className="mx-auto mb-7 flex max-w-2xl items-center gap-3 rounded-xl border-2 border-rb-black bg-rb-yellow px-4 py-3 text-sm">
          <span aria-hidden="true" className="text-xl">🔥</span>
          <p>
            <b>Harga perintis</b> {promoNote}
            {seats != null && (
              <>
                {" "}
                <b className="underline">Sisa kursi: {seats}</b>
              </>
            )}
          </p>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {group.cards.map((c) => (
          <div
            key={c.id}
            className={`relative flex flex-col rounded-2xl border-2 bg-white px-5 py-6 ${
              c.best ? "border-rb-red shadow-[0_14px_36px_rgba(215,20,26,0.16)]" : "border-[#ddd]"
            }`}
          >
            {c.best && (
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-rb-red px-3 py-1 text-xs font-extrabold text-white">
                PALING DIMINATI
              </span>
            )}
            <h3 className="text-xl font-extrabold">{c.months} Bulan</h3>
            <p className="text-sm text-[#555]">{DURATION_HINT[c.months] ?? ""}</p>
            <p className="mt-3 min-h-5 text-sm text-[#999] line-through">
              {c.oldPrice != null ? formatRupiah(c.oldPrice) : ""}
            </p>
            <p className="text-3xl font-extrabold leading-tight" title={c.price != null ? formatRupiah(c.price) : undefined}>
              {c.price != null ? shortRupiah(c.price) : "Hubungi admin"}
            </p>
            <p className="mt-1 min-h-5 text-xs font-bold text-rb-blue">
              {c.perMonth != null && `≈ ${shortRupiah(c.perMonth)} / bulan`}
              {c.promoLabel && ` · ${c.promoLabel.replace(/\s*\(.*\)\s*$/, "").toLowerCase()}`}
            </p>
            <ul className="my-5 flex grow flex-col gap-2 text-sm">
              {[
                info.meeting(c.months),
                "Akademik, psikologi, jasmani",
                "Materi, kuis, dan tryout",
                "Tes kecermatan psikotes",
                "Laporan progres + peringkat",
                "Tryout nasional gratis",
              ].map((f) => (
                <li key={f} className="flex gap-2">
                  <span aria-hidden="true" className="font-extrabold text-[#0a8a3a]">✓</span>
                  {f}
                </li>
              ))}
            </ul>
            <Link
              href="/daftar"
              className={`flex h-11 items-center justify-center rounded-xl border-2 font-bold ${
                c.best
                  ? "border-rb-red bg-rb-red text-white hover:bg-rb-red-700"
                  : "border-rb-black bg-white text-rb-black hover:bg-rb-yellow"
              }`}
            >
              Pilih paket
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
