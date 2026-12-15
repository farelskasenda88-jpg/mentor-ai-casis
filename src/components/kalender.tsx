import Link from "next/link";
import { disableCalendarLink, resetCalendarLink } from "@/app/actions/kalender";
import { addDays, dateKey, type ScheduledSession, type Subject } from "@/lib/jadwal";
import { formatMonthYear, monthGrid, shiftMonth, weekDates, type calendarUrls } from "@/lib/kalender";
import { formatDayLong, formatRange } from "@/lib/siswa";
import { SalinTautan } from "./salin-tautan";

// Potongan tampilan kalender yang dipakai bersama oleh halaman siswa dan kalender mengajar guru.

export type CalendarView = "bulan" | "minggu";

export const DOT: Record<Subject, string> = {
  AKADEMIK: "bg-[#c98a00]",
  PSIKOTES: "bg-brand-600",
  JASMANI: "bg-danger-600",
  TAMBAHAN: "bg-ok-700",
};
const LEGEND: [Subject, string][] = [
  ["AKADEMIK", "Akademik"],
  ["PSIKOTES", "Psikotes"],
  ["JASMANI", "Jasmani"],
  ["TAMBAHAN", "Tambahan"],
];
const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export function calendarHref(base: string, view: CalendarView, d: Date) {
  return `${base}?tampilan=${view}&tgl=${dateKey(d)}`;
}

/** Pilihan Bulanan/Mingguan, tombol Hari ini, dan panah sebelum/sesudah. */
export function KalenderNav({
  base,
  view,
  selected,
  today,
}: {
  base: string;
  view: CalendarView;
  selected: Date;
  today: Date;
}) {
  const week = weekDates(selected);
  const prev = view === "bulan" ? shiftMonth(selected, -1) : addDays(selected, -7);
  const next = view === "bulan" ? shiftMonth(selected, 1) : addDays(selected, 7);
  const title = view === "bulan" ? formatMonthYear(selected) : formatRange(week[0], week[6]);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <div role="tablist" aria-label="Tampilan" className="flex rounded-full bg-[#eef1f6] p-1 text-xs font-bold">
          {(["bulan", "minggu"] as const).map((v) => (
            <Link
              key={v}
              role="tab"
              aria-selected={v === view}
              href={calendarHref(base, v, selected)}
              className={`rounded-full px-3 py-1.5 ${v === view ? "bg-navy-900 text-white" : "text-muted"}`}
            >
              {v === "bulan" ? "Bulanan" : "Mingguan"}
            </Link>
          ))}
        </div>
        <Link
          href={calendarHref(base, view, today)}
          className="ml-auto rounded-full border border-line bg-white px-3 py-1.5 text-xs font-bold text-brand-600"
        >
          Hari ini
        </Link>
      </div>
      <div className="flex items-center justify-between">
        <Link href={calendarHref(base, view, prev)} aria-label="Sebelumnya" className="rounded-full px-3 py-1 text-lg font-bold">
          ‹
        </Link>
        <strong className="text-sm capitalize">{title}</strong>
        <Link href={calendarHref(base, view, next)} aria-label="Berikutnya" className="rounded-full px-3 py-1 text-lg font-bold">
          ›
        </Link>
      </div>
    </div>
  );
}

