"use client";

// Formulir langkah 4 "Tangan": bank soal, kuis/try out, bahan belajar, nilai.

import { useActionState, useRef, useState, useTransition, type ReactNode } from "react";
import { createQuestion, importQuestions, setQuestionsActive, updateQuestion } from "@/app/actions/bank-soal";
import {
  addRandomQuestions,
  createAssessment,
  setPsikoLevel,
  setThresholds,
  updateAssessment,
  updateKecermatan,
} from "@/app/actions/kuis";
import { KC_DEFAULT, KC_JENIS, KC_JENIS_LABEL, type KcConfig, kcJenisLabel, kcTotalItems } from "@/lib/kecermatan";
import { PSIKO_ASPECTS, PSIKO_LEVELS, PSIKO_LEVEL_LABEL, PSIKO_WEIGHTS } from "@/lib/psikogram";
import { addMaterial } from "@/app/actions/materi";
import { gradeEssay, setManualScore, setPassScore } from "@/app/actions/nilai";
import { Button, Field, FieldError } from "@/components/ui";
import { Check, FileField, FormStatus, Select } from "@/components/form-bits";
import { ImagePicker } from "./image-picker";

const SUBJECT_OPTIONS = [
  ["AKADEMIK", "Akademik"],
  ["PSIKOTES", "Psikotes"],
  ["JASMANI", "Jasmani & Renang"],
  ["TAMBAHAN", "Tambahan"],
] as const;

export type ItemOption = { id: string; label: string; subject: string };

