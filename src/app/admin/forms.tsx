"use client";

import { useActionState, useState } from "react";
import { createStaff, recordManualConsent } from "@/app/actions/admin";
import { Button, Field, FieldError, Notice } from "@/components/ui";

export function ManualConsentForm({ linkId }: { linkId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(recordManualConsent, undefined);
  if (state?.ok) return <Notice tone="ok">{state.message}</Notice>;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="w-fit text-sm font-semibold text-brand-600 underline">
        Catat persetujuan tertulis / tatap muka
      </button>
    );
  return (
    <form action={action} className="flex flex-col gap-2 rounded-xl bg-surface p-3">
      <input type="hidden" name="linkId" value={linkId} />
      {state?.message && <Notice tone="danger">{state.message}</Notice>}
      <Field
        label="Bukti persetujuan"
        name="note"
        placeholder="Formulir bertanda tangan wali, 3 Des 2026, disimpan di map siswa"
        errors={state?.errors?.note}
        required
      />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="consentPhoto" className="size-5 accent-brand-600" />
        Wali mengizinkan foto untuk promosi
      </label>
      <FieldError messages={state?.errors?.linkId} />
      <div className="flex gap-2">
        <Button disabled={pending} className="h-11 text-sm">
          Simpan dan aktifkan
        </Button>
        <Button type="button" variant="outline" className="h-11 text-sm" onClick={() => setOpen(false)}>
          Batal
        </Button>
      </div>
    </form>
  );
}

export function StaffForm() {
  const [state, action, pending] = useActionState(createStaff, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      {state?.message && <Notice tone={state.ok ? "ok" : "danger"}>{state.message}</Notice>}
      <Field label="Nama" name="name" errors={state?.errors?.name} required />
      <Field label="Nomor HP" name="phone" type="tel" errors={state?.errors?.phone} required />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="role" className="text-sm font-semibold">
          Peran
        </label>
        <select id="role" name="role" className="h-12 rounded-xl border border-[#c9d2e3] bg-white px-3">
          <option value="PELATIH">Pelatih</option>
          <option value="ADMIN">Admin</option>
        </select>
      </div>
      <Field
        label="Kata sandi awal"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="Berikan langsung ke orangnya; minta diganti setelah fitur ganti sandi tersedia."
        errors={state?.errors?.password}
        required
      />
      <Button disabled={pending}>Buat akun</Button>
    </form>
  );
}
