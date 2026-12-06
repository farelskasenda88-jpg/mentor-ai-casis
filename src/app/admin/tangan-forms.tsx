"use client";

// Formulir langkah 4 "Tangan": bank soal, kuis/try out, bahan belajar, nilai.

import { useActionState, useState } from "react";
import { importQuestions } from "@/app/actions/bank-soal";
import { addRandomQuestions, createAssessment, updateAssessment } from "@/app/actions/kuis";
import { addMaterial } from "@/app/actions/materi";
import { gradeEssay, setManualScore, setPassScore } from "@/app/actions/nilai";
import { Button, Field } from "@/components/ui";
import { Check, FileField, FormStatus, Select } from "@/components/form-bits";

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
        hint="Nama file harus sama dengan kolom NamaFileGambar / Gambar A–E (mis. 49.jpg). Maks. 1 MB per gambar, total ±4 MB sekali unggah."
      />
      <Button disabled={pending}>{pending ? "Mengimpor…" : "Impor soal"}</Button>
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
  const cats = categories.filter((c) => c.subject === subject);
  const total = cats.reduce((n, c) => n + c.count, 0);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="programId" value={programId} />
      <FormStatus state={state} />
      <Field label="Judul" name="title" placeholder="Kuis Numerik 1" errors={state?.errors?.title} required />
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
            className="h-12 rounded-xl border border-[#c9d2e3] bg-white px-3"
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
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Durasi (menit)"
          name="durationMinutes"
          inputMode="numeric"
          defaultValue="30"
          key={`d-${kind}`}
          errors={state?.errors?.durationMinutes}
        />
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
      <Button disabled={pending}>Buat</Button>
    </form>
  );
}

export function AssessmentSettingsForm({
  value,
  items,
}: {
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
        <Field
          label="Durasi (menit)"
          name="durationMinutes"
          inputMode="numeric"
          defaultValue={String(value.durationMinutes)}
          errors={state?.errors?.durationMinutes}
        />
        <Field
          label="Batas pengerjaan"
          name="maxAttempts"
          inputMode="numeric"
          defaultValue={String(value.maxAttempts)}
          hint="0 = boleh diulang"
          errors={state?.errors?.maxAttempts}
        />
      </div>
      <Check name="shuffle" label="Acak urutan soal untuk tiap siswa" defaultChecked={value.shuffle} />
      <Check name="showReview" label="Tampilkan kunci & pembahasan setelah selesai" defaultChecked={value.showReview} />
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
          hint="Maks. 4 MB. File hanya bisa dibuka siswa yang pertemuannya sudah terbuka."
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