export function QuestionImportForm({ programId }: { programId: string }) {
  const [state, action, pending] = useActionState(importQuestions, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="programId" value={programId} />
      <FormStatus state={state} />
      <Select label="Bidang" name="subject" defaultValue="PSIKOTES" errors={state?.errors?.subject}>
        {SUBJECT_OPTIONS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </Select>
      <Field
        label="Kategori (boleh kosong)"
        name="category"
        placeholder="Kecerdasan"
        hint="Kosong = mengikuti kolom JenisGuruID di file (1 Psikotes, 3 Pengetahuan Umum, dst.)."
        errors={state?.errors?.category}
      />
      <FileField
        label="File soal (.xlsx atau .csv)"
        name="file"
        accept=".xlsx,.csv"
        required
        hint="Template lama Mentor AI langsung bisa dipakai. Maks. 3 MB."
        errors={state?.errors?.file}
      />
      <FileField
        label="Gambar soal (boleh kosong, bisa pilih banyak)"
        name="images"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        hint="Nama file harus sama dengan kolom NamaFileGambar / Gambar A–E (mis. 49.jpg). Maks. 1 MB per gambar, total ±25 MB sekali unggah."
      />
      <Button disabled={pending}>{pending ? "Mengimpor…" : "Impor soal"}</Button>
    </form>
  );
}

/**
 * Daftar soal dengan kotak centang: guru mencentang soal lalu menekan "Aktifkan" / "Nonaktifkan".
 * Kotak centang (name="ids") dirender server di dalam `children`.
 */
export function QuestionBulkForm({ children, count }: { children: ReactNode; count: number }) {
  const [state, action, pending] = useActionState(setQuestionsActive, undefined);
  const [picked, setPicked] = useState(0);
  const ref = useRef<HTMLFormElement>(null);
  const boxes = () => [...(ref.current?.querySelectorAll<HTMLInputElement>('input[name="ids"]') ?? [])];
  const recount = () => setPicked(boxes().filter((b) => b.checked).length);
  const setAll = (on: boolean) => {
    boxes().forEach((b) => (b.checked = on));
    recount();
  };
  return (
    <form ref={ref} action={action} onChange={recount} onReset={() => setPicked(0)} className="flex flex-col gap-3">
      <FormStatus state={state} />
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-2">
        <button
          type="button"
          onClick={() => setAll(picked < count)}
          className="h-11 rounded-lg border border-[#c9d2e3] bg-white px-3 text-sm font-semibold"
        >
          {picked < count ? `Centang semua di halaman ini (${count})` : "Hapus semua centang"}
        </button>
        <span className="grow text-sm text-muted">{picked} soal dicentang</span>
        <button
          name="aksi"
          value="aktifkan"
          disabled={pending || picked === 0}
          className="h-11 rounded-lg bg-ok-700 px-4 text-sm font-bold text-white disabled:opacity-40"
        >
          Aktifkan
        </button>
        <button
          name="aksi"
          value="nonaktifkan"
          disabled={pending || picked === 0}
          className="h-11 rounded-lg border border-danger-600 bg-white px-4 text-sm font-bold text-danger-600 disabled:opacity-40"
        >
          Nonaktifkan
        </button>
      </div>
      {children}
    </form>
  );
}

const TYPE_OPTIONS = [
  ["PG", "Pilihan ganda", "Satu jawaban benar. Contoh: TWK, TIU, pengetahuan umum."],
  ["PG_KOMPLEKS", "PG kompleks", "Jawaban benar lebih dari satu."],
  ["POIN", "Berpoin", "Tiap pilihan punya poin (mis. 1–5), tidak ada yang salah. Contoh: TKP, kepribadian."],
  ["ESSAY", "Essay", "Siswa menulis jawaban sendiri, guru yang menilai."],
] as const;

/** Satu langkah bernomor di formulir soal, supaya guru pemula tahu urutannya. */
// Tiap langkah berwarna beda (biru, kuning, merah, hijau, ungu) agar guru tahu sedang di langkah mana.
const STEP_COLOR = [
  { box: "border-l-rb-blue", num: "bg-rb-blue text-white" },
  { box: "border-l-rb-yellow", num: "bg-rb-yellow text-rb-black" },
  { box: "border-l-rb-red", num: "bg-rb-red text-white" },
  { box: "border-l-ok-700", num: "bg-ok-700 text-white" },
  { box: "border-l-grape-600", num: "bg-grape-600 text-white" },
] as const;

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  const c = STEP_COLOR[(n - 1) % STEP_COLOR.length];
  return (
    <section className={`flex flex-col gap-3 rounded-2xl border border-l-[6px] border-line bg-white p-4 ${c.box}`}>
      <h3 className="flex items-center gap-2 font-extrabold">
        <span className={`flex size-7 items-center justify-center rounded-full text-sm ${c.num}`}>{n}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Gambar pilihan jawaban: disembunyikan di balik tombol kecil agar baris tetap rapi. */
function OptionImage({ label, current }: { label: string; current?: string | null }) {
  const [open, setOpen] = useState(Boolean(current));
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="self-start text-xs font-semibold text-brand-600 underline">
        + Tambah gambar untuk pilihan {label}
      </button>
    );
  return <ImagePicker name={`img${label}`} label={`gambar pilihan ${label}`} current={current} deleteName={`hapusImg${label}`} small />;
}
const OPTION_LABELS = ["A", "B", "C", "D", "E"] as const;
const areaCls = "rounded-xl border border-[#c9d2e3] bg-white p-3 text-base";

/** Tambah satu soal secara manual (untuk guru yang tidak memakai file Excel). */
export type QuestionInitial = {
  id: string;
  subject: string;
  category: string;
  type: (typeof TYPE_OPTIONS)[number][0];
  text: string;
  imageId: string | null;
  options: { label: string; text: string; imageId?: string | null; points?: number | null }[];
  answer: string | null;
  explanation: string | null;
  weight: number;
  active: boolean;
};

export function QuestionManualForm({
  programId,
  categories,
  initial,
}: {
  programId: string;
  categories: string[];
  /** Diisi = formulir "Ubah soal". */
  initial?: QuestionInitial;
}) {
  const [state, setState] = useState<Awaited<ReturnType<typeof createQuestion>>>(undefined);
  const [pending, start] = useTransition();
  const [type, setType] = useState<(typeof TYPE_OPTIONS)[number][0]>(initial?.type ?? "PG");
  const ref = useRef<HTMLFormElement>(null);
  const err = state?.errors;
  const opt = (l: string) => initial?.options.find((o) => o.label === l);
  const keys = new Set((initial?.answer ?? "").split(","));
  // Isi poin cepat untuk soal berpoin (mis. TKP: 5-4-3-2-1).
  const fillPoints = (vals: number[]) =>
    OPTION_LABELS.forEach((l, i) => {
      const el = ref.current?.querySelector<HTMLInputElement>(`input[name=pts${l}]`);
      if (el) el.value = String(vals[i]);
    });
  return (
    <form
      ref={ref}
      onSubmit={(e) => {
        // Tanpa reset otomatis: isian tetap ada bila ada kesalahan, dan baru dikosongkan bila berhasil.
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await (initial ? updateQuestion : createQuestion)(undefined, fd);
          setState(res);
          if (initial) window.scrollTo({ top: 0, behavior: "smooth" });
          if (!res?.ok || !ref.current || initial) return;
          const keep = ["programId", "subject", "category", "type", "weight", "active"];
          for (const el of [...ref.current.elements] as HTMLInputElement[]) {
            if (!el.name || keep.includes(el.name)) continue;
            if (el.type === "checkbox" || el.type === "radio") el.checked = false;
            else el.value = "";
          }
          ref.current.dispatchEvent(new Event("bersihkan"));
          ref.current.querySelector<HTMLTextAreaElement>("textarea[name=text]")?.focus();
        });
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="programId" value={programId} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <FormStatus state={state} />
      <Step n={1} title="Pilih jenis soal">
        <div role="radiogroup" aria-label="Jenis soal" className="grid gap-2 sm:grid-cols-2">
          {TYPE_OPTIONS.map(([v, l, d]) => (
            <label
              key={v}
              className={`flex cursor-pointer gap-3 rounded-xl border-2 p-3 ${type === v ? "border-brand-600 bg-brand-50" : "border-line bg-white"}`}
            >
              <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} className="mt-1 size-5 accent-brand-600" />
              <span className="flex flex-col">
                <span className="font-bold">{l}</span>
                <span className="text-xs text-muted">{d}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Bidang" name="subject" id="m-subject" defaultValue={initial?.subject ?? "PSIKOTES"} errors={err?.subject}>
            {SUBJECT_OPTIONS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
          <Field
            label="Kategori / subtes"
            name="category"
            id="m-category"
            placeholder="Ketik atau pilih, mis. TKP"
            list="m-categories"
            defaultValue={initial?.category}
            required
            hint="Dipakai untuk nilai per subtes dan ambang batas."
            errors={err?.category}
          />
          <datalist id="m-categories">
            {[...new Set([...categories, "TWK", "TIU", "TKP", ...PSIKO_ASPECTS])].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
      </Step>

      <Step n={2} title="Tulis pertanyaan">
        <textarea
          id="m-text"
          name="text"
          rows={4}
          required
          aria-label="Pertanyaan"
          placeholder="Ketik atau tempel teks soal di sini…"
          defaultValue={initial?.text}
          className={areaCls}
        />
        <FieldError messages={err?.text} />
        <ImagePicker name="image" label="gambar soal (boleh kosong)" current={initial?.imageId} deleteName="hapusImage" />
        <FieldError messages={err?.image} />
      </Step>

      {type === "ESSAY" ? (
        <Step n={3} title="Contoh jawaban (boleh kosong)">
          <textarea
            id="m-essay"
            name="essayAnswer"
            rows={3}
            aria-label="Contoh jawaban"
            defaultValue={initial?.type === "ESSAY" ? (initial.answer ?? "") : ""}
            className={areaCls}
          />
        </Step>
      ) : (
        <Step
          n={3}
          title={
            type === "PG" ? "Isi pilihan, lalu tandai SATU jawaban benar" : type === "PG_KOMPLEKS" ? "Isi pilihan, lalu tandai semua jawaban benar" : "Isi pilihan dan poinnya"
          }
        >
          <p className="-mt-1 text-xs text-muted">Pilihan A dan B wajib. C, D, E boleh kosong.</p>
          {type === "POIN" && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted">Isi poin cepat:</span>
              <button type="button" onClick={() => fillPoints([5, 4, 3, 2, 1])} className="h-9 rounded-lg border border-[#c9d2e3] bg-white px-3 font-semibold">
                A=5 … E=1
              </button>
              <button type="button" onClick={() => fillPoints([1, 2, 3, 4, 5])} className="h-9 rounded-lg border border-[#c9d2e3] bg-white px-3 font-semibold">
                A=1 … E=5
              </button>
              <span className="text-muted">lalu ubah yang perlu.</span>
            </div>
          )}
          {OPTION_LABELS.map((l) => (
            <div key={l} className="flex flex-col gap-1.5 rounded-xl border border-line p-2 has-[:checked]:border-ok-700 has-[:checked]:bg-[#eef8f1]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-6 text-center text-lg font-extrabold">{l}</span>
                <input
                  name={`opt${l}`}
                  defaultValue={opt(l)?.text ?? ""}
                  aria-label={`Pilihan ${l}`}
                  placeholder={l === "A" || l === "B" ? `Isi pilihan ${l} (wajib)` : `Isi pilihan ${l} (boleh kosong)`}
                  className="h-11 min-w-40 grow rounded-lg border border-[#c9d2e3] bg-white px-3 text-base"
                />
                {(type === "PG" || type === "PG_KOMPLEKS") && (
                  <label className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#c9d2e3] bg-white px-3 text-sm font-semibold has-[:checked]:border-ok-700 has-[:checked]:bg-ok-700 has-[:checked]:text-white">
                    <input
                      type={type === "PG" ? "radio" : "checkbox"}
                      name={type === "PG" ? "answer" : "answers"}
                      value={l}
                      defaultChecked={initial?.type === type && keys.has(l)}
                      className="size-5 accent-ok-700"
                    />
                    Benar
                  </label>
                )}
                {type === "POIN" && (
                  <label className="flex items-center gap-1 text-sm font-semibold">
                    Poin
                    <input
                      name={`pts${l}`}
                      defaultValue={opt(l)?.points ?? ""}
                      type="number"
                      min={0}
                      max={100}
                      aria-label={`Poin ${l}`}
                      className="h-11 w-20 rounded-lg border border-[#c9d2e3] bg-white px-2 text-base"
                    />
                  </label>
                )}
              </div>
              <OptionImage label={l} current={opt(l)?.imageId} />
            </div>
          ))}
          <FieldError messages={err?.options} />
          <FieldError messages={err?.answer} />
        </Step>
      )}

      <Step n={4} title="Pembahasan dan simpan">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="m-explanation" className="text-sm font-semibold">
            Pembahasan (boleh kosong, tampil ke siswa setelah ujian)
          </label>
          <textarea id="m-explanation" name="explanation" rows={3} defaultValue={initial?.explanation ?? ""} className={areaCls} />
        </div>
        <div className="grid grid-cols-2 items-end gap-3">
          {type === "POIN" ? (
            <p className="text-xs text-muted">
              <input type="hidden" name="weight" value={initial?.weight ?? 1} />
              Nilai soal berpoin = poin pilihan yang dipilih siswa.
            </p>
          ) : (
            <Field
              label="Nilai jika benar"
              name="weight"
              id="m-weight"
              type="number"
              min={1}
              max={100}
              defaultValue={initial?.weight ?? 1}
              hint="Biasanya 1. Untuk SKD (TWK & TIU) isi 5."
              errors={err?.weight}
            />
          )}
          <Check name="active" label={initial ? "Aktif (muncul di kuis)" : "Langsung aktif"} defaultChecked={initial?.active ?? true} />
        </div>
        <Button disabled={pending}>{pending ? "Menyimpan…" : initial ? "Simpan perubahan" : "Simpan soal"}</Button>
      </Step>
    </form>
  );
}

/** Ambang batas per subtes. Nama subtes = kategori soal (mis. TWK, TIU, TKP). */
export function ThresholdForm({
  assessmentId,
  value,
  categories,
}: {
  assessmentId: string;
  value: { category: string; min: number }[];
  categories: string[];
}) {
  const [state, action, pending] = useActionState(setThresholds, undefined);
  const [rows, setRows] = useState(() => {
    const r = value.map((v) => ({ category: v.category, min: String(v.min) }));
    while (r.length < 3) r.push({ category: "", min: "" });
    return r;
  });
  const set = (i: number, k: "category" | "min", v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="assessmentId" value={assessmentId} />
      <FormStatus state={state} />
      <p className="text-xs text-muted">
        Nama subtes harus sama dengan kategori soal. Siswa dinyatakan lulus bila nilai setiap subtes mencapai ambangnya.
      </p>
      <button
        type="button"
        onClick={() =>
          setRows([
            { category: "TWK", min: "65" },
            { category: "TIU", min: "80" },
            { category: "TKP", min: "156" },
          ])
        }
        className="h-10 rounded-lg border border-[#c9d2e3] bg-white px-3 text-sm font-semibold"
      >
        Pakai ambang SKD (TWK 65 · TIU 80 · TKP 156)
      </button>
      <datalist id="t-categories">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_6rem] gap-2">
          <input
            name="tCategory"
            value={r.category}
            onChange={(e) => set(i, "category", e.target.value)}
            list="t-categories"
            placeholder="Subtes, mis. TWK"
            aria-label={`Subtes ${i + 1}`}
            className="h-11 rounded-lg border border-[#c9d2e3] px-3 text-base"
          />
          <input
            name="tMin"
            value={r.min}
            onChange={(e) => set(i, "min", e.target.value)}
            type="number"
            min={0}
            placeholder="Ambang"
            aria-label={`Ambang subtes ${i + 1}`}
            className="h-11 rounded-lg border border-[#c9d2e3] px-3 text-base"
          />
        </div>
      ))}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setRows((rs) => [...rs, { category: "", min: "" }])}
          className="h-10 grow rounded-lg border border-[#c9d2e3] bg-white text-sm font-semibold"
        >
          + Tambah baris
        </button>
        <button
          type="button"
          onClick={() => setRows([{ category: "", min: "" }, { category: "", min: "" }, { category: "", min: "" }])}
          className="h-10 grow rounded-lg border border-[#c9d2e3] bg-white text-sm font-semibold"
        >
          Kosongkan
        </button>
      </div>
      <Button disabled={pending}>{pending ? "Menyimpan…" : "Simpan ambang batas"}</Button>
    </form>
  );
}

