# Mentor AI

Aplikasi belajar (LMS) milik PT Rumah Binlat Indonesia untuk persiapan seleksi TNI, Polri, Kedinasan, CPNS,
SMA Taruna Nusantara, Satpam, dan program lain. Versi 1: aplikasi web + PWA.

## Tahap pengerjaan versi 1

| Bagian | Isi | Status |
| --- | --- | --- |
| Kepala | Kerangka aplikasi, login 4 peran, pendaftaran, persetujuan orang tua/wali | Selesai |
| Otak | Database paket, kelas, jadwal; aturan buka konten dari tanggal mulai (WITA) | Berikutnya |
| Mata | Tampilan siswa sesuai mockup, PWA | Belum |
| Tangan | Kuis/try out bernilai otomatis, rekap nilai, panel admin & pelatih | Belum |
| Kaki | Docker di VPS, domain mentoraicasis.com, HTTPS, cadangan data | Berkas Docker sudah ada |

## Menjalankan di komputer pengembang

Butuh Node.js 22 dan PostgreSQL 16.

```bash
cp .env.example .env        # lalu isi DATABASE_URL dan data admin pertama
npm install
npm run db:migrate          # membuat tabel
npm run db:seed             # mengisi daftar program + admin pertama
npm run dev                 # buka http://localhost:3000
```

Pemeriksaan: `npm run typecheck`, `npm run lint`, `npm test`.

## Menjalankan di VPS

```bash
cp .env.example .env        # isi APP_URL, POSTGRES_PASSWORD, data admin
docker compose up -d --build
docker compose run --rm migrate npx prisma db seed   # sekali saja, membuat admin pertama
```

Aplikasi berjalan di port 3000 lokal VPS. Pasang reverse proxy HTTPS (mis. Caddy) yang mengarah ke port itu.

## Peran pengguna

- **Siswa** mendaftar sendiri. Bila usia di bawah 18 tahun (dihitung dengan tanggal WITA), akun menunggu persetujuan wali.
- **Wali** menyetujui lewat tautan yang dikirim siswa via WhatsApp (berlaku 7 hari, sekali pakai), atau admin mencatat persetujuan tertulis.
  Wali bisa menarik persetujuan; akun anak langsung nonaktif.
- **Pelatih** dan **Admin** dibuat oleh admin.

## Keamanan data siswa (UU PDP)

- Kata sandi di-hash dengan bcrypt; sesi login berupa token acak yang hanya disimpan hash-nya di database.
- Akun terkunci 15 menit setelah 5 kali salah kata sandi.
- Setiap halaman dan aksi memeriksa peran di server.
- Kebijakan privasi di `/privasi` masih **draf** dan perlu ditinjau pihak hukum sebelum dipakai siswa sungguhan.

## Otak: paket, kelas, dan jadwal otomatis (langkah 2)

- **Paket** (1/3/6/12 bulan) per program. Paket N bulan membuka bulan belajar 1..N dari silabus; 1 bulan belajar = 4 minggu.
- **Kelas**: mode *angkatan* (semua mulai pada tanggal kelas) atau *mandiri* (tanggal mulai per siswa).
  Tiap kelas punya slot mingguan per bidang (mis. Akademik Senin–Sabtu 08.00); slot boleh khusus Kelas C/A/B.
- **Silabus** diimpor dari CSV (Panel Admin → Program → Impor silabus). Contoh lengkap:
  `prisma/data/silabus-polri-2027.csv` (Silabus Rumah Binlat 2027, Polri: Kelas C + Modul 1–5, 288 pertemuan inti).
- **Jadwal siswa dihitung otomatis** (`src/lib/jadwal.ts`): pertemuan silabus diisikan berurutan ke slot kelas mulai
  tanggal mulai siswa. Materi/kuis/try out sebuah pertemuan terbuka mulai tanggal pertemuannya (WITA) sampai akses paket berakhir.
- Seed membuat 12 paket Polri (online, hybrid, tatap muka × 1/3/6/12 bulan) dengan harga yang dikunci 6 Des 2026 termasuk harga perintis (`src/lib/paket.ts`), kelas "Polri Angkatan Uji Coba" (mulai 4 Jan 2027), dan silabus Polri bila belum ada.
- Siswa dummy untuk uji coba: `DUMMY_PASSWORD=... npm run db:dummy` (tidak dijalankan otomatis).
