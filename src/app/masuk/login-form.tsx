"use client";

import { useActionState } from "react";
import { login } from "@/app/actions/auth";
import { Button, Field, Notice } from "@/components/ui";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.message && <Notice tone="danger">{state.message}</Notice>}
      <Field
        tone="dark"
        label="Nomor HP atau email"
        name="identifier"
        autoComplete="username"
        inputMode="email"
        placeholder="0812 xxxx xxxx"
        errors={state?.errors?.identifier}
        required
      />
      <Field
        tone="dark"
        label="Kata sandi"
        name="password"
        type="password"
        autoComplete="current-password"
        errors={state?.errors?.password}
        required
      />
      <p className="-mt-1 text-right text-xs text-[#8a96ad]">Lupa kata sandi? Hubungi admin Rumah Binlat.</p>
      <Button variant="gold" disabled={pending} className="font-extrabold">
        {pending ? "Memeriksa…" : "Masuk"}
      </Button>
    </form>
  );
}