/** Psikogram Polri: pilih jenjang; aspek = kategori soal. */
export function PsikoLevelForm({ assessmentId, value, categories }: { assessmentId: string; value: string | null; categories: string[] }) {
  const [state, action, pending] = useActionState(setPsikoLevel, undefined);
  const [level, setLevel] = useState(value ?? "");
  const have = new Set(categories.map((c) => c.trim().toLowerCase()));
  const aspects = level ? PSIKO_WEIGHTS[level as keyof typeof PSIKO_WEIGHTS] : [];
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="assessmentId" value={assessmentId} />
      <FormStatus state={state} />
      <p className="text-xs text-muted">
        Menurut PER AS SDM 3/2017: nilai tiap aspek (RS) diubah ke skala 20, diberi kategori B/CB/C/K/KS, dikali bobot, lalu
        tabel posisi 1–85. MS bila minimal 61 dan tidak ada KS. Kategori soal harus sama dengan nama aspek.
      </p>
      <select
        name="psikoLevel"
        value={level}
        onChange={(e) => setLevel(e.target.value)}
        aria-label="Jenjang psikogram"
        className="h-11 rounded-lg border border-[#c9d2e3] bg-white px-3"
      >
        <option value="">Tidak dipakai</option>
        {PSIKO_LEVELS.map((l) => (
          <option key={l} value={l}>
            {PSIKO_LEVEL_LABEL[l]}
          </option>
        ))}
      </select>
      {aspects.length > 0 && (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          {aspects.map(([a, w]) => (
            <li key={a} className={have.has(a.toLowerCase()) ? "text-ok-700" : "text-muted"}>
              {have.has(a.toLowerCase()) ? "✓" : "–"} {a} · bobot {w}
            </li>
          ))}
        </ul>
      )}
      {aspects.length > 0 && <p className="text-xs text-muted">✓ = ada soalnya di tes ini. Aspek tanpa soal dilewati (hasil = perkiraan).</p>}
      <Button disabled={pending}>{pending ? "Menyimpan…" : "Simpan psikogram"}</Button>
    </form>
  );
}

