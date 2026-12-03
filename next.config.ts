import type { NextConfig } from "next";

// Cache Components sengaja dimatikan: hampir semua halaman Mentor AI
// bergantung pada sesi login, jadi dirender per permintaan (lebih sederhana dan aman).
const nextConfig: NextConfig = {
  output: "standalone",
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
