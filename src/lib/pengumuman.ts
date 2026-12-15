// Aturan pengumuman yang tidak bergantung pada database (mudah diuji).

/** Sasaran pengumuman, dikirim dari formulir sebagai satu nilai teks. */
export type Sasaran =
  | { kind: "semua" }
  | { kind: "program"; programId: string }
  | { kind: "kelas"; classGroupId: string };

/** "semua", "program:<id>", atau "kelas:<id>" -> Sasaran. Selain itu null. */
export function parseSasaran(value: string): Sasaran | null {
  if (value === "semua") return { kind: "semua" };
  const m = /^(program|kelas):([A-Za-z0-9_-]{1,64})$/.exec(value);
  if (!m) return null;
  return m[1] === "program" ? { kind: "program", programId: m[2] } : { kind: "kelas", classGroupId: m[2] };
}

/** Label sumber pengumuman untuk siswa. Super Admin tampil sebagai "Admin" (tidak terlihat oleh siapa pun). */
export function fromLabel(role: string): "Admin" | "Guru" {
  return role === "PELATIH" ? "Guru" : "Admin";
}

export const TITLE_MAX = 120;
export const BODY_MAX = 2000;
