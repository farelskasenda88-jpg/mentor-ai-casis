"use client";

import { useEffect, useSyncExternalStore } from "react";

// PWA: aplikasi bisa dipasang di layar utama HP tanpa Play Store.
// Service worker (public/sw.js) TIDAK menyimpan halaman berisi data siswa; hanya berkas tampilan
// dan halaman "sedang offline". Aman untuk HP yang dipakai bergantian.

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // tampilkan tombol kita sendiri
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

type InstallState = "server" | "terpasang" | "bisa" | "ios" | "tidak";

function snapshot(): InstallState {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "terpasang";
  if (deferred) return "bisa";
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return "ios";
  return "tidak";
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Mendaftarkan service worker sekali, dipasang di layout utama. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}

/** Kartu "Pasang aplikasi" untuk siswa. Hilang sendiri bila aplikasi sudah terpasang. */
export function InstallApp() {
  const state = useSyncExternalStore<InstallState>(subscribe, snapshot, () => "server");
  if (state === "server" || state === "terpasang" || state === "tidak") return null;

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-gold-400 bg-warn-50 px-4 py-3.5">
      <div className="flex grow flex-col gap-0.5">
        <strong className="text-sm">Pasang Mentor AI di HP</strong>
        <span className="text-xs text-warn-800">
          {state === "ios"
            ? "Di Safari: ketuk tombol Bagikan, lalu pilih “Tambah ke Layar Utama”."
            : "Buka lebih cepat dari layar utama, seperti aplikasi biasa."}
        </span>
      </div>
      {state === "bisa" && (
        <button
          type="button"
          onClick={async () => {
            const e = deferred;
            if (!e) return;
            await e.prompt();
            await e.userChoice;
            deferred = null;
            notify();
          }}
          className="h-11 shrink-0 rounded-xl bg-navy-900 px-4 text-sm font-bold text-white"
        >
          Pasang
        </button>
      )}
    </div>
  );
}
