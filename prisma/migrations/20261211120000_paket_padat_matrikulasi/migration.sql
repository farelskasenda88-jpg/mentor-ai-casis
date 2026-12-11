-- Paket padat (materi 2x lipat, bulan belajar 2 minggu) dan matrikulasi siswa yang terlambat masuk angkatan.
ALTER TABLE "Package" ADD COLUMN "intensive" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Enrollment" ADD COLUMN "joinedAt" DATE;
