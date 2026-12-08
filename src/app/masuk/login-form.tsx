"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login } from "@/app/actions/auth";
import { Button, Field, Notice } from "@/components/ui";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.message && <Notice tone="danger">{state.message}</Notice>}
      <Field
        tone="binlat"
        label="Nomor HP atau email"
        name="identifier"
        autoComplete="username"
        inputMode="email"
        placeholder="0812 xxxx xxxx"
        errors={state?.errors?.identifier}
        required
      />
      <Field
        tone="binlat"
        label="Kata sandi"
        name="password"
        type="password"
        autoComplete="current-password"
        errors={state?.errors?.password}
        required
      />
      <Link href="/lupa-sandi" className="-mt-1 self-end text-sm font-semibold text-rb-yellow underline">
        Lupa kata sandi?
      </Link>
      <Button variant="binlat" disabled={pending} className="font-extrabold">
        {pending ? "Memeriksa…" : "Masuk"}
      </Button>
    </form>
  );
}
