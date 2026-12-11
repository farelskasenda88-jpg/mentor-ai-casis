import { adminWhatsapp } from "@/lib/atur-sandi";

/**
 * Tombol hijau "Hubungi admin lewat WhatsApp" dengan pesan siap kirim.
 * Hanya tampil bila nomor admin diisi di variabel ADMIN_WHATSAPP.
 */
export function AdminWaButton({ text, label = "Hubungi admin lewat WhatsApp" }: { text: string; label?: string }) {
  const wa = adminWhatsapp();
  if (!wa) return null;
  return (
    <a
      href={`https://wa.me/${wa}?text=${encodeURIComponent(text)}`}
      target="_blank"
      rel="noopener noreferrer"
      className="flex h-12 items-center justify-center rounded-xl bg-[#1f9d55] text-sm font-bold text-white"
    >
      {label}
    </a>
  );
}