/** Kotak kalender satu bulan: titik warna per bidang dan tanda TO untuk try out. */
export function KalenderBulan({
  base,
  selected,
  today,
  listFor,
  inRange = () => true,
}: {
  base: string;
  selected: Date;
  today: Date;
  listFor: (d: Date) => Pick<ScheduledSession, "subject" | "kind">[];
  inRange?: (d: Date) => boolean;
}) {
  return (
    <section aria-label={`Kalender ${formatMonthYear(selected)}`} className="rounded-2xl border border-line bg-white p-2">
      <div className="grid grid-cols-7 text-center text-[11px] font-bold text-muted">
        {WEEKDAYS.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      {monthGrid(selected.getUTCFullYear(), selected.getUTCMonth()).map((row) => (
        <div key={dateKey(row[0])} className="grid grid-cols-7">
          {row.map((d) => {
            const list = listFor(d);
            const subjects = [...new Set(list.map((x) => x.subject))];
            const outside = d.getUTCMonth() !== selected.getUTCMonth();
            const isToday = d.getTime() === today.getTime();
            const isSel = d.getTime() === selected.getTime();
            const tryout = list.some((x) => x.kind === "TRYOUT");
            return (
              <Link
                key={dateKey(d)}
                href={calendarHref(base, "bulan", d)}
                aria-label={`${formatDayLong(d)}, ${list.length} pertemuan`}
                aria-current={isSel ? "date" : undefined}
                className={`m-0.5 flex min-h-12 flex-col items-center gap-1 rounded-lg py-1 text-sm ${
                  isSel ? "bg-navy-900 text-white" : isToday ? "bg-brand-50 font-extrabold text-brand-600" : ""
                } ${outside || !inRange(d) ? "opacity-40" : ""}`}
              >
                <span className="leading-none font-semibold">{d.getUTCDate()}</span>
                <span className="flex gap-0.5">
                  {subjects.map((sub) => (
                    <span key={sub} className={`size-1.5 rounded-full ${DOT[sub]}`} />
                  ))}
                </span>
                {tryout && (
                  <span className="rounded bg-gold-400 px-1 text-[9px] leading-tight font-extrabold text-navy-900">TO</span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 pt-2 text-[11px] text-muted">
        {LEGEND.map(([sub, label]) => (
          <span key={sub} className="flex items-center gap-1">
            <span className={`size-2 rounded-full ${DOT[sub]}`} />
            {label}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span className="rounded bg-gold-400 px-1 text-[9px] font-extrabold text-navy-900">TO</span>
          Try out
        </span>
      </div>
    </section>
  );
}

/** Kartu "tambahkan ke Google Calendar / iPhone" dengan tautan langganan pribadi. */
export function TautanKalender({
  urls,
  title,
  intro,
  privacy,
}: {
  urls: ReturnType<typeof calendarUrls> | null;
  title: string;
  intro: string;
  privacy: string;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-gold-400 bg-white px-3.5 py-4">
      <div>
        <h2 className="text-base font-extrabold">{title}</h2>
        <p className="text-sm text-muted">{intro}</p>
      </div>

      {!urls ? (
        <form action={resetCalendarLink}>
          <button className="h-12 w-full rounded-xl bg-brand-600 px-5 text-base font-bold text-white hover:bg-[#164286]">
            Buat tautan kalender pribadi
          </button>
        </form>
      ) : (
        <>
          <a
            href={urls.google}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-12 items-center justify-center rounded-xl bg-brand-600 px-5 text-base font-bold text-white hover:bg-[#164286]"
          >
            Tambahkan ke Google Calendar
          </a>
          <a
            href={urls.webcal}
            className="flex h-12 items-center justify-center rounded-xl border border-[#c9d2e3] bg-white px-5 text-base font-bold hover:bg-surface"
          >
            Tambahkan ke kalender iPhone
          </a>

          <details className="text-sm">
            <summary className="cursor-pointer font-bold text-brand-600">Cara memasang (baca dulu)</summary>
            <div className="mt-2 flex flex-col gap-2 leading-relaxed text-muted">
              <p>
                <strong className="text-ink">Google Calendar (Android/laptop):</strong> tekan tombol biru, masuk ke akun
                Google, lalu pilih <em>Tambahkan</em>. Jika di HP Android tidak berhasil, buka tautan dari laptop atau
                Chrome mode desktop, atau salin tautan di bawah lalu tempel di Google Calendar web: Setelan → Tambahkan
                kalender → Dari URL. Setelah itu jadwal juga muncul di aplikasi Google Calendar di HP.
              </p>
              <p>
                <strong className="text-ink">iPhone:</strong> tekan tombol kedua, lalu pilih <em>Berlangganan</em>.
                Bisa juga lewat Pengaturan → Kalender → Akun → Tambah Akun → Lainnya → Tambah Kalender Langganan, lalu
                tempel tautan di bawah.
              </p>
              <p>
                Google memperbarui kalender langganan kira-kira sekali sehari, jadi perubahan jadwal bisa terlambat
                muncul. Jadwal yang paling baru selalu ada di halaman ini.
              </p>
            </div>
          </details>

          <SalinTautan url={urls.https} />
          <p className="text-xs leading-relaxed text-muted">
            {privacy} Jika tautan terlanjur tersebar, tekan <em>Ganti tautan</em>: tautan lama langsung mati dan tautan
            baru perlu dipasang ulang.
          </p>
          <div className="flex gap-2">
            <form action={resetCalendarLink} className="grow">
              <button className="h-10 w-full rounded-xl border border-[#c9d2e3] bg-white text-sm font-bold hover:bg-surface">
                Ganti tautan
              </button>
            </form>
            <form action={disableCalendarLink} className="grow">
              <button className="h-10 w-full rounded-xl border border-danger-600 bg-white text-sm font-bold text-danger-600 hover:bg-danger-50">
                Matikan tautan
              </button>
            </form>
          </div>
        </>
      )}
    </section>
  );
}
