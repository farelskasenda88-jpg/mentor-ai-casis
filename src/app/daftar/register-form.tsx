"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { register } from "@/app/actions/auth";
import { Button, Card, Field, FieldError, Notice } from "@/components/ui";
import { DateSelect } from "@/components/date-select";

const THIS_YEAR = new Date().getFullYear();

type Program = { id: string; name: string; description: string | null };

/** Perkiraan usia di peramban, hanya untuk menampilkan isian wali. Server tetap memeriksa ulang. */
function estimateAge(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const now = new Date();
  let age = now.getFullYear() - Number(m[1]);
  const mo = now.getMonth() + 1;
  if (mo < Number(m[2]) || (mo === Number(m[2]) && now.getDate() < Number(m[3]))) age -= 1;
  return age;
}

export function RegisterForm({ programs }: { programs: Program[] }) {
  const [state, action, pending] = useActionState(register, undefined);
  const [birthDate, setBirthDate] = useState("");
  const age = estimateAge(birthDate);
  const minor = age !== null && age < 18;
  const e = state?.errors;

  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.message && <Notice tone="danger">{state.message}</Notice>}

      <Card className="flex flex-col gap-4">
        <h2 className="text-sm font-bold tracking-wide text-muted">DATA SISWA</h2>
        <Field label="Nama lengkap" name="name" autoComplete="name" errors={e?.name} required />
        <Field
          label="Nomor HP (WhatsApp)"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0812 xxxx xxxx"
          hint="Dipakai untuk masuk ke Mentor AI."
          errors={e?.phone}
          required
        />
        <Field
          label="Email (boleh dikosongkan)"
          name="email"
          type="email"
          autoComplete="email"
          errors={e?.email}
        />
        <DateSelect
          label="Tanggal lahir"
          name="birthDate"
          onChange={setBirthDate}
          errors={e?.birthDate}
          fromYear={THIS_YEAR - 60}
          toYear={THIS_YEAR - 10}
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="programId" className="text-sm font-semibold">
            Program yang diikuti
          </label>
          <select
            id="programId"
            name="programId"
            required
            defaultValue=""
            className="h-12 rounded-xl border border-[#c9d2e3] bg-white px-3 text-base outline-none focus:border-brand-600"
          >
            <option value="" disabled>
              Pilih program
            </option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <FieldError messages={e?.programId} />
        </div>
        <Field
          label="Kata sandi"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="Minimal 8 karakter, berisi huruf dan angka."
          errors={e?.password}
          required
        />
      </Card>

      {minor && (
        <Card className="flex flex-col gap-4 border-[#f2d27a]">
          <h2 className="text-sm font-bold tracking-wide text-muted">DATA ORANG TUA / WALI</h2>
          <Notice tone="warn">
            Usia Anda di bawah 18 tahun. Tim Rumah Binlat akan menghubungi orang tua atau wali lewat WhatsApp
            untuk meminta persetujuan. Akun aktif setelah mereka setuju.
          </Notice>
          <Field label="Nama orang tua / wali" name="guardianName" errors={e?.guardianName} required />
          <Field
            label="Nomor HP orang tua / wali"
            name="guardianPhone"
            type="tel"
            inputMode="tel"
            placeholder="0812 xxxx xxxx"
            errors={e?.guardianPhone}
            required
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="guardianRelationship" className="text-sm font-semibold">
              Hubungan
            </label>
            <select
              id="guardianRelationship"
              name="guardianRelationship"
              defaultValue="Orang tua"
              className="h-12 rounded-xl border border-[#c9d2e3] bg-white px-3 text-base"
            >
              <option>Orang tua</option>
              <option>Wali</option>
              <option>Kakak / keluarga</option>
            </select>
          </div>
        </Card>
      )}

      <label className="flex items-start gap-3 text-sm leading-relaxed">
        <input type="checkbox" name="agree" required className="mt-0.5 size-5 shrink-0 accent-brand-600" />
        <span>
          Saya sudah membaca dan menyetujui{" "}
          <Link href="/privasi" target="_blank" className="font-semibold text-brand-600 underline">
            kebijakan privasi
          </Link>{" "}
          Mentor AI.
        </span>
      </label>
      <FieldError messages={e?.agree} />

      <Button disabled={pending}>{pending ? "Menyimpan…" : "Daftar"}</Button>
    </form>
  );
}
