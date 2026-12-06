#!/bin/sh
# Build di Vercel.
# Migrasi database dan data awal (seed) HANYA dijalankan untuk Production (branch main).
# Pratinjau PR (VERCEL_ENV=preview) tidak boleh mengubah database uji coba,
# walaupun DATABASE_URL ikut tersedia di Preview.
set -e

npx prisma generate

if [ "$VERCEL_ENV" = "production" ]; then
  npx prisma migrate deploy
  npx prisma db seed
else
  echo "Lewati migrasi dan seed: VERCEL_ENV=${VERCEL_ENV:-tidak ada} (bukan production)."
fi

npx next build
