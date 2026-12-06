"use client";

// Layar mengerjakan kuis/try out (gaya CAT): satu soal per layar, nomor soal, waktu mundur,
// jawaban tersimpan otomatis ke server. Kunci jawaban TIDAK pernah dikirim ke layar ini.

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { saveAnswers, submitQuiz } from "@/app/actions/kuis";

export type ExamQuestion = {
  id: string;
  type: "PG" | "PG_KOMPLEKS" | "POIN" | "ESSAY";
  text: string;
  imageId: string | null;
  options: { label: string; text: string; imageId: string | null }[];
};

type Props = {
  attemptId: string;
  title: string;
  questions: ExamQuestion[];
  initialAnswers: Record<string, string>;
  deadline: number; // epoch ms (waktu server)
  serverNow: number;
};

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function ExamRunner({
  attemptId,
  title,
  questions,
  initialAnswers,
  deadline,
  serverNow,
}: Props) {
  const [answers, setAnswers] =
    useState<Record<string, string>>(initialAnswers);
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [index, setIndex] = useState(0);
  const [offset] = useState(() => serverNow - Date.now()); // selisih jam HP dengan server
  const [now, setNow] = useState(() => Date.now() + offset);
  const [saveState, setSaveState] = useState<
    "tersimpan" | "menyimpan" | "gagal"
  >("tersimpan");
  const [confirming, setConfirming] = useState(false);
  const [submitting, startSubmit] = useTransition();
  const dirty = useRef(false);
  const latest = useRef(answers);
  const submitted = useRef(false);

  useEffect(() => {
    latest.current = answers;
  }, [answers]);

  const remaining = deadline - now;
  const q = questions[index];
  const answeredCount = useMemo(
    () => questions.filter((x) => answers[x.id]).length,
    [questions, answers],
  );

  const submit = useCallback(() => {
    if (submitted.current) return;
    submitted.current = true;
    startSubmit(async () => {
      await submitQuiz(attemptId, latest.current);
    });
  }, [attemptId]);

  const save = useCallback(async () => {
    if (!dirty.current || submitted.current) return;
    dirty.current = false;
    setSaveState("menyimpan");
    try {
      const r = await saveAnswers(attemptId, latest.current);
      if (r.expired) submit();
      setSaveState(r.ok ? "tersimpan" : "gagal");
      if (!r.ok) dirty.current = true;
    } catch {
      dirty.current = true;
      setSaveState("gagal");
    }
  }, [attemptId, submit]);

  // Jam mundur + simpan berkala.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now() + offset), 1000);
    const autosave = setInterval(save, 8000);
    return () => {
      clearInterval(tick);
      clearInterval(autosave);
    };
  }, [offset, save]);

  // Waktu habis: kumpulkan otomatis.
  useEffect(() => {
    if (remaining <= 0) submit();
  }, [remaining, submit]);

  // Simpan saat aplikasi ditinggalkan/disembunyikan.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void save();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [save]);

  function choose(label: string) {
    setAnswers((prev) => {
      let v: string;
      if (q.type === "PG_KOMPLEKS") {
        const set = new Set((prev[q.id] ?? "").split(",").filter(Boolean));
        if (set.has(label)) set.delete(label);
        else set.add(label);
        v = [...set].sort().join(",");
      } else v = prev[q.id] === label ? "" : label;
      return { ...prev, [q.id]: v };
    });
    dirty.current = true;
  }

  function writeEssay(text: string) {
    setAnswers((prev) => ({ ...prev, [q.id]: text.slice(0, 5000) }));
    dirty.current = true;
  }

  function go(i: number) {
    setIndex(Math.min(Math.max(i, 0), questions.length - 1));
    void save();
    window.scrollTo({ top: 0 });
  }

  const picked = new Set((answers[q.id] ?? "").split(",").filter(Boolean));
  const low = remaining < 5 * 60_000;
  const flaggedCount = questions.filter((x) => flags[x.id]).length;

  // Kotak nomor soal: di HP tampil di bawah soal, di laptop/PC di panel kanan (seperti CAT Polri).
  function numberGrid(cols: string) {
    return (
      <div className={`grid gap-2 ${cols}`}>
        {questions.map((x, i) => (
          <button
            key={x.id}
            type="button"
            onClick={() => go(i)}
            aria-label={`Soal ${i + 1}${answers[x.id] ? ", sudah dijawab" : ""}${flags[x.id] ? ", ragu-ragu" : ""}`}
            aria-current={i === index ? "true" : undefined}
            className={`h-11 rounded-lg text-sm font-bold ${
              flags[x.id]
                ? "bg-gold-400 text-navy-900"
                : answers[x.id]
                  ? "bg-brand-600 text-white"
                  : "border border-line bg-white text-ink"
            } ${i === index ? "ring-2 ring-navy-900 ring-offset-1" : ""}`}
          >
            {i + 1}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col bg-surface lg:max-w-6xl">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-navy-900 px-4 pt-[max(10px,env(safe-area-inset-top))] pb-2.5 text-white">
        <div className="flex min-w-0 grow flex-col">
          <span className="truncate text-sm font-extrabold">{title}</span>
          <span className="text-xs text-[#b8c2d6]">
            {answeredCount}/{questions.length} dijawab ·{" "}
            {saveState === "menyimpan"
              ? "menyimpan…"
              : saveState === "gagal"
                ? "belum tersimpan (cek sinyal)"
                : "tersimpan"}
          </span>
        </div>
        <span
          role="timer"
          aria-label="Sisa waktu"
          className={`rounded-lg px-2.5 py-1.5 font-mono text-base font-extrabold tabular-nums ${low ? "bg-danger-600" : "bg-navy-800"}`}
        >
          {fmt(remaining)}
        </span>
      </header>

      <div className="flex grow flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6 lg:px-6 lg:pt-6 lg:pb-8">
        <div className="flex grow flex-col">
          <main className="flex grow flex-col gap-3.5 px-4 pt-4 pb-36 lg:px-0 lg:pt-0 lg:pb-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold">
                Soal {index + 1}{" "}
                <span className="font-semibold text-muted">
                  dari {questions.length}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setFlags((f) => ({ ...f, [q.id]: !f[q.id] }))}
                aria-pressed={!!flags[q.id]}
                className={`h-10 rounded-lg border px-3 text-xs font-bold ${flags[q.id] ? "border-gold-400 bg-warn-50 text-warn-800" : "border-line bg-white text-muted"}`}
              >
                {flags[q.id] ? "Ditandai ragu" : "Tandai ragu-ragu"}
              </button>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4">
              {q.type === "PG_KOMPLEKS" && (
                <span className="text-xs font-bold text-brand-600">
                  Pilih semua jawaban yang benar (lebih dari satu).
                </span>
              )}
              <p className="text-[15px] leading-relaxed whitespace-pre-line">
                {q.text}
              </p>
              {q.imageId && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/berkas/${q.imageId}`}
                  alt={`Gambar soal nomor ${index + 1}`}
                  className="max-h-80 w-full rounded-lg object-contain"
                />
              )}
            </div>

            {q.type === "ESSAY" ? (
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Jawabanmu</span>
                <textarea
                  value={answers[q.id] ?? ""}
                  onChange={(e) => writeEssay(e.target.value)}
                  rows={8}
                  className="rounded-xl border border-[#c9d2e3] bg-white p-3 text-base"
                />
              </label>
            ) : (
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">Pilihan jawaban</legend>
                {q.options.map((o) => {
                  const on = picked.has(o.label);
                  return (
                    <label
                      key={o.label}
                      className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 ${
                        on
                          ? "border-brand-600 bg-brand-50"
                          : "border-line bg-white"
                      }`}
                    >
                      <input
                        type={q.type === "PG_KOMPLEKS" ? "checkbox" : "radio"}
                        name={`q-${q.id}`}
                        checked={on}
                        onChange={() => choose(o.label)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
                          on ? "bg-brand-600 text-white" : "bg-surface text-ink"
                        }`}
                      >
                        {o.label}
                      </span>
                      <span className="flex flex-col gap-2 pt-0.5 text-[15px] leading-snug">
                        {o.text}
                        {o.imageId && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`/berkas/${o.imageId}`}
                            alt={`Gambar opsi ${o.label}`}
                            className="max-h-40 rounded-lg object-contain"
                          />
                        )}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            )}

            <details className="rounded-2xl border border-line bg-white p-3 lg:hidden">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">
                Daftar nomor soal
              </summary>
              <div className="pt-2">
                {numberGrid("grid-cols-6 sm:grid-cols-8")}
              </div>
            </details>
          </main>

          <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:static lg:border-0 lg:bg-transparent lg:pb-0">
            <div className="mx-auto flex max-w-xl flex-col gap-2 px-4 py-3 lg:max-w-none lg:rounded-2xl lg:border lg:border-line lg:bg-white lg:p-3">
              {confirming ? (
                <div className="flex flex-col gap-2">
                  <p className="text-sm">
                    {questions.length - answeredCount > 0
                      ? `Masih ada ${questions.length - answeredCount} soal belum dijawab. Kumpulkan sekarang?`
                      : "Semua soal sudah dijawab. Kumpulkan sekarang?"}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirming(false)}
                      className="h-12 rounded-xl border border-[#c9d2e3] bg-white font-bold"
                    >
                      Kembali
                    </button>
                    <button
                      type="button"
                      onClick={submit}
                      disabled={submitting}
                      className="h-12 rounded-xl bg-gold-400 font-bold text-navy-900 disabled:opacity-60"
                    >
                      {submitting ? "Mengumpulkan…" : "Ya, kumpulkan"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => go(index - 1)}
                    disabled={index === 0}
                    className="h-12 rounded-xl border border-[#c9d2e3] bg-white font-bold disabled:opacity-40"
                  >
                    ‹ Sebelumnya
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(true)}
                    className="h-12 rounded-xl bg-navy-900 font-bold text-white"
                  >
                    Selesai
                  </button>
                  <button
                    type="button"
                    onClick={() => go(index + 1)}
                    disabled={index === questions.length - 1}
                    className="h-12 rounded-xl bg-brand-600 font-bold text-white disabled:opacity-40"
                  >
                    Berikutnya ›
                  </button>
                </div>
              )}
            </div>
          </nav>
        </div>

        <aside
          aria-label="Navigasi nomor soal"
          className="hidden lg:sticky lg:top-24 lg:flex lg:max-h-[calc(100dvh-7rem)] lg:flex-col lg:gap-3 lg:rounded-2xl lg:border lg:border-line lg:bg-white lg:p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold">Nomor soal</span>
            <span className="text-xs font-semibold text-muted">
              {answeredCount}/{questions.length} dijawab
            </span>
          </div>
          <div className="-mx-1 overflow-y-auto px-1 py-1">
            {numberGrid("grid-cols-5")}
          </div>
          <ul className="flex flex-col gap-1.5 border-t border-line pt-3 text-xs text-muted">
            <li className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-4 rounded bg-brand-600"
              />{" "}
              Sudah dijawab ({answeredCount})
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="size-4 rounded bg-gold-400" />{" "}
              Ragu-ragu ({flaggedCount})
            </li>
            <li className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-4 rounded border border-line bg-white"
              />{" "}
              Belum dijawab ({questions.length - answeredCount})
            </li>
            <li className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-4 rounded ring-2 ring-navy-900"
              />{" "}
              Soal yang sedang dibuka
            </li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
