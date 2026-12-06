import type { MetadataRoute } from "next";

// Manifes PWA: membuat Mentor AI bisa dipasang di layar utama HP (Android dan iPhone).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Mentor AI · Rumah Binlat",
    short_name: "Mentor AI",
    description: "Belajar persiapan seleksi Polri, TNI, kedinasan, dan lainnya bersama Rumah Binlat.",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b1a33",
    theme_color: "#0b1a33",
    categories: ["education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Jadwal", url: "/siswa/jadwal" },
      { name: "Materi", url: "/siswa/materi" },
    ],
  };
}