export function AssessmentForm({
  programId,
  items,
  categories,
}: {
  programId: string;
  items: ItemOption[];
  categories: { subject: string; category: string; count: number }[];
}) {
  const [state, action, pending] = useActionState(createAssessment, undefined);
  const [subject, setSubject] = useState("PSIKOTES");
  const [kind, setKind] = useState("KUIS");
  const [format, setFormat] = useState("BANK");
  const cats = categories.filter((c) => c.subject === subject);
  const total = cats.reduce((n, c) => n + c.count, 0);
  const kc = format === "KECERMATAN";
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="programId" value={programId} />
      <FormStatus state={state} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="format" className="text-sm font-semibold">
          Bentuk soal
        </label>
        <select
          id="format"
          name="format"
          value={format}
          onChange={(e) => {
            setFormat(e.target.value);
            if (e.target.value === "KECERMATAN") setSubject("PSIKOTES");
          }}
          className="h-12 rounded-xl border border-[#c9d2e3] bg-white px-3"
        >
          <option value="BANK">Soal dari bank soal</option>
          <option value="KECERMATAN">Tes kecermatan Polri (soal dibuat otomatis)</option>
        </select>
      </div>
      <Field
        label="Judul"
        name="title"
        placeholder={kc ? "Tes Kecermatan 1" : "Kuis Numerik 1"}
        errors={state?.errors?.title}
        required
      />
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="kind" className="text-sm font-semibold">
            Jenis
          </label>
          <select
            id="kind"
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="h-12 rounded-xl border border-[#c9d2e3] bg-white px-3"
          >
            <option value="KUIS">Kuis</option>
            <option value="TRYOUT">Try out</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="subject" className="text-sm font-semibold">
            Bidang
          </label>
          <select
            id="subject"
            name="subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            disabled={kc}
            className="h-12 rounded-xl border border-[#c9d2e3] bg-white px-3 disabled:bg-surface"
          >
            {SUBJECT_OPTIONS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Select
        label="Terbuka bersama materi"
        name="syllabusItemId"
        defaultValue=""
        hint="Terbuka otomatis pada pertemuan terakhir materi itu. Kosong = latihan bebas selama masa belajar."
        errors={state?.errors?.syllabusItemId}
      >
        <option value="">— Latihan bebas —</option>
        {items
          .filter((i) => i.subject === subject)
          .map((i) => (
            <option key={i.id} value={i.id}>
              {i.label}
            </option>
          ))}
      </Select>
      {kc && <input type="hidden" name="subject" value="PSIKOTES" />}
      {kc && <KecermatanFields errors={state?.errors} />}
      <div className="grid grid-cols-2 gap-3">
        {!kc && (
          <Field
            label="Durasi (menit)"
            name="durationMinutes"
            inputMode="numeric"
            defaultValue="30"
            key={`d-${kind}`}
            errors={state?.errors?.durationMinutes}
          />
        )}
        <Field
          label="Batas pengerjaan"
          name="maxAttempts"
          inputMode="numeric"
          defaultValue={kind === "TRYOUT" ? "1" : "0"}
          key={`m-${kind}`}
          hint="0 = boleh diulang"
          errors={state?.errors?.maxAttempts}
        />
      </div>
      {!kc && (
        <>
      <Select label="Ambil soal dari kategori" name="category" defaultValue="" key={`c-${subject}`}>
        <option value="">Semua kategori {subject.toLowerCase()} ({total} soal aktif)</option>
        {cats.map((c) => (
          <option key={c.category} value={c.category}>
            {c.category} ({c.count})
          </option>
        ))}
      </Select>
      <Field
        label="Jumlah soal acak"
        name="count"
        inputMode="numeric"
        defaultValue="20"
        hint="Soal bisa ditambah dari kategori lain setelah dibuat."
        errors={state?.errors?.count}
      />
      <Check name="shuffle" label="Acak urutan soal untuk tiap siswa" defaultChecked />
      <Check
        key={`r-${kind}`}
        name="showReview"
        label="Tampilkan kunci & pembahasan setelah selesai"
        defaultChecked={kind === "KUIS"}
      />
      {kind === "TRYOUT" && (
        <p className="-mt-2 text-xs text-muted">
          Untuk try out, kunci sebaiknya dibuka setelah semua siswa selesai (centang lewat Pengaturan) supaya tidak bocor.
        </p>
      )}
        </>
      )}
      <Button disabled={pending}>Buat</Button>
    </form>
  );
}

