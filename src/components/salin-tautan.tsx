"use client";

import { useState } from "react";

/** Kotak tautan + tombol "Salin" (untuk tautan langganan kalender). */
export function SalinTautan({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <input
        readOnly
        value={url}
        aria-label="Tautan langganan kalender"
        onFocus={(e) => e.currentTarget.select()}
        className="h-11 min-w-0 grow rounded-xl border border-[#c9d2e3] bg-surface px-3 text-xs text-muted"
      />
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            /* browser lama: siswa bisa menyalin manual dari kotak */
          }
        }}
        className="h-11 shrink-0 rounded-xl border border-[#c9d2e3] bg-white px-4 text-sm font-bold hover:bg-surface"
      >
        {copied ? "Tersalin" : "Salin"}
      </button>
    </div>
  );
}
