// Testimoni alumni untuk landing page. Alumni Rumah Binlat sudah menandatangani surat pernyataan
// bersedia namanya dipublikasikan (konfirmasi pemilik, 15 Des 2026).
// Bagian testimoni hanya tampil bila daftar ini berisi. SEMENTARA diisi di kode; nanti bisa diatur admin.

export type Testimoni = {
  nama: string;
  /** Mis. "Bintara Polri 2025 · Polda Sulut" */
  keterangan: string;
  kutipan: string;
};

export const TESTIMONI: Testimoni[] = [];