/** Isian pengaturan tes kecermatan (jenis karakter, jumlah kolom, detik, soal per kolom). */
function KecermatanFields({ value = KC_DEFAULT, errors }: { value?: KcConfig; errors?: Record<string, string[] | undefined> }) {
  const [sumber, setSumber] = useState(value.paket ? "UNGGAH" : "OTOMATIS");
  const [kolom, setKolom] = useState(String(value.paket ? KC_DEFAULT.kolom : value.kolom));
  const [detik, setDetik] = useState(String(value.detik));
  const minutes = (Number(kolom) * Number(detik)) / 60;
  const unggah = sumber === "UNGGAH";
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="kcSumber" className="text-sm font-semibold">
          Sumber soal
        </label>
        <select
          id="kcSumber"
          name="kcSumber"
          value={sumber}
          onChange={(e) => setSumber(e.target.value)}
          className="min-h-11 rounded-xl border border-[#c9d2e3] bg-white px-3 text-sm"
        >
          <option value="OTOMATIS">Dibuat otomatis (acak, beda tiap siswa)</option>
          <option value="UNGGAH">Soal sendiri dari file Excel</option>
        </select>
      </div>
      {unggah ? (
        <>
          {value.paket && (
            <p className="text-sm">
              Soal sekarang: <strong>{value.sumber ?? "soal tetap"}</strong>, {value.kolom} kolom, {kcTotalItems(value)} soal.
              Kosongkan pilihan file bila soalnya tidak diganti.
            </p>
          )}
          <FileField label="File soal kecermatan (.xlsx)" name="kcFile" accept=".xlsx,.txt" />
          {errors?.kcFile && (
            <ul className="flex flex-col gap-0.5 text-sm font-medium text-danger-600" role="alert">
              {errors.kcFile.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">
            Belum punya file?{" "}
            <a href="/admin/template-kecermatan.xlsx" className="font-semibold text-brand-600 underline">
              Unduh template soal kecermatan
            </a>{" "}
            (berisi contoh angka, kelompok huruf, simbol, dan petunjuk). Satu baris = satu soal; kunci A–E diisi di baris pertama
            tiap kolom; jawaban dihitung otomatis.
          </p>
          <Field label="Detik per kolom" name="kcDetik" inputMode="numeric" value={detik} onChange={(e) => setDetik(e.target.value)} errors={errors?.detik} />
        </>
      ) : (
        <>
          <Select label="Jenis karakter" name="kcJenis" defaultValue={value.paket ? KC_DEFAULT.jenis : value.jenis} errors={errors?.jenis}>
            {KC_JENIS.map((j) => (
              <option key={j} value={j}>
                {KC_JENIS_LABEL[j]}
              </option>
            ))}
          </Select>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Kolom" name="kcKolom" inputMode="numeric" value={kolom} onChange={(e) => setKolom(e.target.value)} errors={errors?.kolom} />
            <Field label="Detik/kolom" name="kcDetik" inputMode="numeric" value={detik} onChange={(e) => setDetik(e.target.value)} errors={errors?.detik} />
            <Field label="Soal/kolom" name="kcButir" inputMode="numeric" defaultValue={String(value.paket ? KC_DEFAULT.butir : value.butir)} errors={errors?.butir} />
          </div>
          <p className="text-xs text-muted">
            Standar latihan Polri: 10 kolom, 60 detik, 50 soal per kolom.
            {Number.isFinite(minutes) && minutes > 0 && ` Lama tes ± ${Math.round(minutes * 10) / 10} menit.`} Soal dibuat acak
            dan berbeda untuk tiap siswa dan tiap pengerjaan; hasil masuk ke psikogram (kecepatan, ketelitian, ketahanan
            kerja).
          </p>
        </>
      )}
    </div>
  );
}

export function KecermatanSettingsForm({ assessmentId, value, locked }: { assessmentId: string; value: KcConfig; locked: boolean }) {
  const [state, action, pending] = useActionState(updateKecermatan, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="assessmentId" value={assessmentId} />
      <FormStatus state={state} />
      {locked ? (
        <p className="text-sm">
          {kcJenisLabel(value)} · {value.kolom} kolom · {kcTotalItems(value)} soal · {value.detik} detik per kolom.
          <span className="block text-xs text-muted">
            Dikunci karena sudah ada siswa yang mengerjakan. Buat tes kecermatan baru untuk soal atau pengaturan lain.
          </span>
        </p>
      ) : (
        <>
          <KecermatanFields key={JSON.stringify([value.jenis, value.kolom, value.detik, value.sumber])} value={value} errors={state?.errors} />
          <Button variant="outline" disabled={pending}>
            {pending ? "Menyimpan…" : "Simpan pengaturan kecermatan"}
          </Button>
        </>
      )}
    </form>
  );
}

export function AssessmentSettingsForm({
  value,
  items,
  kecermatan = false,
}: {
  kecermatan?: boolean;
  value: {
    id: string;
    title: string;
    syllabusItemId: string;
    durationMinutes: number;
    maxAttempts: number;
    shuffle: boolean;
    showReview: boolean;
  };
  items: ItemOption[];
}) {
  const [state, action, pending] = useActionState(updateAssessment, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="assessmentId" value={value.id} />
      <FormStatus state={state} />
      <Field label="Judul" name="title" defaultValue={value.title} errors={state?.errors?.title} required />
      <Select
        label="Terbuka bersama materi"
        name="syllabusItemId"
        defaultValue={value.syllabusItemId}
        errors={state?.errors?.syllabusItemId}
      >
        <option value="">— Latihan bebas —</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.label}
          </option>
        ))}
      </Select>
      <div className="grid grid-cols-2 gap-3">
        {kecermatan ? (
          <input type="hidden" name="durationMinutes" value={String(value.durationMinutes)} />
        ) : (
          <Field
            label="Durasi (menit)"
            name="durationMinutes"
            inputMode="numeric"
            defaultValue={String(value.durationMinutes)}
            errors={state?.errors?.durationMinutes}
          />
        )}
        <Field
          label="Batas pengerjaan"
          name="maxAttempts"
          inputMode="numeric"
          defaultValue={String(value.maxAttempts)}
          hint="0 = boleh diulang"
          errors={state?.errors?.maxAttempts}
        />
      </div>
      {!kecermatan && (
        <>
          <Check name="shuffle" label="Acak urutan soal untuk tiap siswa" defaultChecked={value.shuffle} />
          <Check name="showReview" label="Tampilkan kunci & pembahasan setelah selesai" defaultChecked={value.showReview} />
        </>
      )}
      <Button variant="outline" disabled={pending}>
        Simpan pengaturan
      </Button>
    </form>
  );
}

