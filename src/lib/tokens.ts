import "server-only";
import { createHash, randomBytes } from "node:crypto";

/** Token acak yang aman untuk URL (dipakai untuk sesi login dan tautan wali). */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Database hanya menyimpan hash token, sehingga kebocoran database tidak membocorkan sesi. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
