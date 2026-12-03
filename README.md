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