export function AddQuestionsForm({
  assessmentId,
  categories,
}: {
  assessmentId: string;
  categories: { category: string; count: number }[];
}) {
  const [state, action, pending] = useActionState(addRandomQuestions, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="assessmentId" value={assessmentId} />
      <FormStatus state={state} />
      <Select label="Kategori" name="category" defaultValue="">
        <option value="">Semua kategori</option>
        {categories.map((c) => (
          <option key={c.category} value={c.category}>
            {c.category} ({c.count})
          </option>
        ))}
      </Select>
      <Field label="Jumlah soal acak" name="count" inputMode="numeric" defaultValue="10" errors={state?.errors?.count} />
      <Button variant="outline" disabled={pending}>
        Tambah soal
      </Button>
    </form>
  );
}

export function MaterialForm({ syllabusItemId }: { syllabusItemId: string }) {
  const [state, action, pending] = useActionState(addMaterial, undefined);
  const [kind, setKind] = useState("FILE");
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="syllabusItemId" value={syllabusItemId} />
      <FormStatus state={state} />
      <Field label="Judul bahan" name="title" placeholder="Modul numerik 1 (PDF)" errors={state?.errors?.title} required />
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
        <legend className="mb-1 text-sm font-semibold">Jenis</legend>
        {[
          ["FILE", "PDF / gambar"],
          ["VIDEO", "Video (YouTube/Drive)"],
          ["TAUTAN", "Tautan lain"],
        ].map(([v, l]) => (
          <label key={v} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="radio"
              name="kind"
              value={v}
              checked={kind === v}
              onChange={() => setKind(v)}
              className="size-5 accent-brand-600"
            />
            {l}
          </label>
        ))}
      </fieldset>
      {kind === "FILE" ? (
        <FileField
          label="File"
          name="file"
          accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
          hint="Maks. 25 MB. File hanya bisa dibuka siswa yang pertemuannya sudah terbuka."
          errors={state?.errors?.file}
        />
      ) : (
        <Field
          label="Tautan"
          name="url"
          type="url"
          placeholder={kind === "VIDEO" ? "https://youtu.be/…" : "https://…"}
          hint={kind === "VIDEO" ? "Saran: unggah ke YouTube sebagai 'Tidak publik' (unlisted), gratis." : undefined}
          errors={state?.errors?.url}
        />
      )}
      <Button disabled={pending}>{pending ? "Mengunggah…" : "Tambah bahan"}</Button>
    </form>
  );
}

