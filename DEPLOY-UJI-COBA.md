# Uji coba di uji.rumahbinlat.com (Vercel + Neon, gratis)

Server sementara sampai VPS siap. **Jangan masukkan data siswa sungguhan.**

- Hosting: Vercel (paket Hobby), terhubung ke repositori GitHub ini. Setiap kode baru di `main` otomatis tayang.
- Database: Neon (paket Free) lewat Vercel Marketplace. Variabel `DATABASE_URL` dan `DATABASE_URL_UNPOOLED` diisi otomatis.
- Perintah build: skrip `vercel-build` (migrasi database, isi data awal, lalu build).
- Variabel lingkungan yang diisi manual di Vercel: `APP_URL=https://uji.rumahbinlat.com`, `UJI_COBA=1`,
  `SEED_ADMIN_NAME`, `SEED_ADMIN_PHONE`, `SEED_ADMIN_PASSWORD` (admin pertama, dibuat sekali).
- DNS di hPanel Hostinger (rumahbinlat.com): satu rekaman CNAME, nama `uji`, nilai sesuai yang ditampilkan Vercel.
  Rekaman lain (situs utama, email) tidak diubah.
