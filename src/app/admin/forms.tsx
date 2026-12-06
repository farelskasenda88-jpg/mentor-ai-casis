"use client";

import { useActionState, useState } from "react";
import { createStaff, recordManualConsent, setStaffStatus, updateStaffPhone } from "@/app/actions/admin";
import { Button, Field, FieldError, Notice } from "@/components/ui";

/** Orang tua dihubungi lewat WhatsApp; setelah membalas setuju, admin mencatatnya di sini. */
export function ManualConsentForm({ linkId, waUrl }: { linkId: string; waUrl: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(recordManualConsent, undefined);
  if (state?.ok) return <Notice tone="ok">{state.message}</Notice>;
  if (!open)
    return (
      <div className="flex flex-wrap gap-2">
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-10 items-center rounded-xl bg-[#1f9d55] px-3 text-sm font-semibold text-white"
        >
          1. Tanya orang tua lewat WhatsApp
        </a>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-10 items-center rounded-xl border border-brand-600 px-3 text-sm font-semibold text-brand-600"
        >
          2. Orang tua sudah setuju
        </button>
      </div>
    );
  return (
    <form action={action} className="flex flex-col gap-2 rounded-xl bg-surface p-3">
      <input type="hidden" name="linkId" value={linkId} />
      {state?.message && <Notice tone="danger">{state.message}</Notice>}
      <Field
        label="Catatan bukti (boleh dikosongkan)"
        name="note"
        placeholder="Orang tua menyetujui lewat WhatsApp"
        hint="Tanggal dan nama admin yang mencatat tersimpan otomatis. Simpan juga tangkapan layar balasan WA."
        errors={state?.errors?.note}
      />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="consentPhoto" className="size-5 accent-brand-600" />
        Orang tua juga mengizinkan foto untuk promosi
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

export function StaffForm({ canCreateAdmin }: { canCreateAdmin: boolean }) {
  const [state, action, pending] = useActionState(createStaff, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      {state?.message && <Notice tone={state.ok ? "ok" : "danger"}>{state.message}</Notice>}
      {state?.url && (
        <div className="flex flex-col gap-2 rounded-xl bg-surface p-3 text-sm">
          <input readOnly value={state.url} className="h-10 rounded-lg border border-line bg-white px-2 text-xs" />
          {state.waUrl && (
            <a
              href={state.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 w-fit items-center rounded-xl bg-[#1f9d55] px-3 font-semibold text-white"
            >
              Kirim tautan lewat WhatsApp
            </a>
          )}
        </div>
      )}
      <Field label="Nama" name="name" errors={state?.errors?.name} required />
      <Field label="Nomor HP" name="phone" type="tel" errors={state?.errors?.phone} required />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="role" className="text-sm font-semibold">
          Peran
        </label>
        <select id="role" name="role" className="h-12 rounded-xl border border-[#c9d2e3] bg-white px-3">
          <option value="PELATIH">Guru</option>
          {canCreateAdmin && <option value="ADMIN">Admin operasional</option>}
        </select>
        <FieldError messages={state?.errors?.role} />
      </div>
      <p className="text-xs text-muted">
        Tidak perlu menentukan kata sandi. Setelah akun dibuat, kirim tautan &quot;atur sandi&quot; ke WhatsApp-nya
        supaya ia membuat sandinya sendiri.
      </p>
      <Button disabled={pending}>Buat akun</Button>
    </form>
  );
}

type StaffRowProps = {
  id: string;
  name: string;
  phoneLabel: string;
  roleLabel: string;
  active: boolean;
  isSelf: boolean;
  /** Boleh mengubah akun ini (aturan di lib/peran.ts). */
  canManage: boolean;
  /** Super Admin tidak bisa dinonaktifkan. */
  canToggle: boolean;
};

/** Satu baris akun pelatih/admin: ganti nomor HP dan nonaktifkan/aktifkan. */
export function StaffRow({ id, name, phoneLabel, roleLabel, active, isSelf, canManage, canToggle }: StaffRowProps) {
  const [editing, setEditing] = useState(false);
  const [phoneState, phoneAction, phonePending] = useActionState(updateStaffPhone, undefined);
  const [statusState, statusAction, statusPending] = useActionState(setStaffStatus, undefined);
  const showPhoneForm = editing && !phoneState?.ok;

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="flex flex-col">
          <strong>
            {name}
            {isSelf && <span className="font-normal text-muted"> (Anda)</span>}
          </strong>
          <span className="text-muted">
            {phoneLabel} · {roleLabel}
          </span>
        </span>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-bold ${
            active ? "bg-ok-50 text-ok-700" : "bg-danger-50 text-danger-600"
          }`}
        >
          {active ? "Aktif" : "Nonaktif"}
        </span>
      </div>

      {phoneState?.ok && <Notice tone="ok">{phoneState.message}</Notice>}
      {statusState?.message && <Notice tone={statusState.ok ? "ok" : "danger"}>{statusState.message}</Notice>}

      {showPhoneForm ? (
        <form action={phoneAction} className="flex flex-col gap-2 rounded-xl bg-surface p-3">
          <input type="hidden" name="userId" value={id} />
          {phoneState?.message && <Notice tone="danger">{phoneState.message}</Notice>}
          <Field
            label="Nomor HP baru"
            name="phone"
            id={`phone-${id}`}
            type="tel"
            placeholder="0812 3456 7890"
            hint={isSelf ? "Kata sandi tetap sama. Setelah ini, masuk dengan nomor baru." : "Kata sandi akun ini tetap sama."}
            errors={phoneState?.errors?.phone}
            required
          />
          <div className="flex gap-2">
            <Button disabled={phonePending} className="h-11 text-sm">
              Simpan nomor
            </Button>
            <Button type="button" variant="outline" className="h-11 text-sm" onClick={() => setEditing(false)}>
              Batal
            </Button>
          </div>
        </form>
      ) : !canManage ? null : (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="w-fit text-sm font-semibold text-brand-600 underline"
          >
            Ganti nomor HP
          </button>
          {!isSelf && canToggle && (
            <form
              action={statusAction}
              onSubmit={(e) => {
                const msg = active
                  ? `Nonaktifkan akun ${name}? Orang ini tidak akan bisa masuk sampai diaktifkan kembali.`
                  : `Aktifkan kembali akun ${name}?`;
                if (!window.confirm(msg)) e.preventDefault();
              }}
            >
              <input type="hidden" name="userId" value={id} />
              <input type="hidden" name="action" value={active ? "nonaktifkan" : "aktifkan"} />
              <button
                disabled={statusPending}
                className={`text-sm font-semibold underline disabled:opacity-60 ${
                  active ? "text-danger-600" : "text-ok-700"
                }`}
              >
                {active ? "Nonaktifkan" : "Aktifkan kembali"}
              </button>
            </form>
          )}
        </div>
      )}
    </li>
  );
}
