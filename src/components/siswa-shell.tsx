import Link from "next/link";
import type { ReactNode } from "react";
import { SUBJECT_LABEL, type ScheduledSession } from "@/lib/jadwal";
import { materiHref, type SessionStatus } from "@/lib/siswa";

export const KIND_LABEL = { MATERI: "Materi", TRYOUT: "Try out", PEMBAHASAN: "Pembahasan" } as const;

/** Nama jenis kuis untuk siswa, dan halaman asalnya (tombol kembali). */
export const ASSESSMENT_LABEL = { KUIS: "Kuis", TRYOUT: "Try out", SIMULASI: "Simulasi cepat" } as const;
export const assessmentHome = (kind: keyof typeof ASSESSMENT_LABEL) =>
  kind === "SIMULASI" ? { href: "/siswa/latihan", label: "Simulasi cepat" } : { href: "/siswa/nilai", label: "Kuis & nilai" };

// Kerangka layar siswa sesuai mockup v1: kepala (header) + isi + menu bawah ala aplikasi HP.

type Tab = "beranda" | "jadwal" | "materi" | "nilai" | "akun";

const TABS: { id: Tab; href: string; label: string; icon: ReactNode }[] = [
  {
    id: "beranda",
    href: "/siswa",
    label: "Beranda",
    icon: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  },
  {
    id: "jadwal",
    href: "/siswa/jadwal",
    label: "Jadwal",
    icon: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </>
    ),
  },
  {
    id: "materi",
    href: "/siswa/materi",
    label: "Materi",
    icon: <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7M8 11h7" />,
  },
  {
    id: "nilai",
    href: "/siswa/nilai",
    label: "Kuis & nilai",
    icon: (
      <>
        <path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z" />
        <path d="M8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2" />
        <path d="M9 13l2 2 4-4" />
      </>
    ),
  },
  {
    id: "akun",
    href: "/siswa/akun",
    label: "Akun",
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ),
  },
];

export function Icon({ children, size = 22 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const LockIcon = ({ size = 14 }: { size?: number }) => (
  <Icon size={size}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </Icon>
);

export const CheckIcon = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M5 12l5 5 9-10" />
  </Icon>
);

export function SiswaShell({
  active,
  header,
  children,
}: {
  active: Tab;
  header: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col bg-surface">
      {header}
      <main className="flex grow flex-col gap-3.5 px-4 pt-4 pb-28">{children}</main>
      <nav
        aria-label="Menu utama"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid h-[72px] max-w-xl grid-cols-5">
          {TABS.map((t) => {
            const on = t.id === active;
            return (
              <Link
                key={t.id}
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] ${
                  on ? "font-extrabold text-brand-600" : "font-semibold text-muted"
                }`}
              >
                <Icon>{t.icon}</Icon>
                {t.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

/** Kepala halaman putih sederhana (Jadwal, Materi, Akun). */
export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3 border-b border-line bg-white px-5 pt-[max(18px,env(safe-area-inset-top))] pb-3.5">
      <h1 className="text-xl font-extrabold">{title}</h1>
      {children}
    </header>
  );
}

/** Warna label bidang, sama seperti mockup. */
export const SUBJECT_COLOR = {
  AKADEMIK: "text-[#8a5a00]",
  PSIKOTES: "text-brand-600",
  JASMANI: "text-danger-600",
  TAMBAHAN: "text-ok-700",
} as const;

const STATUS_STYLE = {
  "hari-ini": "bg-brand-50 text-brand-600",
  terbuka: "bg-ok-50 text-ok-700",
  terkunci: "bg-[#eef1f6] text-muted",
  berakhir: "bg-[#eef1f6] text-muted",
  "belum-terjadwal": "bg-warn-50 text-warn-800",
} as const;

const STATUS_LABEL = {
  "hari-ini": "Hari ini",
  terbuka: "Terbuka",
  terkunci: "Terkunci",
  berakhir: "Berakhir",
  "belum-terjadwal": "Belum terjadwal",
} as const;

export function StatusBadge({ status }: { status: keyof typeof STATUS_STYLE }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-bold ${STATUS_STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Satu baris pertemuan. Bisa diketuk bila materinya sudah terbuka. */
export function SessionRow({
  session,
  status,
  when,
}: {
  session: ScheduledSession;
  status: SessionStatus;
  when: string; // "08.00" atau "Sen, 7 Des"
}) {
  const open = status === "terbuka" || status === "hari-ini";
  const body = (
    <>
      <span className="w-14 shrink-0 text-xs leading-snug font-bold whitespace-pre-line text-muted">{when}</span>
      <span className="flex min-w-0 grow flex-col gap-0.5">
        <span className={`text-[11px] font-extrabold tracking-wide uppercase ${SUBJECT_COLOR[session.subject]}`}>
          {SUBJECT_LABEL[session.subject]}
          {session.kind !== "MATERI" && ` · ${KIND_LABEL[session.kind]}`}
        </span>
        <strong className="text-sm leading-snug">
          {session.topic}
          {session.parts > 1 && (
            <span className="font-semibold text-muted">
              {" "}
              ({session.part}/{session.parts})
            </span>
          )}
        </strong>
        {session.subtopic && <span className="line-clamp-1 text-xs text-muted">{session.subtopic}</span>}
      </span>
      <StatusBadge status={status} />
    </>
  );
  const cls = "flex items-center gap-3 rounded-2xl border border-line bg-white px-3.5 py-3";
  return open ? (
    <Link href={materiHref(session.key)} className={`${cls} transition hover:border-brand-600`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
