-- Admin pertama (dibuat seed, dipegang pemilik) menjadi Super Admin.
-- Hanya bila belum ada Super Admin. Admin lain tetap Admin operasional.
UPDATE "User" SET "role" = 'SUPERADMIN'
WHERE "id" = (
  SELECT "id" FROM "User" WHERE "role" = 'ADMIN' AND "status" = 'AKTIF' ORDER BY "createdAt" ASC LIMIT 1
)
AND NOT EXISTS (SELECT 1 FROM "User" WHERE "role" = 'SUPERADMIN');
