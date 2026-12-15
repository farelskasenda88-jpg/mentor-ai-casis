// Testimoni dan galeri alumni untuk landing page. Alumni Rumah Binlat sudah menandatangani surat pernyataan
// bersedia nama/fotonya dipublikasikan (konfirmasi pemilik, 15 Des 2026).
// Foto galeri: poster "Selamat Atas Kelulusan SIRUBI 2023" dari sorotan TESTIMONI Instagram @rumahbinlat,
// disimpan di public/alumni/. SEMENTARA diisi di kode; nanti bisa diatur admin.

export type Testimoni = {
  nama: string;
  /** Mis. "Bintara Polri 2025 · Polda Sulut" */
  keterangan: string;
  kutipan: string;
};

/** Testimoni tertulis (kutipan). Tampil hanya bila diisi. */
export const TESTIMONI: Testimoni[] = [];

/** Poster kelulusan alumni untuk galeri. */
export const GALERI_ALUMNI: { src: string; alt: string }[] = Array.from({ length: 12 }, (_, i) => ({
  src: `/alumni/sirubi-2023-${String(i + 1).padStart(2, "0")}.jpg`,
  alt: "Poster kelulusan alumni Rumah Binlat (SIRUBI) 2023",
}));
