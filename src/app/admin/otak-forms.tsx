"use client";

import { useActionState } from "react";
import {
  addClassSlots,
  createClassGroup,
  createPackage,
  importSyllabus,
  updateClassStart,
  updateEnrollment,
} from "@/app/actions/otak";
import { Button, Field, FieldError, Notice } from "@/components/ui";
import type { FormState } from "@/lib/validation";

const selectCls = "h-12 rounded-xl border border-[#c9d2e3] bg-white px-3";

function Select({
  label,
  name,
  id,
  errors,
  children,
  defaultValue,
}: {
  label: string;
  name: string;
  id?: string;
  errors?: string[];
  children: React.ReactNode;
  defaultValue?: string;
}) {
  const fid = id ?? name;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fid} className="text-sm font-semibold">
        {label}
      </label>
      <select id={fid} name={name} defaultValue={defaultValue} className={selectCls}>
        {children}
      </select>
      <FieldError messages={errors} />
    </div>
  );
}

function Status({ state }: { state: FormState }) {
  if (!state?.message) return null;
  return (
    <Notice tone={state.ok ? "ok" : "danger"}>
      <span className="whitespace-pre-line">{state.message}</span>
    </Notice>
  );
}

export function PackageForm({ programId }: { programId: string }) {
  const [state, action, pending] = useActionState(createPackage, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="programId" value={programId} />
      <Status state={state} />
      <Field label="Nama paket" name="name" placeholder="Polri Online 6 bulan" errors={state?.errors?.name} required />
      <Select label="Jenis kelas" name="deliveryMode" defaultValue="ONLINE" errors={state?.errors?.deliveryMode}>
        <option value="ONLINE">Online (semua daerah)</option>
        <option value="HYBRID">Hybrid (Manado)</option>
        <option value="TATAP_MUKA">Tatap muka penuh</option>
      </Select>
      <Select label="Durasi" name="durationMonths" defaultValue="6" errors={state?.errors?.durationMonths}>
        <option value="1">1 bulan</option>
        <option value="3">3 bulan</option>
        <option value="6">6 bulan</option>
        <option value="12">12 bulan</option>
      </Select>
      <Field
        label="Harga (Rp, boleh kosong)"
        name="priceRupiah"
        inputMode="numeric"
        placeholder="2199000"
        errors={state?.errors?.priceRupiah}
      />
      <Field
        label="Harga promo (boleh kosong)"
        name="promoPriceRupiah"
        inputMode="numeric"
        placeholder="999000"
        errors={state?.errors?.promoPriceRupiah}
      />
      <Field label="Promo berlaku sampai" name="promoUntil" type="date" errors={state?.errors?.promoUntil} />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="intensive" className="mt-0.5 size-5 accent-brand-600" />
        <span>
          <strong>Paket padat</strong>: materi 2x lipat durasi paket (mis. 3 bulan berisi materi 6 bulan, 1 bulan
          belajar = 2 minggu, 2 pertemuan per jadwal).
        </span>
      </label>
      <Button disabled={pending}>Tambah paket</Button>
    </form>
  );
}

export function ClassForm({ programId }: { programId: string }) {
  const [state, action, pending] = useActionState(createClassGroup, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="programId" value={programId} />
      <Status state={state} />
      <Field label="Nama kelas" name="name" placeholder="Polri Angkatan Jan 2027" errors={state?.errors?.name} required />
      <Select label="Mode" name="mode" errors={state?.errors?.mode}>
        <option value="ANGKATAN">Angkatan (semua siswa mulai bersama)</option>
        <option value="MANDIRI">Mandiri (tiap siswa mulai kapan saja)</option>
      </Select>
      <Field
        label="Tanggal mulai kelas"
        name="startDate"
        type="date"
        hint="Wajib untuk angkatan. Untuk mandiri, tanggal mulai diisi per siswa."
        errors={state?.errors?.startDate}
      />
      <Field label="Kapasitas (boleh kosong)" name="capacity" inputMode="numeric" errors={state?.errors?.capacity} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="defaultSlots" defaultChecked className="size-5 accent-brand-600" />
        Isi pola mingguan bawaan (Akademik 6x, Psikotes 3x, Jasmani 3x)
      </label>
      <Button disabled={pending}>Tambah kelas</Button>
    </form>
  );
}

