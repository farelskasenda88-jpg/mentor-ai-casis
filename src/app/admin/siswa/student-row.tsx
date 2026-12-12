"use client";

import { useActionState, useState } from "react";
import { deleteStudent, setStudentStatus } from "@/app/actions/siswa-admin";
import { Button, Notice } from "@/components/ui";

type Props = {
  id: string;
  name: string;
  status: "AKTIF" | "MENUNGGU_PERSETUJUAN_WALI" | "NONAKTIF";
  statusLabel: string;
  details: string;
  programs: string;
};

/** Satu baris siswa: data kontak + tombol Nonaktifkan / Aktifkan kembali / Hapus permanen. */
export function StudentRow({ id, name, status, statusLabel, details, programs }: Props) {
  const [statusState, statusAction, statusPending] = useActionState(setStudentStatus, undefined);
  const [delState, delAction, delPending] = useActionState(deleteStudent, undefined);
  const [confirming, setConfirming] = useState(false);
  const inactive = status === "NONAKTIF";

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <strong>{name}</strong>
          <span className="break-words text-muted">{details}</span>
          <span className="text-muted">{programs}</span>
        </span>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-bold ${
            status === "AKTIF" ? "bg-ok-50 text-ok-700" : inactive ? "bg-danger-50 text-danger-600" : "bg-warn-50 text-warn-800"
          }`}
        >
          {statusLabel}
        </span>
      </div>

      {statusState?.message && <Notice tone={statusState.ok ? "ok" : "danger"}>{statusState.message}</Notice>}

      {confirming ? (
        <form action={delAction} className="flex flex-col gap-2 rounded-xl border border-[#f3b8c1] bg-danger-50 p-3">
          <input type="hidden" name="userId" value={id} />
          <p className="text-sm text-danger-600">
            <strong>Hapus permanen {name}?</strong> Akun, data orang tua, pendaftaran program, dan semua nilainya akan
            hilang dan <strong>tidak bisa dikembalikan</strong>. Kalau siswa hanya berhenti, pilih Nonaktifkan saja.
          </p>
          {delState?.message && <Notice tone="danger">{delState.message}</Notice>}
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Ketik HAPUS untuk memastikan
            <input
              name="confirm"
              autoComplete="off"
              required
              className="h-10 rounded-xl border border-line bg-white px-3 font-normal"
            />
          </label>
          <div className="flex gap-2">
            <Button disabled={delPending} variant="danger" className="h-10 text-sm">
              Hapus permanen
            </Button>
            <Button type="button" variant="outline" className="h-10 text-sm" onClick={() => setConfirming(false)}>
              Batal
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <form
            action={statusAction}
            onSubmit={(e) => {
              const msg = inactive
                ? `Aktifkan kembali akun ${name}?`
                : `Nonaktifkan akun ${name}? Siswa tidak bisa masuk, tetapi data dan nilainya tetap tersimpan.`;
              if (!window.confirm(msg)) e.preventDefault();
            }}
          >
            <input type="hidden" name="userId" value={id} />
            <input type="hidden" name="action" value={inactive ? "aktifkan" : "nonaktifkan"} />
            <button
              disabled={statusPending}
              className={`text-sm font-semibold underline disabled:opacity-60 ${inactive ? "text-ok-700" : "text-danger-600"}`}
            >
              {inactive ? "Aktifkan kembali" : "Nonaktifkan"}
            </button>
          </form>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="text-sm font-semibold text-danger-600 underline"
          >
            Hapus permanen
          </button>
        </div>
      )}
    </li>
  );
}
