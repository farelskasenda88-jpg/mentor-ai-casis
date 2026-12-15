"use client";

import { useActionState, useState } from "react";
import { createProgram } from "@/app/actions/otak";
import { Button, Field } from "@/components/ui";

/** Tombol "+ Tambah program" di Panel admin; formulirnya terbuka saat diklik. */
export function ProgramBaruForm() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createProgram, undefined);
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white"
      >
        + Tambah program
      </button>
    );
  return (
    <form action={action} className="flex w-full flex-col gap-3 rounded-xl bg-surface p-3">
      <Field label="Nama program" name="name" placeholder="mis. Kelas Dinas Pendidikan 2027" errors={state?.errors?.name} required />
      <Field
        label="Keterangan singkat (boleh dikosongkan)"
        name="description"
        placeholder="mis. Persiapan seleksi SMA Taruna untuk siswa SMP binaan Dinas"
        errors={state?.errors?.description}
      />
      <p className="text-xs text-muted">
        Program baru masih <strong>tertutup</strong> (belum tampil di halaman daftar). Setelah dibuat, atur paket, kelas, dan
        silabusnya, lalu klik &quot;Buka pendaftaran&quot;.
      </p>
      <div className="flex gap-2">
        <Button disabled={pending} className="h-10 text-sm">
          {pending ? "Menyimpan…" : "Buat program"}
        </Button>
        <Button type="button" variant="outline" className="h-10 text-sm" onClick={() => setOpen(false)}>
          Batal
        </Button>
      </div>
    </form>
  );
}
