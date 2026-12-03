"use client";

import Link from "next/link";
import { useActionState } from "react";
import { decideConsent } from "@/app/actions/consent";
import { Button, Card, Field, FieldError, Notice } from "@/components/ui";

export function ConsentForm({ token, hasAccount }: { token: string; hasAccount: boolean }) {
  const [state, action, pending] = useActionState(decideConsent, undefined);

  if (state?.ok) return <Notice tone="ok">{state.message}</Notice>;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      {state?.message && <Notice tone="danger">{state.message}</Notice>}
      <Card className="flex flex-col gap-3 text-sm leading-relaxed">
        <h2 className="text-xs font-bold tracking-wide text-muted">YANG ANDA SETUJUI</h2>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="consentProgram" className="mt-0.5 size-5 shrink-0 accent-brand-600" />
          Anak saya mengikuti program bimbingan di Mentor AI.
        </label>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="consentData" className="mt-0.5 size-5 shrink-0 accent-brand-600" />
          Rumah Binlat menyimpan nama, tanggal lahir, nomor HP, nilai, dan hasil tes jasmani anak untuk
          keperluan bimbingan saja.
        </label>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="consentPhoto" className="mt-0.5 size-5 shrink-0 accent-brand-600" />
          Foto anak boleh dipakai untuk promosi (boleh tidak dicentang).
        </label>
        <FieldError messages={state?.errors?.consent} />
        <Link href="/privasi" target="_blank" className="text-xs font-semibold text-brand-600 underline">
          Baca kebijakan privasi lengkap
        </Link>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-xs font-bold tracking-wide text-muted">AKUN WALI</h2>
        <p className="text-sm leading-relaxed text-muted">
          {hasAccount
            ? "Nomor HP Anda sudah punya akun wali. Masukkan kata sandinya untuk menyetujui."
            : "Buat kata sandi untuk akun wali. Dengan akun ini Anda bisa melihat jadwal dan nilai anak, dan menarik persetujuan kapan saja."}
        </p>
        <Field
          label={hasAccount ? "Kata sandi akun wali" : "Buat kata sandi"}
          name="password"
          type="password"
          autoComplete={hasAccount ? "current-password" : "new-password"}
          hint={hasAccount ? undefined : "Minimal 8 karakter, berisi huruf dan angka."}
          errors={state?.errors?.password}
        />
      </Card>
      <Button name="decision" value="setuju" disabled={pending}>
        {pending ? "Menyimpan…" : "Setujui dan aktifkan akun"}
      </Button>
      <Button name="decision" value="tolak" variant="danger" disabled={pending} formNoValidate>
        Tidak setuju
      </Button>
    </form>
  );
}
