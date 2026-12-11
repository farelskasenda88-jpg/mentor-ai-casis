"use client";

import { useActionState } from "react";
import { changePassword, createResetLink, requestResetByEmail, resetPassword } from "@/app/actions/sandi";
import { Button, Field, Notice } from "@/components/ui";

/** Form sandi baru dari tautan atur ulang. */
export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      {state?.message && <Notice tone="danger">{state.message}</Notice>}
      <Field
        label="Kata sandi baru"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="Minimal 8 karakter, berisi huruf dan angka."
        errors={state?.errors?.password}
        required
      />
      <Field
        label="Ulangi kata sandi baru"
        name="confirm"
        type="password"
        autoComplete="new-password"
        errors={state?.errors?.confirm}
        required
      />
      <Button disabled={pending}>{pending ? "Menyimpan…" : "Simpan kata sandi baru"}</Button>
    </form>
  );
}

/** Halaman lupa sandi: siswa mengetik email, tautan terkirim otomatis. */
export function EmailResetForm() {
  const [state, action, pending] = useActionState(requestResetByEmail, undefined);
  if (state?.ok) return <Notice tone="ok">{state.message}</Notice>;
  return (
    <form action={action} className="flex flex-col gap-3">
      {state?.message && <Notice tone="danger">{state.message}</Notice>}
      <Field
        label="Email akun Anda"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="nama@gmail.com"
        hint="Email yang Anda isi saat mendaftar."
        errors={state?.errors?.email}
        required
      />
      <Button disabled={pending}>{pending ? "Mengirim…" : "Kirim tautan ke email saya"}</Button>
    </form>
  );
}

/** Ganti sandi untuk pengguna yang sudah masuk. */
export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, undefined);
  if (state?.ok) return <Notice tone="ok">{state.message}</Notice>;
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.message && <Notice tone="danger">{state.message}</Notice>}
      <Field
        label="Kata sandi lama"
        name="current"
        type="password"
        autoComplete="current-password"
        errors={state?.errors?.current}
        required
      />
      <Field
        label="Kata sandi baru"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="Minimal 8 karakter, berisi huruf dan angka."
        errors={state?.errors?.password}
        required
      />
      <Field
        label="Ulangi kata sandi baru"
        name="confirm"
        type="password"
        autoComplete="new-password"
        errors={state?.errors?.confirm}
        required
      />
      <Button disabled={pending}>{pending ? "Menyimpan…" : "Ganti kata sandi"}</Button>
    </form>
  );
}

/** Admin: buat tautan atur ulang sandi untuk akun lain. */
export function ResetLinkForm() {
  const [state, action, pending] = useActionState(createResetLink, undefined);
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-3">
        {state?.message && !state.ok && <Notice tone="danger">{state.message}</Notice>}
        <Field
          label="Nomor HP atau email akun yang lupa sandi"
          name="phone"
          id="reset-phone"
          type="text"
          autoComplete="off"
          placeholder="0812 3456 7890 atau nama@gmail.com"
          hint="Bisa akun siswa, wali, guru, atau admin lain. Pastikan yang meminta memang pemilik nomor/email ini."
          errors={state?.errors?.phone}
          required
        />
        <Button disabled={pending} className="w-fit">
          {pending ? "Membuat…" : "Buat tautan atur ulang"}
        </Button>
      </form>
      {state?.ok && state.url && (
        <div className="flex flex-col gap-2 rounded-xl bg-surface p-3 text-sm">
          <Notice tone="ok">
            {state.message} Untuk: <strong>{state.who}</strong>
          </Notice>
          <input
            readOnly
            value={state.url}
            onFocus={(e) => e.currentTarget.select()}
            className="h-11 rounded-xl border border-[#c9d2e3] bg-white px-3 text-xs"
            aria-label="Tautan atur ulang sandi"
          />
          <div className="flex flex-wrap gap-2">
            <a
              href={state.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 items-center rounded-xl bg-[#1f9d55] px-4 font-bold text-white"
            >
              Kirim lewat WhatsApp
            </a>
            {state.mailUrl && (
              <a
                href={state.mailUrl}
                className="flex h-11 items-center rounded-xl bg-brand-600 px-4 font-bold text-white"
              >
                Kirim lewat email
              </a>
            )}
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(state.url ?? "")}
              className="flex h-11 items-center rounded-xl border border-[#c9d2e3] bg-white px-4 font-semibold"
            >
              Salin tautan
            </button>
          </div>
          <p className="text-xs text-muted">Kirim hanya ke nomor/email pemilik akun yang tercatat.{" "}
            {!state.mailUrl && "Akun ini tidak mencantumkan email, jadi kirim lewat WhatsApp. "}Tautan lama untuk akun ini otomatis tidak berlaku.</p>
        </div>
      )}
    </div>
  );
}
