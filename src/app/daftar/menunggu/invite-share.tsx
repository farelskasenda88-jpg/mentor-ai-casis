"use client";

import { useState, useTransition } from "react";
import { renewGuardianInvite } from "@/app/actions/auth";
import { Button, Notice } from "@/components/ui";

export function InviteShare({ guardianPhone, studentName }: { guardianPhone: string; studentName: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  const make = () =>
    start(async () => {
      const res = await renewGuardianInvite();
      if (res.url) {
        setUrl(res.url);
        setError(null);
        setCopied(false);
      } else setError(res.message ?? "Gagal membuat tautan.");
    });

  const text = url
    ? `Halo, ${studentName} mendaftar di Mentor AI (Rumah Binlat). Karena masih di bawah 18 tahun, mohon persetujuan Bapak/Ibu melalui tautan ini: ${url} (berlaku 7 hari).`
    : "";

  return (
    <div className="flex flex-col gap-3">
      {error && <Notice tone="danger">{error}</Notice>}
      {!url ? (
        <Button onClick={make} disabled={pending} type="button">
          {pending ? "Membuat tautan…" : "Buat tautan persetujuan"}
        </Button>
      ) : (
        <>
          <p className="break-all rounded-xl bg-surface p-3 text-xs">{url}</p>
          <a
            href={`https://wa.me/${guardianPhone}?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-12 items-center justify-center rounded-xl bg-[#1f7a4a] font-bold text-white"
          >
            Kirim lewat WhatsApp
          </a>
          <Button
            variant="outline"
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            }}
          >
            {copied ? "Tersalin" : "Salin pesan"}
          </Button>
          <p className="text-xs text-muted">
            Tautan berlaku 7 hari. Membuat tautan baru membatalkan tautan sebelumnya.
          </p>
          <button type="button" onClick={make} className="text-sm font-semibold text-brand-600 underline">
            Buat tautan baru
          </button>
        </>
      )}
    </div>
  );
}
