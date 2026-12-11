# Image produksi Mentor AI (Next.js standalone + Prisma)
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production TZ=Asia/Makassar PORT=3000 HOSTNAME=0.0.0.0
# UID/GID tetap (1001) supaya layanan migrate bisa menyerahkan folder unggahan ke pengguna ini.
RUN addgroup -S -g 1001 app && adduser -S -u 1001 -G app app
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# Folder unggahan (PDF materi, gambar soal); di docker-compose dipasang sebagai volume.
RUN mkdir -p /app/uploads && chown app:app /app/uploads
USER app
EXPOSE 3000
CMD ["node", "server.js"]
