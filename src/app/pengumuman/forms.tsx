"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  createAnnouncement,
  deleteAnnouncement,
} from "@/app/actions/pengumuman";
import { FormStatus, Select } from "@/components/form-bits";
import { Button, Field, FieldError } from "@/components/ui";
import { BODY_MAX, TITLE_MAX } from "@/lib/pengumuman";

type Options = {
  admin: boolean;
  programs: { id: string; name: string }[];
  classes: { id: string; name: string; program: { name: string } }[];
};

/** Formulir menulis pengumuman. Setelah terkirim, isian dikosongkan. */
export function AnnouncementForm({ admin, programs, classes }: Options) {
  const [state, action, pending] = useActionState(
    createAnnouncement,
    undefined,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  if (!admin && classes.length === 0) {
    return (
      <p className="text-sm text-muted">
        Anda belum memegang kelas. Minta admin memasukkan Anda ke kelas dulu.
      </p>
    );
  }

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <Select
        label="Untuk siapa?"
        name="sasaran"
        defaultValue={admin ? "semua" : `kelas:${classes[0].id}`}
        errors={state?.errors?.sasaran}
      >
        {admin && <option value="semua">Semua siswa</option>}
        {programs.length > 0 && (
          <optgroup label="Satu program">
            {programs.map((p) => (
              <option key={p.id} value={`program:${p.id}`}>
                Semua siswa program {p.name}
              </option>
            ))}
          </optgroup>
        )}
        {classes.length > 0 && (
          <optgroup label="Satu kelas">
            {classes.map((c) => (
              <option key={c.id} value={`kelas:${c.id}`}>
                {c.program.name} · {c.name}
              </option>
            ))}
          </optgroup>
        )}
      </Select>
      <Field
        label="Judul"
        name="title"
        maxLength={TITLE_MAX}
        required
        placeholder="Mis. Jadwal try out minggu ini"
        errors={state?.errors?.title}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="body" className="text-sm font-semibold">
          Isi pengumuman
        </label>
        <textarea
          id="body"
          name="body"
          required
          rows={5}
          maxLength={BODY_MAX}
          className="rounded-xl border border-[#c9d2e3] bg-white px-3.5 py-3 text-base outline-none focus:border-brand-600"
        />
        <FieldError messages={state?.errors?.body} />
      </div>
      <Field
        label="Tampil sampai (boleh dikosongkan)"
        name="showUntil"
        type="date"
        hint="Kosong = tampil terus sampai dihapus."
        errors={state?.errors?.showUntil}
      />
      <p className="text-xs text-muted">
        Jangan menulis data pribadi siswa (nomor HP, alamat, nilai perorangan)
        di pengumuman.
      </p>
      <FormStatus state={state} />
      <Button disabled={pending} variant="binlat">
        {pending ? "Mengirim…" : "Kirim pengumuman"}
      </Button>
    </form>
  );
}

export function DeleteAnnouncementButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(
    deleteAnnouncement,
    undefined,
  );
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button
        disabled={pending}
        className="text-sm font-semibold text-danger-600 underline disabled:opacity-60"
      >
        {pending ? "Menghapus…" : "Hapus"}
      </button>
      {state?.message && !state.ok && (
        <span className="text-xs text-danger-600">{state.message}</span>
      )}
    </form>
  );
}
