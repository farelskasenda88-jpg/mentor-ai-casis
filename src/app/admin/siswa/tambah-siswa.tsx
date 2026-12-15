"use client";

import { useActionState, useState } from "react";
import { addStudent, importStudents, type AddStudentsState } from "@/app/actions/siswa-admin";
import { Button, Field, Notice } from "@/components/ui";
import { DateSelect } from "@/components/date-select";

type Program = { id: string; name: string };

const THIS_YEAR = new Date().getFullYear();
const selectClass =
  "h-12 rounded-xl border border-[#c9d2e3] bg-white px-3 text-base text-ink outline-none focus:border-brand-600";

/** Perkiraan usia di peramban, hanya untuk menampilkan isian orang tua. Server tetap memeriksa ulang. */
function estimateAge(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const now = new Date();
  let age = now.getFullYear() - Number(m[1]);
  const mo = now.getMonth() + 1;
  if (mo < Number(m[2]) || (mo === Number(m[2]) && now.getDate() < Number(m[3]))) age -= 1;
  return age;
}

function ProgramSelect({ programs }: { programs: Program[] }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold">
      Program
      <select name="programId" required defaultValue="" className={selectClass}>
        <option value="" disabled>
          Pilih program
        </option>
        {programs.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Pilihan bila admin sudah memegang persetujuan orang tua (mis. formulir dari sekolah/dinas). */
function ConsentBox({ bulk }: { bulk?: boolean }) {
  const [on, setOn] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-surface p-3 text-sm">
      <label className="flex items-start gap-2.5">
        <input type="checkbox" name="consent" checked={on} onChange={(e) => setOn(e.target.checked)} className="mt-0.5 size-5 shrink-0" />
        <span>
          Persetujuan orang tua {bulk ? "untuk siswa di bawah 18 tahun" : ""} <strong>sudah ada</strong> (tertulis, lewat
          sekolah/dinas, atau WhatsApp). Akun langsung aktif dan persetujuan dicatat atas nama Anda.
        </span>
      </label>
      {on && (
        <input
          name="consentNote"
          maxLength={300}
          placeholder="Bukti persetujuan, mis. Formulir izin orang tua dari SMP N 1 Manado (Des 2026)"
          className="h-11 rounded-xl border border-[#c9d2e3] bg-white px-3"
        />
      )}
      {!on && (
        <span className="text-muted">
          Kalau tidak dicentang, siswa di bawah 18 tahun menunggu persetujuan orang tua (muncul di Panel admin).
        </span>
      )}
    </div>
  );
}

function waText(appUrl: string, name: string, phone: string, password: string) {
  return (
    `Halo ${name}, akun Mentor AI Rumah Binlat Anda sudah dibuat.\n\n` +
    `Masuk di ${appUrl}/masuk\nNomor HP: ${phone}\nSandi awal: ${password}\n\n` +
    `Saat pertama masuk, Anda akan diminta membuat sandi baru. Jangan bagikan sandi ke orang lain.`
  );
}

function localPhone(p: string) {
  return "0" + p.replace(/^62/, "");
}

/** Hasil: sandi awal tiap siswa, hanya tampil sekali (tidak disimpan dalam bentuk teks). */
function Result({ state, appUrl }: { state: NonNullable<AddStudentsState>; appUrl: string }) {
  const created = state.created ?? [];
  const download = () => {
    const rows = [["Nama", "Nomor HP", "Sandi awal", "Status"], ...created.map((c) => [c.name, localPhone(c.phone), c.password, c.waiting ? "Menunggu orang tua" : "Aktif"])];
    const csv = "﻿" + rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `sandi-awal-siswa-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="flex flex-col gap-3">
      {created.length > 0 && (
        <>
          <Notice tone="ok">
            {created.length} akun siswa dibuat di program {state.programName}. <strong>Sandi awal hanya tampil sekali.</strong>{" "}
            Unduh atau kirim sekarang; setelah halaman ditutup, sandi tidak bisa dilihat lagi (buat tautan atur ulang bila
            lupa). Simpan file ini dengan aman dan hapus setelah dikirim.
          </Notice>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={download} className="h-10 text-sm">
              Unduh daftar sandi awal (CSV)
            </Button>
          </div>
          <ul className="flex flex-col divide-y divide-line rounded-xl border border-line text-sm">
            {created.map((c) => (
              <li key={c.phone} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="flex flex-col">
                  <strong>{c.name}</strong>
                  <span className="text-muted">
                    {localPhone(c.phone)} · sandi awal <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-ink">{c.password}</code>
                    {c.waiting && " · menunggu persetujuan orang tua"}
                  </span>
                </span>
                <a
                  href={`https://wa.me/${c.phone}?text=${encodeURIComponent(waText(appUrl, c.name, localPhone(c.phone), c.password))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-9 items-center rounded-xl bg-[#1f9d55] px-3 text-sm font-semibold text-white"
                >
                  Kirim lewat WhatsApp
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      {state.message && <Notice tone={created.length ? "info" : "danger"}>{state.message}</Notice>}
      {!!state.skipped?.length && (
        <Notice tone="warn">
          {state.skipped.length} dilewati:
          <ul className="mt-1 list-disc pl-5">
            {state.skipped.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </Notice>
      )}
    </div>
  );
}

function ErrorList({ state }: { state: AddStudentsState }) {
  if (!state || state.ok) return null;
  if (!state.errors?.length && !state.message) return null;
  if (state.created) return null;
  return (
    <Notice tone="danger">
      {state.message ?? "Periksa lagi isian berikut:"}
      {!!state.errors?.length && (
        <ul className="mt-1 list-disc pl-5">
          {state.errors.slice(0, 30).map((e) => (
            <li key={e}>{e}</li>
          ))}
          {state.errors.length > 30 && <li>…dan {state.errors.length - 30} lagi</li>}
        </ul>
      )}
    </Notice>
  );
}

function ManualForm({ programs, appUrl }: { programs: Program[]; appUrl: string }) {
  const [state, action, pending] = useActionState(addStudent, undefined);
  const [birthDate, setBirthDate] = useState("");
  const age = estimateAge(birthDate);
  const minor = age !== null && age < 18;

  if (state?.created?.length)
    return (
      <div className="flex flex-col gap-3">
        <Result state={state} appUrl={appUrl} />
        <Button type="button" variant="outline" className="h-10 w-fit text-sm" onClick={() => window.location.reload()}>
          Tambah siswa lain
        </Button>
      </div>
    );

  return (
    <form action={action} className="flex flex-col gap-3">
      <ErrorList state={state} />
      {state?.skipped?.length ? <Result state={state} appUrl={appUrl} /> : null}
      <ProgramSelect programs={programs} />
      <Field label="Nama lengkap" name="name" required />
      <Field label="Nomor HP (WhatsApp) siswa" name="phone" type="tel" placeholder="0812 3456 7890" required hint="Dipakai siswa untuk masuk." />
      <Field label="Email (boleh dikosongkan)" name="email" type="email" />
      <DateSelect label="Tanggal lahir" name="birthDate" onChange={setBirthDate} fromYear={THIS_YEAR - 60} toYear={THIS_YEAR - 10} />
      {minor && (
        <div className="flex flex-col gap-3 rounded-xl border border-[#f2d27a] bg-warn-50 p-3">
          <p className="text-sm">Siswa di bawah 18 tahun: data orang tua/wali wajib (UU PDP).</p>
          <Field label="Nama orang tua / wali" name="guardianName" required />
          <Field label="Nomor HP orang tua / wali" name="guardianPhone" type="tel" required />
          <Field label="Hubungan (ayah/ibu/wali)" name="guardianRelationship" />
          <ConsentBox />
        </div>
      )}
      <Button disabled={pending} className="h-11 w-fit text-sm">
        {pending ? "Menyimpan…" : "Buat akun & sandi awal"}
      </Button>
    </form>
  );
}

function ImportForm({ programs, appUrl }: { programs: Program[]; appUrl: string }) {
  const [state, action, pending] = useActionState(importStudents, undefined);
  if (state?.created?.length) return <Result state={state} appUrl={appUrl} />;
  return (
    <form action={action} className="flex flex-col gap-3">
      <ErrorList state={state} />
      {state?.skipped?.length ? <Result state={state} appUrl={appUrl} /> : null}
      <ol className="list-decimal pl-5 text-sm leading-relaxed">
        <li>
          Unduh{" "}
          <a href="/admin/siswa/template-siswa.xlsx" className="font-semibold text-brand-600 underline">
            template Excel siswa
          </a>{" "}
          lalu isi satu baris per siswa (nama, HP, email, tanggal lahir, dan data orang tua bila di bawah 18 tahun).
        </li>
        <li>Pilih program, lalu unggah file. Semua siswa dari satu file masuk ke program yang sama.</li>
        <li>Sistem membuat sandi awal untuk tiap siswa. Unduh daftarnya, lalu kirim ke siswa atau sekolah.</li>
      </ol>
      <ProgramSelect programs={programs} />
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        File Excel (.xlsx) atau CSV, maks. 300 siswa
        <input type="file" name="file" accept=".xlsx,.csv" required className="text-sm font-normal" />
      </label>
      <ConsentBox bulk />
      <Button disabled={pending} className="h-11 w-fit text-sm">
        {pending ? "Membuat akun… (bisa sampai 1 menit)" : "Impor siswa"}
      </Button>
    </form>
  );
}

/** Kartu "Tambah siswa": satu per satu atau impor banyak sekaligus. */
export function TambahSiswa({ programs, appUrl }: { programs: Program[]; appUrl: string }) {
  const [tab, setTab] = useState<"tutup" | "satu" | "impor">("tutup");
  const pill = (on: boolean) =>
    `flex h-10 items-center rounded-xl border px-4 text-sm font-semibold ${on ? "border-brand-600 bg-brand-50 text-brand-600" : "border-line bg-white"}`;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={pill(tab === "satu")} onClick={() => setTab(tab === "satu" ? "tutup" : "satu")}>
          + Tambah satu siswa
        </button>
        <button type="button" className={pill(tab === "impor")} onClick={() => setTab(tab === "impor" ? "tutup" : "impor")}>
          Impor banyak siswa (Excel/CSV)
        </button>
      </div>
      {tab === "satu" && <ManualForm programs={programs} appUrl={appUrl} />}
      {tab === "impor" && <ImportForm programs={programs} appUrl={appUrl} />}
    </div>
  );
}
