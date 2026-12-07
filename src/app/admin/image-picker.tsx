"use client";

// Pemilih gambar yang ramah guru pemula: klik, seret, atau tempel (Ctrl+V) tangkapan layar.
// Gambar besar (mis. foto HP) otomatis diperkecil di browser supaya di bawah 1 MB.

import { useEffect, useRef, useState } from "react";

const MAX_BYTES = 1024 * 1024;
const TARGET_BYTES = 900 * 1024;
const MAX_SIDE = 1600;

/** Perkecil gambar lewat canvas sampai di bawah ~900 KB. GIF tidak diubah (animasinya akan hilang). */
async function shrink(file: File): Promise<File | string> {
  if (file.size <= MAX_BYTES) return file;
  if (file.type === "image/gif") return "Gambar GIF lebih dari 1 MB. Simpan ulang sebagai JPG/PNG yang lebih kecil.";
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    return "Gambar tidak bisa dibaca. Coba simpan ulang sebagai JPG atau PNG.";
  }
  let scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  for (let i = 0; i < 6; i++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; // latar putih untuk PNG transparan
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (blob && blob.size <= TARGET_BYTES) {
      const base = file.name.replace(/\.[^.]+$/, "") || "gambar";
      return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
    }
    scale *= 0.75;
  }
  return "Gambar terlalu besar dan gagal diperkecil. Potong dulu bagian yang perlu saja.";
}

export function ImagePicker({
  name,
  label,
  current,
  deleteName,
  small,
}: {
  /** Nama kolom file yang dikirim ke server. */
  name: string;
  label: string;
  /** Id berkas gambar yang sudah tersimpan (saat mengubah soal). */
  current?: string | null;
  /** Nama kotak centang "hapus gambar lama". */
  deleteName?: string;
  small?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [removeOld, setRemoveOld] = useState(false);

  const clear = () => {
    if (input.current) input.current.value = "";
    setPreview((p) => {
      if (p) URL.revokeObjectURL(p);
      return null;
    });
    setInfo(null);
    setError(null);
  };

  // Formulir mengirim event "bersihkan" setelah soal berhasil disimpan.
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const onClear = () => {
      clear();
      setRemoveOld(false);
    };
    form.addEventListener("bersihkan", onClear);
    return () => form.removeEventListener("bersihkan", onClear);
  }, []);

  const take = async (file: File | undefined | null) => {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Yang dipilih bukan gambar. Pakai JPG, PNG, WEBP, atau GIF.");
      return;
    }
    const before = file.size;
    const out = await shrink(file);
    if (typeof out === "string") {
      clear();
      setError(out);
      return;
    }
    const dt = new DataTransfer();
    dt.items.add(out);
    if (input.current) input.current.files = dt.files;
    setPreview((p) => {
      if (p) URL.revokeObjectURL(p);
      return URL.createObjectURL(out);
    });
    setInfo(out === file ? null : `Diperkecil otomatis: ${(before / 1048576).toFixed(1)} MB → ${Math.round(out.size / 1024)} KB`);
  };

  const shown = preview ?? (current && !removeOld ? `/berkas/${current}` : null);
  const h = small ? "h-16" : "h-32";

  return (
    <div className="flex flex-col gap-1">
      <input
        ref={input}
        type="file"
        name={name}
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        onChange={(e) => void take(e.target.files?.[0])}
      />
      {deleteName && <input type="hidden" name={deleteName} value={removeOld ? "on" : ""} />}
      <div
        role="button"
        tabIndex={0}
        aria-label={`${label}: klik untuk memilih, atau tempel dengan Ctrl+V`}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            input.current?.click();
          }
        }}
        onPaste={(e) => {
          const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/"));
          if (f) {
            e.preventDefault();
            void take(f);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void take(e.dataTransfer.files[0]);
        }}
        className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-2 text-sm outline-none focus:border-brand-600 focus:bg-brand-50 ${
          drag ? "border-brand-600 bg-brand-50" : "border-[#c9d2e3] bg-white"
        }`}
      >
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt={`Pratinjau ${label}`} className={`${h} max-w-[60%] rounded border border-line object-contain`} />
        ) : (
          <span className={`flex ${small ? "size-12" : "size-16"} shrink-0 items-center justify-center rounded-lg bg-brand-50 text-2xl`} aria-hidden>
            🖼️
          </span>
        )}
        <span className="flex flex-col">
          <span className="font-semibold text-brand-600">{shown ? "Ganti gambar" : `Tambah ${label}`}</span>
          {!small && <span className="text-xs text-muted">Klik untuk memilih file, seret ke sini, atau klik lalu tekan Ctrl+V untuk menempel tangkapan layar.</span>}
        </span>
      </div>
      {(preview || (current && !removeOld)) && (
        <button
          type="button"
          onClick={() => {
            if (preview) clear();
            else setRemoveOld(true);
          }}
          className="self-start text-xs font-semibold text-danger-600 underline"
        >
          Hapus gambar
        </button>
      )}
      {removeOld && !preview && (
        <button type="button" onClick={() => setRemoveOld(false)} className="self-start text-xs text-muted underline">
          Batal hapus
        </button>
      )}
      {info && <p className="text-xs text-ok-700">{info}</p>}
      {error && <p className="text-xs font-semibold text-danger-600">{error}</p>}
    </div>
  );
}
