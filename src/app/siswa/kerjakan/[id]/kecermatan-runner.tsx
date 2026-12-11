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
        if (prev[k].length >= config.butir) return prev;
        const next = [...prev];
        next[k] = prev[k] + label;
        return next;
      });
    },
    [done, k, config.butir],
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
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-navy-900 px-6 text-center text-white">
        <span className="text-xl font-extrabold">Waktu habis. Semua kolom selesai.</span>
        <span className="text-sm text-[#b8c2d6]">Menyimpan dan menghitung hasil…</span>
      </div>
    );
  }

  const secs = Math.max(0, Math.ceil(columnLeft / 1000));
  const pct = Math.max(0, Math.min(100, (columnLeft / (config.detik * 1000)) * 100));

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col bg-surface select-none">
      <header className="sticky top-0 z-10 flex flex-col gap-2 bg-navy-900 px-4 pt-[max(10px,env(safe-area-inset-top))] pb-3 text-white">
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 grow flex-col">
            <span className="truncate text-sm font-extrabold">{title}</span>
            <span className="text-xs text-[#b8c2d6]">
              Kolom {k + 1} dari {config.kolom}
              {saveNote === "menyimpan" && " · menyimpan…"}
              {saveNote === "tersimpan" && " · kolom sebelumnya tersimpan"}
              {saveNote === "gagal" && " · belum tersimpan, dicoba lagi di kolom berikut"}
            </span>
          </div>
          <span
            role="timer"
            aria-label="Sisa waktu kolom ini"
            className={`rounded-lg px-3 py-1.5 font-mono text-xl font-extrabold tabular-nums ${secs <= 10 ? "bg-danger-600" : "bg-navy-800"}`}
          >
            00:{String(secs).padStart(2, "0")}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded bg-navy-800" aria-hidden>
          <div className="h-full bg-gold-400" style={{ width: `${pct}%` }} />
        </div>
        <ol className="flex gap-1" aria-label="Kemajuan kolom">
          {Array.from({ length: config.kolom }, (_, i) => (
            <li
              key={i}
              className={`h-1.5 grow rounded ${i < k ? "bg-ok-700" : i === k ? "bg-white" : "bg-navy-800"}`}
            />
          ))}
        </ol>
      </header>

      <main className="flex grow flex-col gap-4 p-4">
        <section aria-label="Kunci kolom" className="overflow-hidden rounded-2xl border border-line bg-white">
          <h2 className="bg-navy-900/5 py-1.5 text-center text-xs font-bold tracking-wide text-muted uppercase">
            Kunci kolom {k + 1}
          </h2>
          <div className="grid grid-cols-5 divide-x divide-line text-navy-900">
            {col.key.map((ch, i) => (
              <div key={i} className="flex flex-col items-center gap-1 py-2.5">
                <span className="flex h-9 items-center">
                  <KcChar value={ch} size={30} />
                </span>
                <span className="text-xs font-extrabold text-brand-600">{LABELS[i]}</span>
              </div>
            ))}
          </div>
        </section>

        <section aria-live="polite" className="flex flex-col items-center gap-2 rounded-2xl border border-line bg-white px-3 py-5">
          {item ? (
            <>
              <span className="text-xs font-bold text-muted">
                Soal {index + 1} dari {config.butir} · mana yang hilang?
              </span>
              <div className="flex gap-2 text-ink">
                {item.shown.map((ch, i) => (
                  <span key={i} className="flex h-16 w-16 items-center justify-center rounded-xl bg-surface">
                    <KcChar value={ch} size={38} />
                  </span>
                ))}
              </div>
            </>
          ) : (
            <span className="py-4 text-center text-sm font-semibold">
              Kolom ini sudah selesai. Kolom berikutnya mulai otomatis dalam {secs} detik.
            </span>
          )}
        </section>

        <div className="mt-auto grid grid-cols-5 gap-2 pb-[env(safe-area-inset-bottom)]">
          {LABELS.map((l) => (
            <button
              key={l}
              type="button"
              disabled={!item}
              onClick={() => choose(l)}
              className="h-16 touch-manipulation rounded-xl bg-navy-900 text-2xl font-extrabold text-white active:bg-brand-600 disabled:opacity-40"
            >
              {l}
            </button>
          ))}
        </div>
        <p className="text-center text-xs text-muted">
          Tekan huruf dari karakter yang hilang. Tidak bisa kembali ke soal sebelumnya. Di laptop bisa memakai tombol A–E
          atau 1–5.
        </p>
      </main>
    </div>
  );
}
