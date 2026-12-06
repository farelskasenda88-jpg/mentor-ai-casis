import type { NextConfig } from "next";

// Cache Components sengaja dimatikan: hampir semua halaman Mentor AI
// bergantung pada sesi login, jadi dirender per permintaan (lebih sederhana dan aman).
const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    serverActions: {
      // Unggah PDF materi / file bank soal + gambar. Vercel menolak kiriman > 4,5 MB.
      bodySizeLimit: "4.5mb",
    },
  },
  // Service worker PWA: jangan di-cache browser supaya pembaruan langsung terpakai.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
