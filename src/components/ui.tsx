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
  tone?: "light" | "dark" | "binlat";
};

export function Field({ label, name, errors, hint, tone = "light", className, ...rest }: FieldProps) {
  const id = rest.id ?? name;
  const input = {
    dark: "border-navy-600 bg-navy-800 text-white placeholder:text-[#8a96ad] focus:border-gold-400",
    binlat: "border-2 border-rb-black bg-white text-rb-black placeholder:text-[#8a8a8a] focus:border-rb-red focus:shadow-[4px_4px_0_var(--color-rb-yellow)]",
    light: "border-[#c9d2e3] bg-white text-ink placeholder:text-[#8a96ad] focus:border-brand-600",
  }[tone];
  const onDark = tone === "dark";
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={`text-sm font-semibold ${onDark ? "text-[#e8e8e8]" : ""}`}>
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
        <p className={`text-xs ${onDark ? "text-[#9a9a9a]" : "text-muted"}`}>{hint}</p>
      )}
      <FieldError messages={errors} />
    </div>
  );
}

export function Button({
  variant = "primary",
  className,
  ...rest
}: ComponentProps<"button"> & { variant?: "primary" | "gold" | "binlat" | "outline" | "danger" }) {
  const styles = {
    primary: "bg-brand-600 text-white hover:bg-[#164286]",
    gold: "bg-gold-400 text-navy-900 hover:bg-gold-300",
    // Merah Rumah Binlat dengan bayangan kuning, seperti gaya postingan Instagram Rumah Binlat.
    binlat: "bg-rb-red text-white shadow-[4px_4px_0_var(--color-rb-yellow)] hover:bg-rb-red-700",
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

/**
 * Warna pembeda kotak (kartu) di panel admin dan guru, supaya bagian yang berbeda
 * mudah dikenali dan diingat. Setiap warna punya arti yang sama di semua halaman:
 * - isi      (kuning): formulir untuk mengisi / menambah / mengimpor data
 * - daftar   (biru):   daftar data yang sudah ada (paket, kelas, soal, siswa)
 * - penting  (merah):  perlu tindakan segera (persetujuan, paket hampir habis, essay)
 * - langsung (hijau):  keadaan saat ini (sedang online, sedang mengerjakan)
 * - nilai    (ungu):   nilai, peringkat, penempatan
 * - riwayat  (hitam):  riwayat aktivitas & pengaturan akun
 * Kartu mendapat garis warna tebal di atas, dan judulnya (h2) diberi kotak kecil berwarna sama.
 */
export const TONE = {
  isi: {
    card: "border-t-[6px] border-t-rb-yellow bg-[#fffbeb]!",
    title: "[&_h2]:text-[#7a4f00] [&_h2]:before:bg-rb-yellow",
    dot: "bg-rb-yellow",
    text: "text-[#7a4f00]",
  },
  daftar: {
    card: "border-t-[6px] border-t-rb-blue",
    title: "[&_h2]:text-rb-blue [&_h2]:before:bg-rb-blue",
    dot: "bg-rb-blue",
    text: "text-rb-blue",
  },
  penting: {
    card: "border-t-[6px] border-t-rb-red",
    title: "[&_h2]:text-rb-red [&_h2]:before:bg-rb-red",
    dot: "bg-rb-red",
    text: "text-rb-red",
  },
  langsung: {
    card: "border-t-[6px] border-t-ok-700",
    title: "[&_h2]:text-ok-700 [&_h2]:before:bg-ok-700",
    dot: "bg-ok-700",
    text: "text-ok-700",
  },
  nilai: {
    card: "border-t-[6px] border-t-grape-600",
    title: "[&_h2]:text-grape-600 [&_h2]:before:bg-grape-600",
    dot: "bg-grape-600",
    text: "text-grape-600",
  },
  riwayat: {
    card: "border-t-[6px] border-t-rb-black",
    title: "[&_h2]:text-rb-black [&_h2]:before:bg-rb-black",
    dot: "bg-rb-black",
    text: "text-rb-black",
  },
} as const;

export type Tone = keyof typeof TONE;

const TITLE_MARK =
  "[&_h2]:before:mr-2 [&_h2]:before:inline-block [&_h2]:before:size-3 [&_h2]:before:rounded-[3px] [&_h2]:before:align-[-1px] [&_h2]:before:content-['']";

// Kotak angka ringkasan diberi warna berbeda-beda agar mudah dibedakan sekilas.
export const KPI_COLOR = [
  "border-l-rb-blue [&_strong]:text-rb-blue",
  "border-l-rb-red [&_strong]:text-rb-red",
  "border-l-ok-700 [&_strong]:text-ok-700",
  "border-l-rb-yellow [&_strong]:text-[#7a4f00]",
  "border-l-grape-600 [&_strong]:text-grape-600",
  "border-l-rb-black [&_strong]:text-rb-black",
];

/** Kelas warna untuk kotak yang bukan <Card> (mis. tabel dengan judul). */
export function toneCls(tone?: Tone) {
  return tone ? `${TONE[tone].card} ${TONE[tone].title} ${TITLE_MARK}` : "";
}

export function Card({ children, className, tone }: { children: ReactNode; className?: string; tone?: Tone }) {
  return (
    <div className={`rounded-2xl border border-line bg-white p-4 ${toneCls(tone)} ${className ?? ""}`}>{children}</div>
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