export function ManualScoreForm({
  enrollmentId,
  syllabusItemId,
  value,
  label,
}: {
  enrollmentId: string;
  syllabusItemId: string;
  value: number | null;
  label: string;
}) {
  const [state, action, pending] = useActionState(setManualScore, undefined);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="enrollmentId" value={enrollmentId} />
      <input type="hidden" name="syllabusItemId" value={syllabusItemId} />
      <input
        name="score"
        inputMode="decimal"
        aria-label={label}
        defaultValue={value ?? ""}
        placeholder="0–100"
        className="h-11 w-20 rounded-lg border border-[#c9d2e3] px-2 text-sm"
      />
      <button disabled={pending} className="h-11 rounded-lg bg-brand-600 px-3 text-sm font-bold text-white disabled:opacity-60">
        Simpan
      </button>
      {state?.message && (
        <span className={`text-xs ${state.ok ? "text-ok-700" : "text-danger-600"}`}>{state.message}</span>
      )}
      {state?.errors?.score && <span className="text-xs text-danger-600">{state.errors.score[0]}</span>}
    </form>
  );
}

export function EssayGradeForm({
  attemptId,
  questionId,
  max,
  value,
}: {
  attemptId: string;
  questionId: string;
  max: number;
  value: number | null;
}) {
  const [state, action, pending] = useActionState(gradeEssay, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="attemptId" value={attemptId} />
      <input type="hidden" name="questionId" value={questionId} />
      <label className="text-sm font-semibold" htmlFor={`p-${attemptId}-${questionId}`}>
        Poin (0–{max})
      </label>
      <input
        id={`p-${attemptId}-${questionId}`}
        name="points"
        inputMode="decimal"
        defaultValue={value ?? ""}
        className="h-11 w-20 rounded-lg border border-[#c9d2e3] px-2 text-sm"
      />
      <button disabled={pending} className="h-11 rounded-lg bg-brand-600 px-3 text-sm font-bold text-white disabled:opacity-60">
        Simpan
      </button>
      {(state?.message || state?.errors?.points) && (
        <span className={`text-xs ${state?.ok ? "text-ok-700" : "text-danger-600"}`}>
          {state?.message ?? state?.errors?.points?.[0]}
        </span>
      )}
    </form>
  );
}

export function PassScoreForm({ programId, value }: { programId: string; value: number }) {
  const [state, action, pending] = useActionState(setPassScore, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="programId" value={programId} />
      <Field
        label="Ambang Kelas A"
        name="placementPassScore"
        inputMode="numeric"
        defaultValue={String(value)}
        errors={state?.errors?.placementPassScore}
        className="w-28"
      />
      <Button variant="outline" disabled={pending}>
        Simpan
      </Button>
      {state?.message && <span className="pb-3 text-xs text-ok-700">{state.message}</span>}
    </form>
  );
}
