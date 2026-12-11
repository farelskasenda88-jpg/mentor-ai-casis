# Pemasangan di VPS Hostinger (mentoraicasis.com)

VPS: Hostinger KVM 2, lokasi Jakarta, "Ubuntu 24.04 with Docker". Aplikasi dipasang lewat
hPanel → VPS → **Docker Manager** → impor dari repositori GitHub ini (berkas `docker-compose.yml`).

Isi `docker-compose.yml`:
- `db` PostgreSQL 17 (data tersimpan di volume `db-data`).
- `import-neon` (sekali pakai) menyalin database lama dari Neon bila `NEON_DATABASE_URL` diisi
  dan database VPS masih kosong. Kalau database VPS sudah berisi, otomatis dilewati.
- `migrate` menerapkan struktur database, data awal (program, admin pertama), dan menyalin file
  unggahan lama dari Vercel Blob bila `BLOB_READ_WRITE_TOKEN` diisi.
- `app` aplikasi Next.js (file unggahan di volume `uploads`).
- `caddy` pintu depan HTTPS; sertifikat dibuat otomatis untuk setiap alamat di `SITE_ADDRESSES`.

## Variabel lingkungan (Environment di Docker Manager)

| Nama | Contoh / isi |
| --- | --- |
| `POSTGRES_PASSWORD` | sandi acak panjang (tidak perlu dihafal) |
| `APP_URL` | `https://mentoraicasis.com` |
| `SITE_ADDRESSES` | `mentoraicasis.com, www.mentoraicasis.com, srv2264075.hstgr.cloud` |
| `SEED_ADMIN_NAME`, `SEED_ADMIN_PHONE`, `SEED_ADMIN_PASSWORD` | admin pertama, hanya dipakai bila database kosong |
| `ADMIN_WHATSAPP` | nomor WhatsApp admin, mis. `0812xxxxxxxx`; memunculkan tombol "Hubungi admin lewat WhatsApp" (lupa sandi, menunggu persetujuan, akun & paket siswa) |
| `RESEND_API_KEY`, `EMAIL_FROM` | opsional: email lupa sandi otomatis lewat Resend (gratis 3.000/bulan, 100/hari). `EMAIL_FROM` mis. `Mentor AI Rumah Binlat <noreply@mentoraicasis.com>`; domain harus diverifikasi di Resend. Kosong = formulir email tidak tampil |
| `UJI_COBA` | `1` selama masa uji coba (menampilkan tanda uji coba) |
| `NEON_DATABASE_URL` | sekali pakai: isi `DATABASE_URL_UNPOOLED` dari Vercel; hapus setelah berhasil |
| `BLOB_READ_WRITE_TOKEN` | sekali pakai: token Vercel Blob; hapus setelah berhasil |

## DNS mentoraicasis.com (hPanel → Domain → DNS)

Ubah HANYA rekaman situs: `A @` dan `www` → IP VPS. Rekaman email (MX, TXT SPF/DKIM) jangan diubah.
Setelah DNS berpindah, Caddy membuat sertifikat HTTPS sendiri dalam beberapa menit.
