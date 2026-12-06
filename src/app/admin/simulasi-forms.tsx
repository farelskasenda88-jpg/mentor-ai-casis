"use client";

// Formulir Simulasi Cepat dan Pengumuman (fitur dari aplikasi Mentor AI lama).

import { useActionState, useState } from "react";
import { createSimulasi, updateSimulasi } from "@/app/actions/simulasi";
import { createAnnouncement } from "@/app/actions/pengumuman";
import { Button, Field } from "@/components/ui";
import { Check, FormStatus, Select, selectCls } from "@/components/form-bits";

const SUBJECT_OPTIONS = [
  ["AKADEMIK", "Akademik"],
  ["PSIKOTES", "Psikotes"],
  ["JASMANI", "Jasmani & Renang"],
  ["TAMBAHAN", "Tambahan"],
] as const;

type Cat = { subject: string; category: string; count: number };

export function SimulasiForm({ programId, categories }: { programId: string; categories: Cat[] }) {
  const [state, action, pending] = useActionState(createSimulasi, undefined);
  const [subject, setSubject] = useState("PSIKOTES");
  const cats = categories.filter((c) => c.subject === subject);
  const total = cats.reduce((n, c) => n + c.count, 0);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="programId" value={programId} />
      <FormStatus state={state} />
      <Field id="sim-title" label="Judul" name="title" placeholder="Simulasi Kecerdasan" errors={state?.errors?.title} required />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="sim-subject" className="text-sm font-semibold">
          Bidang
        </label>
        <select
          id="sim-subject"
          name="subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className={selectCls}
        >
          {SUBJECT_OPTIONS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <Select id="sim-cat" label="Kategori soal" name="drawCategory" defaultValue="" key={`c-${subject}`}>
        <option value="">Semua kategori ({total} soal aktif)</option>
        {cats.map((c) => (
          <option key={c.category} value={c.category}>
            {c.category} ({c.count})
          </option>
        ))}
      </Select>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Soal tiap latihan" name="drawCount" inputMode="numeric" defaultValue="10" errors={state?.errors?.drawCount} />
        <Field label="Waktu (menit)" name="durationMinutes" inputMode="numeric" defaultValue="10" errors={state?.errors?.durationMinutes} />
      </div>
      <Check name="showReview" label="Tampilkan kunci & pembahasan setelah selesai" defaultChecked />
      <Button disabled={pending}>Buat simulasi</Button>
    </form>
  );
}

export function SimulasiSettingsForm({
  value,
  categories,
}: {
  value: { id: string; title: string; subject: string; drawCategory: string; drawCount: number; durationMinutes: number; showReview: boolean };
  categories: Cat[];
}) {
  const [state, action, pending] = useActionState(updateSimulasi, undefined);
  const cats = categories.filter((c) => c.subject === value.subject);
  const k = value.id;
  return (
    <form action={action} className="flex flex-col gap-2.5">
      <input type="hidden" name="id" value={value.id} />
      <FormStatus state={state} />
      <Field id={`t-${k}`} label="Judul" name="title" defaultValue={value.title} errors={state?.errors?.title} />
      <Select id={`c-${k}`} label="Kategori soal" name="drawCategory" defaultValue={value.drawCategory}>
        <option value="">Semua kategori</option>
        {cats.map((c) => (
          <option key={c.category} value={c.category}>
            {c.category} ({c.count})
          </option>
        ))}
        {value.drawCategory && !cats.some((c) => c.category === value.drawCategory) && (
          <option value={value.drawCategory}>{value.drawCategory} (0)</option>
        )}
      </Select>
      <div className="grid grid-cols-2 gap-3">
        <Field
          id={`n-${k}`}
          label="Soal tiap latihan"
          name="drawCount"
          inputMode="numeric"
          defaultValue={String(value.drawCount)}
          errors={state?.errors?.drawCount}
        />
        <Field
          id={`d-${k}`}
          label="Waktu (menit)"
          name="durationMinutes"
          inputMode="numeric"
          defaultValue={String(value.durationMinutes)}
          errors={state?.errors?.durationMinutes}
        />
      </div>
      <Check name="showReview" label="Tampilkan kunci & pembahasan" defaultChecked={value.showReview} />
      <Button disabled={pending} variant="outline">
        Simpan
      </Button>
    </form>
  );
}

export function AnnouncementForm({ programs }: { programs: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createAnnouncement, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormStatus state={state} />
      <Field label="Judul" name="title" placeholder="Pendaftaran Polri 2027 sudah dibuka" errors={state?.errors?.title} required />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="body" className="text-sm font-semibold">
          Isi pengumuman
        </label>
        <textarea
          id="body"
          name="body"
          rows={7}
          required
          maxLength={5000}
          className="rounded-xl border border-[#c9d2e3] bg-white px-3 py-2.5 text-[15px] leading-relaxed"
          placeholder="Tulis isi pengumuman. Baris baru ikut tampil."
        />
        {state?.errors?.body && <span className="text-sm text-danger-600">{state.errors.body[0]}</span>}
      </div>
      <Field
        label="Tautan (boleh kosong)"
        name="url"
        placeholder="https://penerimaan.polri.go.id"
        hint="Mis. situs resmi, Google Drive, atau grup WhatsApp angkatan."
        errors={state?.errors?.url}
      />
      <Select label="Untuk siswa program" name="programId" defaultValue="">
        <option value="">Semua program</option>
        {programs.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </Select>
      <Check name="pinned" label="Penting (tampil paling atas, terbuka otomatis)" />
      <Button disabled={pending}>Terbitkan</Button>
    </form>
  );
}
