-- Akun siswa yang dibuat admin memakai sandi awal dan wajib mengganti sandi saat pertama masuk.
ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
