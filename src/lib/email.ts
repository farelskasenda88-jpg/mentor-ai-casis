import "server-only";

/**
 * Kirim email lewat Resend (https://resend.com). Paket gratis: 3.000 email/bulan, 100/hari.
 * Aktif hanya bila RESEND_API_KEY dan EMAIL_FROM diisi di server; tanpa itu fitur email otomatis disembunyikan.
 * EMAIL_FROM contoh: "Mentor AI Rumah Binlat <noreply@mentoraicasis.com>" (domainnya harus sudah diverifikasi di Resend).
 */
export function emailEnabled(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(msg: { to: string; subject: string; text: string; html?: string }): Promise<boolean> {
  if (!emailEnabled()) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("Gagal kirim email:", res.status, (await res.text()).slice(0, 300));
    return res.ok;
  } catch (err) {
    console.error("Gagal kirim email:", err);
    return false;
  }
}
