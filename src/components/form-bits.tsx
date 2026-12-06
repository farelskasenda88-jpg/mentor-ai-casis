"use client";

import type { ReactNode } from "react";
import { FieldError, Notice } from "./ui";
import type { FormState } from "@/lib/validation";

export const selectCls = "h-12 rounded-xl border border-[#c9d2e3] bg-white px-3";

export function Select({
  label,
  name,
  id,
  errors,
  children,
  defaultValue,
  hint,
}: {
  label: string;
  name: string;
  id?: string;
  errors?: string[];
  children: ReactNode;
  defaultValue?: string;
  hint?: string;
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
      {hint && !errors?.length && <p className="text-xs text-muted">{hint}</p>}
      <FieldError messages={errors} />
    </div>
  );
}

export function FormStatus({ state }: { state: FormState }) {
  if (!state?.message) return null;
  return (
    <Notice tone={state.ok ? "ok" : "danger"}>
      <span className="whitespace-pre-line">{state.message}</span>
    </Notice>
  );
}

export function FileField({
  label,
  name,
  accept,
  multiple,
  hint,
  errors,
  required,
}: {
  label: string;
  name: string;
  accept: string;
  multiple?: boolean;
  hint?: string;
  errors?: string[];
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type="file"
        accept={accept}
        multiple={multiple}
        required={required}
        className="rounded-xl border border-[#c9d2e3] bg-white p-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:font-semibold file:text-brand-600"
      />
      {hint && !errors?.length && <p className="text-xs text-muted">{hint}</p>}
      <FieldError messages={errors} />
    </div>
  );
}

export function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-5 accent-brand-600" />
      {label}
    </label>
  );
}
