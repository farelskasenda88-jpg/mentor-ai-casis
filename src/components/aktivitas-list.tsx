import { formatDateTimeWita } from "@/lib/date";
import { ROLE_LABEL } from "@/lib/peran";

type Row = { id: string; actorName: string; actorRole: keyof typeof ROLE_LABEL; summary: string; createdAt: Date };

/** Daftar riwayat aktivitas staf: kapan, siapa, apa. */
export function AktivitasList({ rows }: { rows: Row[] }) {
  if (!rows.length) return <p className="text-sm text-muted">Belum ada aktivitas tercatat.</p>;
  return (
    <ul className="flex flex-col divide-y divide-line text-sm">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-col gap-0.5 py-2.5">
          <span>{r.summary}</span>
          <span className="text-xs text-muted">
            {r.actorName} ({ROLE_LABEL[r.actorRole]}) · {formatDateTimeWita(r.createdAt)} WITA
          </span>
        </li>
      ))}
    </ul>
  );
}
