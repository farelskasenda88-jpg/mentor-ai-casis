/** Zona waktu operasional Rumah Binlat. */
export const TIME_ZONE = "Asia/Makassar";

/** Tanggal hari ini (WITA) dalam bentuk {year, month, day}. */
export function todayInWita(now: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

/**
 * Usia dalam tahun penuh, dihitung terhadap tanggal hari ini di WITA.
 * `birthDate` adalah tanggal kalender (kolom @db.Date, tersimpan sebagai UTC tengah malam).
 */
export function ageOn(birthDate: Date, now: Date = new Date()): number {
  const t = todayInWita(now);
  const by = birthDate.getUTCFullYear();
  const bm = birthDate.getUTCMonth() + 1;
  const bd = birthDate.getUTCDate();
  let age = t.year - by;
  if (t.month < bm || (t.month === bm && t.day < bd)) age -= 1;
  return age;
}

export const ADULT_AGE = 18;

export function isMinor(birthDate: Date, now: Date = new Date()): boolean {
  return ageOn(birthDate, now) < ADULT_AGE;
}

/** "2009-05-14" -> Date UTC tengah malam, atau null bila tidak valid. */
export function parseDateOnly(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (
    d.getUTCFullYear() !== Number(m[1]) ||
    d.getUTCMonth() !== Number(m[2]) - 1 ||
    d.getUTCDate() !== Number(m[3])
  )
    return null;
  return d;
}

export function formatDateId(d: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** Tanggal + jam sebuah kejadian (timestamp) dalam WITA, mis. "6 Des 2026 22.15". */
export function formatDateTimeWita(d: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}
