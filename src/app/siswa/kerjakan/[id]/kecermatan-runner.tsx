"use client";

// Layar tes kecermatan. Semua soal dibuat DI PERAMBAN dari seed, jadi server tidak mengirim soal sama sekali.
// Jawaban dicatat di memori + penyimpanan lokal HP (aman bila halaman tertutup/termuat ulang), lalu dikirim ke
// server SEKALI tiap pergantian kolom dan sekali saat selesai. Tidak ada simpan otomatis berkala.
// Pergantian kolom mengikuti jam server (waktu mulai + n x detik), jadi memuat ulang halaman tidak menambah waktu.

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { saveKecermatan, submitKecermatan } from "@/app/actions/kuis";
import { KcChar } from "@/components/kc-char";
import { LABELS, colKey, currentColumn, makeColumn, type KcConfig } from "@/lib/kecermatan";

type Props = {
  attemptId: string;
  title: string;
  config: KcConfig;
  seed: number;
  startedAt: number; // epoch ms (waktu server)
  serverNow: number;
  initialAnswers: Record<string, string>;
};

const storeKey = (id: string) => `kecermatan:${id}`;

function readLocal(id: string): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(storeKey(id)) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function KecermatanRunner({ attemptId, title, config, seed, startedAt, serverNow, initialAnswers }: Props) {
  const [offset] = useState(() => serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);
  const [answers, setAnswers] = useState<string[]>(() =>
    Array.from({ length: config.kolom }, (_, k) => initialAnswers[colKey(k)] ?? ""),
  );
  const [saveNote, setSaveNote] = useState<"" | "menyimpan" | "tersimpan" | "gagal">("");
  const [finishing, startFinish] = useTransition();
  const latest = useRef(answers);
  const sent = useRef<string[]>(answers.map((a) => a)); // isi kolom yang sudah diterima server
  const finished = useRef(false);
  const restored = useRef(false);

  // Pulihkan jawaban dari HP (bila halaman sempat dimuat ulang di tengah kolom).
  // (Dibaca setelah tampil pertama, karena penyimpanan HP tidak ada saat halaman dibuat di server.)
  useEffect(() => {
    const t = setTimeout(() => {
      const local = readLocal(attemptId);
      restored.current = true;
      setAnswers((prev) => prev.map((v, k) => ((local[colKey(k)]?.length ?? 0) > v.length ? local[colKey(k)] : v)));
    }, 0);
    return () => clearTimeout(t);
  }, [attemptId]);

  useEffect(() => {
    latest.current = answers;
    if (!restored.current) return; // jangan timpa jawaban di HP sebelum dipulihkan
    try {
      localStorage.setItem(storeKey(attemptId), JSON.stringify(Object.fromEntries(answers.map((v, k) => [colKey(k), v]))));
    } catch {
      /* penyimpanan penuh/diblokir: tetap jalan, jawaban masih dikirim per kolom */
    }
  }, [answers, attemptId]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset), 250);
    return () => clearInterval(t);
  }, [offset]);

  const column = currentColumn(config, startedAt, now);
  const done = column >= config.kolom;
  const k = Math.min(column, config.kolom - 1);
  const col = useMemo(() => makeColumn(seed, config, k), [seed, config, k]);
  const index = answers[k].length;
  const item = col.items[index];
  const columnLeft = startedAt + (k + 1) * config.detik * 1000 - now;

  const payload = useCallback(
    (upTo: number) => Object.fromEntries(latest.current.slice(0, upTo).map((v, i) => [colKey(i), v])),
    [],
  );

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    startFinish(async () => {
      await submitKecermatan(attemptId, payload(config.kolom));
      try {
        localStorage.removeItem(storeKey(attemptId));
      } catch {
        /* abaikan */
      }
    });
  }, [attemptId, config.kolom, payload]);

  // Pergantian kolom: kirim kolom yang sudah selesai dan belum diterima server (termasuk yang gagal sebelumnya).
  useEffect(() => {
    if (column === 0 || done) return;
    const pending = latest.current.slice(0, column).some((v, i) => v !== sent.current[i]);
    if (!pending) return;
    const body = payload(column);
    setSaveNote("menyimpan");
    saveKecermatan(attemptId, body)
      .then((r) => {
        if (r.expired) return finish();
        if (r.ok) {
          for (let i = 0; i < column; i++) sent.current[i] = body[colKey(i)];
          setSaveNote("tersimpan");
        } else setSaveNote("gagal");
      })
      .catch(() => setSaveNote("gagal"));
  }, [column, done, attemptId, payload, finish]);

  useEffect(() => {
    if (done) finish();
  }, [done, finish]);

  const choose = useCallback(
    (label: string) => {
      if (done || finished.current) return;
      setAnswers((prev) => {
        if (prev[k].length >= col.items.length) return prev;
        const next = [...prev];
        next[k] = prev[k] + label;
        return next;
      });
    },
    [done, k, col.items.length],
  );

  // Papan ketik: A–E atau 1–5.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toUpperCase();
      const i = "12345".indexOf(key);
      const label = i >= 0 ? LABELS[i] : (LABELS as readonly string[]).includes(key) ? key : null;
      if (label) {
        e.preventDefault();
        choose(label);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose]);

  if (done || finishing) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 border-t-8 border-rb-red bg-white px-6 text-center text-rb-black">
        <span className="text-xl font-extrabold">Waktu habis. Semua kolom selesai.</span>
        <span className="text-sm text-[#555]">Menyimpan dan menghitung hasil…</span>
      </div>
    );
  }

  const secs = Math.max(0, Math.ceil(columnLeft / 1000));
  const cell = "border-2 border-rb-black";

  // Tata letak seperti lembar CAT kecermatan (tabel kolom, pertanyaan, baris jawaban A–E) dengan warna
  // Rumah Binlat: latar putih, garis hitam, aksen merah/kuning/biru polos tanpa gradasi.
  return (
    <div className="flex min-h-dvh flex-col bg-white text-rb-black select-none">
      <div className="h-2 bg-rb-red" aria-hidden />
      <div className="h-1 bg-rb-yellow" aria-hidden />
      <main className="mx-auto flex w-full max-w-3xl grow flex-col gap-5 px-3 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] sm:px-6">
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-xs font-semibold text-[#555]">{title}</span>
          <span role="timer" aria-label="Sisa waktu kolom ini" className="flex items-baseline gap-2">
            <span className="text-lg font-bold">Durasi:</span>
            <span className={`font-mono text-4xl font-extrabold tabular-nums ${secs <= 10 ? "text-rb-red" : "text-rb-blue"}`}>
              00:00:{String(secs).padStart(2, "0")}
            </span>
          </span>
        </div>

        <table aria-label="Kunci kolom" className="mx-auto w-full max-w-md border-collapse text-center">
          <thead>
            <tr>
              <th colSpan={5} className={`${cell} bg-rb-black py-1.5 text-xl font-extrabold text-white`}>
                Kolom {k + 1}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              {col.key.map((ch, i) => (
                <td key={i} className={`${cell} p-1.5`}>
                  <span className="flex aspect-square items-center justify-center bg-white text-rb-black">
                    <KcChar value={ch} size={ch.length > 1 ? 15 : 34} />
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              {LABELS.map((l) => (
                <td key={l} className={`${cell} bg-rb-yellow py-1.5 text-lg font-extrabold`}>
                  {l}
                </td>
              ))}
            </tr>
          </tbody>
        </table>

        <section aria-live="polite" className="flex flex-col gap-2">
          <span className="text-base font-bold">Pertanyaan</span>
          {item ? (
            <div className="grid" style={{ gridTemplateColumns: `repeat(${item.shown.length}, minmax(0, 1fr))` }}>
              {item.shown.map((ch, i) => (
                <span key={i} className={`${cell} -ml-0.5 p-2 first:ml-0`}>
                  <span className="flex aspect-square items-center justify-center bg-white text-rb-black">
                    <KcChar value={ch} size={item.shown.length > 4 ? 42 : 52} />
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <div className={`${cell} px-4 py-10 text-center text-sm font-semibold`}>
              Kolom ini sudah selesai. Kolom berikutnya mulai otomatis dalam {secs} detik.
            </div>
          )}
          <div className="grid grid-cols-5" role="group" aria-label="Pilihan jawaban">
            {LABELS.map((l) => (
              <button
                key={l}
                type="button"
                disabled={!item}
                onClick={() => choose(l)}
                className={`${cell} -ml-0.5 h-14 touch-manipulation bg-white text-2xl font-extrabold first:ml-0 hover:bg-rb-yellow/40 active:bg-rb-yellow disabled:opacity-40`}
              >
                {l}
              </button>
            ))}
          </div>
        </section>

        <p className="mt-auto text-center text-xs text-[#666]">
          Kolom {k + 1} dari {config.kolom} · soal {Math.min(index + 1, col.items.length)} dari {col.items.length}
          {saveNote === "menyimpan" && " · menyimpan…"}
          {saveNote === "gagal" && " · belum tersimpan, dicoba lagi di kolom berikut"}
          <br />
          {col.kind === "KELOMPOK" ? "Pilih kelompok yang hurufnya sama dengan pertanyaan." : "Pilih huruf dari karakter yang tidak ada di pertanyaan."} Di laptop bisa memakai tombol A–E atau 1–5.
        </p>
      </main>
    </div>
  );
}
