# Catatan untuk asisten pengembang

@AGENTS.md

- Bahasa antarmuka dan komentar: Indonesia. Pemilik proyek bukan programmer; jelaskan dengan bahasa sederhana.
- Zona waktu bisnis: Asia/Makassar (WITA). Tanggal kalender (tanggal lahir, tanggal mulai) disimpan sebagai `@db.Date`;
  gunakan helper di `src/lib/date.ts`, jangan `new Date().getDate()` di server.
- Nomor HP selalu disimpan dalam format `62xxxxxxxxxx` lewat `normalizePhone`.
- Setiap halaman terlindungi DAN setiap Server Action wajib memanggil `requireRole(...)` dari `src/lib/auth.ts`.
- Next.js 16: Cache Components sengaja dimatikan (semua halaman bergantung pada sesi). Baca
  `node_modules/next/dist/docs/` sebelum memakai API Next.js yang belum dipakai di proyek ini.
- Prisma 7: client di `src/generated/prisma` (tidak di-commit, dibuat oleh `npm install`), koneksi lewat `@prisma/adapter-pg`.
- Siswa di bawah 18 tahun: data pribadi minimal, persetujuan wali wajib sebelum akun aktif.
- Rujukan bisnis: Silabus Rumah Binlat 2027 (Google Sheet) untuk alur Kelas C ke A/B dan jumlah pertemuan per paket.