export function ClassStartForm({ classGroupId, startDate }: { classGroupId: string; startDate: string }) {
  const [state, action, pending] = useActionState(updateClassStart, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="classGroupId" value={classGroupId} />
      <Field label="Tanggal mulai kelas" name="startDate" type="date" defaultValue={startDate} errors={state?.errors?.startDate} />
      <Button variant="outline" disabled={pending} className="h-12 text-sm">
        Ubah tanggal
      </Button>
      <div className="basis-full">
        <Status state={state} />
      </div>
    </form>
  );
}

const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export function SlotForm({ classGroupId }: { classGroupId: string }) {
  const [state, action, pending] = useActionState(addClassSlots, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="classGroupId" value={classGroupId} />
      <Status state={state} />
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-semibold">Hari</legend>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d, i) => (
            <label key={d} className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-2 text-sm">
              <input type="checkbox" name="weekdays" value={i + 1} className="size-4 accent-brand-600" />
              {d}
            </label>
          ))}
        </div>
        <FieldError messages={state?.errors?.weekdays} />
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Jam mulai" name="startTime" type="time" defaultValue="08:00" errors={state?.errors?.startTime} required />
        <Field label="Jam selesai" name="endTime" type="time" defaultValue="10:00" errors={state?.errors?.endTime} required />
      </div>
      <Select label="Bidang" name="subject">
        <option value="AKADEMIK">Akademik</option>
        <option value="PSIKOTES">Psikotes</option>
        <option value="JASMANI">Jasmani & Renang</option>
        <option value="TAMBAHAN">Tambahan</option>
      </Select>
      <Select label="Berlaku untuk" name="level">
        <option value="">Semua tingkat</option>
        <option value="C">Kelas C saja (bulan 1)</option>
        <option value="A">Kelas A saja</option>
        <option value="B">Kelas B saja</option>
      </Select>
      <Field label="Ruang (boleh kosong)" name="room" placeholder="Ruang 1" />
      <Button disabled={pending}>Tambah slot</Button>
    </form>
  );
}

export function SyllabusImportForm({ programId, hasItems }: { programId: string; hasItems: boolean }) {
  const [state, action, pending] = useActionState(importSyllabus, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="programId" value={programId} />
      <Status state={state} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="file" className="text-sm font-semibold">
          File CSV silabus
        </label>
        <input id="file" name="file" type="file" accept=".csv,text/csv" className="text-sm" required />
        <FieldError messages={state?.errors?.file} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="confirm" className="size-5 accent-brand-600" />
        {hasItems ? "Saya paham silabus lama akan diganti seluruhnya" : "Simpan sebagai silabus program ini"}
      </label>
      <FieldError messages={state?.errors?.confirm} />
      <Button disabled={pending}>Impor silabus</Button>
    </form>
  );
}

type Option = { id: string; label: string };

export function EnrollmentForm({
  enrollmentId,
  packages,
  classes,
  value,
}: {
  enrollmentId: string;
  packages: Option[];
  classes: (Option & { mode: "ANGKATAN" | "MANDIRI" })[];
  value: { packageId: string; classGroupId: string; level: "C" | "A" | "B"; startDate: string };
}) {
  const [state, action, pending] = useActionState(updateEnrollment, undefined);
  const id = (n: string) => `${n}-${enrollmentId}`;
  return (
    <form action={action} className="grid gap-2 rounded-xl bg-surface p-3 md:grid-cols-5 md:items-end">
      <input type="hidden" name="enrollmentId" value={enrollmentId} />
      <Select label="Paket" name="packageId" id={id("pkg")} defaultValue={value.packageId} errors={state?.errors?.packageId}>
        <option value="">Belum dipilih</option>
        {packages.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </Select>
      <Select
        label="Kelas"
        name="classGroupId"
        id={id("cls")}
        defaultValue={value.classGroupId}
        errors={state?.errors?.classGroupId}
      >
        <option value="">Belum dipilih</option>
        {classes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </Select>
      <Field
        label="Mulai (khusus mandiri)"
        name="startDate"
        id={id("start")}
        type="date"
        defaultValue={value.startDate}
        errors={state?.errors?.startDate}
      />
      <Select label="Tingkat" name="level" id={id("lvl")} defaultValue={value.level}>
        <option value="C">Kelas C</option>
        <option value="A">Kelas A</option>
        <option value="B">Kelas B</option>
      </Select>
      <Button disabled={pending} className="h-12 text-sm">
        Simpan
      </Button>
      <div className="md:col-span-5">
        <Status state={state} />
      </div>
    </form>
  );
}
