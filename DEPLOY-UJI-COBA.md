# Uji coba di uji.rumahbinlat.com (Vercel + Neon, gratis)

Server sementara sampai VPS siap. **Jangan masukkan data siswa sungguhan.**

- Hosting: Vercel (paket Hobby), terhubung ke repositori GitHub ini. Setiap kode baru di `main` otomatis tayang.
- Database: Neon (paket Free) lewat Vercel Marketplace. Variabel `DATABASE_URL` dan `DATABASE_URL_UNPOOLED` diisi otomatis.
- Perintah build: skrip `vercel-build` (`scripts/vercel-build.sh`). Migrasi database dan isi data awal hanya
  dijalankan untuk Production (branch `main`). Pratinjau PR hanya build, tanpa menyentuh database uji coba,
  walaupun `DATABASE_URL` ikut dicentang untuk Preview. Akibatnya, pratinjau PR yang mengubah struktur database
  baru bisa dicoba setelah PR digabung ke `main`.
- Variabel lingkungan yang diisi manual di Vercel: `APP_URL=https://uji.rumahbinlat.com`, `UJI_COBA=1`,
  `SEED_ADMIN_NAME`, `SEED_ADMIN_PHONE`, `SEED_ADMIN_PASSWORD` (admin pertama, dibuat sekali).
  Seed hanya membuat admin bila database belum punya admin sama sekali. Setelah itu, mengubah `SEED_ADMIN_*`
  tidak berpengaruh apa pun.

## Mengganti nomor admin (mis. dari nomor pribadi ke nomor admin resmi)

Cara paling sederhana (akun tetap sama, kata sandi tetap sama):
1. Masuk sebagai admin, buka Panel Admin → kotak "Akun pelatih & admin".
2. Pada akun Anda, klik **Ganti nomor HP**, isi nomor resmi, lalu **Simpan nomor**.
3. Mulai sekarang masuk dengan nomor resmi. Nomor pribadi tidak bisa dipakai masuk lagi.

Cara lain (dua akun terpisah): tambah admin baru dengan nomor resmi, masuk dengan akun baru itu,
lalu klik **Nonaktifkan** pada akun lama. Akun nonaktif langsung keluar dari semua perangkat dan tidak bisa masuk.
Pengaman: admin tidak bisa menonaktifkan akunnya sendiri, dan admin aktif terakhir tidak bisa dinonaktifkan.
- DNS di hPanel Hostinger (rumahbinlat.com): satu rekaman CNAME, nama `uji`, nilai sesuai yang ditampilkan Vercel.
  Rekaman lain (situs utama, email) tidak diubah.

## Penyimpanan file (PDF materi & gambar soal) — Vercel Blob privat

Sekali saja, di dashboard Vercel proyek `mentor-ai-casis`:
1. Buka tab **Storage** → **Create Database/Store** → pilih **Blob**.
2. Pilih akses **Private**, wilayah Singapore (sin1), beri nama mis. `mentor-ai-berkas`, lalu **Create**.
3. Sambungkan ke proyek untuk Production dan Preview (Vercel mengisi `BLOB_STORE_ID` otomatis), lalu **Redeploy**.

Paket Hobby gratis sampai 1 GB. Sebelum langkah ini, unggah PDF/gambar menampilkan pesan pengingat;
tautan video tetap bisa dipakai. File tidak pernah bisa dibuka publik: selalu lewat aplikasi yang memeriksa login.
