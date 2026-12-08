"use client";

import { useState, type ComponentProps } from "react";

// Kolom kata sandi dengan tombol mata untuk menampilkan/menyembunyikan isi ketikan.
export function PasswordInput({
  className,
  tone = "light",
  ...rest
}: Omit<ComponentProps<"input">, "type"> & { tone?: "light" | "dark" | "binlat" }) {
  const [visible, setVisible] = useState(false);
  const button =
    tone !== "light" ? "text-[#c4c4c4] hover:text-white" : "text-muted hover:text-ink";
  return (
    <div className="relative">
      <input {...rest} type={visible ? "text" : "password"} className={`w-full pr-12 ${className ?? ""}`} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        aria-pressed={visible}
        title={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        className={`absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl ${button}`}
      >
        {visible ? (
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 3l18 18" />
            <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
            <path d="M9.9 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
}
