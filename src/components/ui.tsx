import Image from "next/image";
import type { ComponentProps, ReactNode } from "react";
import { PasswordInput } from "./password-input";

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Image
      src="/logo.jpg"
      alt="Logo Mentor AI Casis Rumah Binlat"
      width={size}
      height={size}
      className="rounded-full"
      priority
    />
  );
}

export function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return (
    <p className="text-sm font-medium text-danger-600" role="alert">
      {messages[0]}
    </p>
  );
}

type FieldProps = ComponentProps<"input"> & {
  label: string;
  name: string;
  errors?: string[];
  hint?: string;
  tone?: "light" | "dark";
};

export function Field({ label, name, errors, hint, tone = "light", className, ...rest }: FieldProps) {
  const id = rest.id ?? name;
  const input =
    tone === "dark"
      ? "border-navy-600 bg-navy-800 text-white placeholder:text-[#8a96ad] focus:border-gold-400"
      : "border-[#c9d2e3] bg-white text-ink placeholder:text-[#8a96ad] focus:border-brand-600";
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={`text-sm font-semibold ${tone === "dark" ? "text-[#dce3f0]" : ""}`}>
        {label}
      </label>
      {rest.type === "password" ? (
        <PasswordInput
          id={id}
          name={name}
          tone={tone}
          aria-invalid={errors?.length ? true : undefined}
          className={`h-12 rounded-xl border px-3.5 text-base outline-none transition ${input} ${className ?? ""}`}
          {...withoutType(rest)}
        />
      ) : (
        <input
          id={id}
          name={name}
          aria-invalid={errors?.length ? true : undefined}
          className={`h-12 rounded-xl border px-3.5 text-base outline-none transition ${input} ${className ?? ""}`}
          {...rest}
        />
      )}
      {hint && !errors?.length && (
        <p className={`text-xs ${tone === "dark" ? "text-[#8a96ad]" : "text-muted"}`}>{hint}</p>
      )}
      <FieldError messages={errors} />
    </div>
  );
}

export function Button({
  variant = "primary",
  className,
  ...rest
}: ComponentProps<"button"> & { variant?: "primary" | "gold" | "outline" | "danger" }) {
  const styles = {
    primary: "bg-brand-600 text-white hover:bg-[#164286]",
    gold: "bg-gold-400 text-navy-900 hover:bg-gold-300",
    outline: "border border-[#c9d2e3] bg-white text-ink hover:bg-surface",
    danger: "border border-danger-600 bg-white text-danger-600 hover:bg-danger-50",
  }[variant];
  return (
    <button
      className={`flex h-12 items-center justify-center rounded-xl px-5 text-base font-bold transition disabled:opacity-60 ${styles} ${className ?? ""}`}
      {...rest}
    />
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-line bg-white p-4 ${className ?? ""}`}>{children}</div>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "ok" | "warn" | "danger";
  children: ReactNode;
}) {
  const styles = {
    info: "border-[#c7d8f3] bg-brand-50 text-navy-900",
    ok: "border-[#b7e2c7] bg-ok-50 text-ok-700",
    warn: "border-[#f2d27a] bg-warn-50 text-warn-800",
    danger: "border-[#f3b8c1] bg-danger-50 text-danger-600",
  }[tone];
  return <div className={`rounded-xl border px-3.5 py-3 text-sm leading-relaxed ${styles}`}>{children}</div>;
}

function withoutType(props: ComponentProps<"input">) {
  const { type: _type, ...rest } = props;
  void _type;
  return rest;
}
