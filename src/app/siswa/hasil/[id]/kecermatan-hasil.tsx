// Hasil tes kecermatan: tiga aspek sikap kerja, grafik jumlah dikerjakan per kolom, dan psikogram.

import Link from "next/link";
import { CATEGORY_LABEL, PSIKO_LEVEL_LABEL, type PsikoResult } from "@/lib/psikogram";
import type { KcConfig, KcResult } from "@/lib/kecermatan";
import { KC_JENIS_LABEL, kcLevel } from "@/lib/kecermatan";
import { formatScore } from "@/lib/penilaian";
import { Card } from "@/components/ui";
import { Icon, SiswaShell } from "@/components/siswa-shell";

type Key = "kecepatan" | "ketelitian" | "keajegan" | "ketahanan";

// Arti tiap indikator dan saran latihan (ditulis sendiri untuk Mentor AI), per tingkat: tinggi / sedang / rendah.
const INDIKATOR: { key: Key; label: string; arti: string; saran: [string, string, string] }[] = [
  {
    key: "kecepatan",
    label: "Kecepatan kerja",
    arti: "Banyaknya soal yang dikerjakan dibanding seluruh soal.",
    saran: [
      "Tempo kerja sudah cepat. Pertahankan sambil tetap menjaga ketelitian.",
      "Tempo cukup. Latih menghafal kunci kolom dalam 3–5 detik pertama agar bisa lebih cepat.",
      "Tempo masih lambat. Latihan rutin 10 kolom tiap hari; jangan berhenti lama di satu soal.",
    ],
  },
  {
    key: "ketelitian",
    label: "Ketelitian kerja",
    arti: "Persentase jawaban benar dari soal yang dikerjakan.",
    saran: [
      "Sangat teliti, kesalahan sedikit. Pertahankan.",
      "Masih ada kesalahan. Pastikan karakter benar-benar tidak ada sebelum menekan jawaban.",
      "Banyak jawaban salah. Kurangi kecepatan sedikit dan periksa keempat karakter sebelum memilih.",
    ],
  },
  {
    key: "keajegan",
    label: "Keajegan kerja",
    arti: "Seberapa rata jumlah kerja dari kolom ke kolom (tidak naik-turun).",
    saran: [
      "Ritme kerja stabil di setiap kolom.",
      "Ritme kadang naik-turun. Usahakan tempo yang sama sejak kolom pertama.",
      "Ritme sangat naik-turun. Atur napas dan fokus; jangan terburu-buru di awal lalu melambat.",
    ],
  },
  {
    key: "ketahanan",
    label: "Ketahanan kerja",
    arti: "Apakah jumlah jawaban benar bertahan sampai kolom terakhir.",
    saran: [
      "Hasil bertahan sampai akhir, tidak tampak kelelahan.",
      "Hasil sedikit menurun di kolom akhir. Latih tes penuh 10 kolom agar terbiasa.",
      "Hasil turun jauh di kolom akhir. Biasakan bekerja di bawah tekanan waktu lebih lama.",
    ],
  },
];

const tone = (v: number) => (v >= 61 ? "text-ok-700" : v >= 41 ? "text-warn-800" : "text-danger-600");

const SERIES = [
  { key: "dijawab", label: "Terjawab", color: "#1b4fa0" },
  { key: "benar", label: "Benar", color: "#15803d" },
  { key: "salah", label: "Salah", color: "#d7141a" },
] as const;

/** Grafik garis per kolom: terjawab, benar, salah. SVG biasa, tanpa pustaka tambahan. */
function GrafikKolom({ columns, butir }: { columns: KcResult["columns"]; butir: number }) {
  const W = 340;
  const H = 190;
  const pad = { l: 28, r: 10, t: 10, b: 24 };
  const top = Math.max(10, Math.ceil(Math.max(...columns.map((c) => c.dijawab), 1) / 10) * 10, Math.min(butir, 10));
  const x = (i: number) => pad.l + (columns.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (columns.length - 1));
  const y = (v: number) => pad.t + (1 - v / top) * (H - pad.t - pad.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(top * f));
  return (
    <figure className="flex flex-col gap-2">
      <div className="flex flex-wrap justify-center gap-4 text-xs font-semibold">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Grafik jumlah terjawab, benar, dan salah per kolom">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e3e8f0" />
            <text x={pad.l - 6} y={y(t) + 3} fontSize="9" textAnchor="end" fill="#6b7a90">
              {t}
            </text>
          </g>
        ))}
        {columns.map((_, i) => (
          <text key={i} x={x(i)} y={H - 8} fontSize="9" textAnchor="middle" fill="#6b7a90">
            {i + 1}
          </text>
        ))}
        {SERIES.map((s) => (
          <g key={s.key}>
            <polyline
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
              strokeLinejoin="round"
              points={columns.map((c, i) => `${x(i)},${y(c[s.key])}`).join(" ")}
            />
            {columns.map((c, i) => (
              <circle key={i} cx={x(i)} cy={y(c[s.key])} r="3.2" fill={s.color}>
                <title>{`Kolom ${i + 1}: ${s.label} ${c[s.key]}`}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      <figcaption className="text-center text-[11px] text-muted">Kolom ke-</figcaption>
    </figure>
  );
}

export function KecermatanHasil({
  title,
  config,
  result,
  psiko,
  submittedText,
}: {
  title: string;
  config: KcConfig;
  result: KcResult;
  psiko: PsikoResult | null;
  submittedText: string;
}) {
  const header = (
    <header className="flex flex-col gap-3 bg-navy-900 px-5 pt-[max(14px,env(safe-area-inset-top))] pb-6 text-white">
      <Link href="/siswa/nilai" className="flex h-11 w-fit items-center gap-1 text-sm font-semibold text-[#b8c2d6]">
        <Icon size={18}>
          <path d="M15 18l-6-6 6-6" />
        </Icon>
        Kuis & nilai
      </Link>
      <span className="text-xs font-bold tracking-wide text-gold-400 uppercase">Psikotes · Tes kecermatan</span>
      <h1 className="text-xl leading-snug font-extrabold">{title}</h1>
      {psiko && (
        <span
          className={`w-fit rounded-full px-3 py-1 text-sm font-extrabold ${psiko.ms ? "bg-ok-700 text-white" : "bg-danger-600 text-white"}`}
        >
          Sikap kerja: {psiko.rows.every((r) => r.category !== "KS" && r.category !== "K") ? "aman" : "perlu dilatih"}
        </span>
      )}
      <div className="flex items-end gap-3">
        <span className={`text-5xl font-extrabold ${result.score >= 61 ? "text-gold-400" : "text-white"}`}>
          {formatScore(result.score)}
        </span>
        <span className="pb-1.5 text-sm text-[#b8c2d6]">
          {result.benar} benar · {result.salah} salah · {result.dijawab} dari {config.kolom * config.butir} soal dikerjakan
          <br />
          Dikumpulkan {submittedText} WITA
        </span>
      </div>
    </header>
  );

  return (
    <SiswaShell active="nilai" header={header}>
      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-extrabold">Rincian tes, arti, dan saran</h2>
        {INDIKATOR.map((d) => {
          const v = result[d.key];
          const level = kcLevel(v);
          const saran = d.saran[v >= 61 ? 0 : v >= 41 ? 1 : 2];
          return (
            <div key={d.key} className="flex flex-col gap-1 border-t border-line pt-2.5 first:border-0 first:pt-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-bold">{d.label}</span>
                <span className={`font-extrabold ${tone(v)}`}>
                  {level} · {v.toLocaleString("id-ID")}
                </span>
              </div>
              <span className="h-2 rounded bg-surface">
                <span className={`block h-2 rounded ${v >= 61 ? "bg-ok-700" : v >= 41 ? "bg-gold-400" : "bg-danger-600"}`} style={{ width: `${Math.max(v, 2)}%` }} />
              </span>
              <span className="text-xs text-muted">{d.arti}</span>
              <span className="text-sm">{saran}</span>
            </div>
          );
        })}
      </Card>

      <Card className="flex flex-col gap-2.5">
        <h2 className="text-sm font-extrabold">Grafik per kolom</h2>
        <GrafikKolom columns={result.columns} butir={config.butir} />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-center text-xs">
            <tbody>
              <tr className="text-muted">
                <th className="py-1 pr-2 text-left font-semibold">Kolom</th>
                {result.columns.map((_, i) => (
                  <th key={i} className="py-1 font-semibold">
                    {i + 1}
                  </th>
                ))}
              </tr>
              {SERIES.map((s) => (
                <tr key={s.key} className="border-t border-line">
                  <th className="py-1 pr-2 text-left font-semibold" style={{ color: s.color }}>
                    {s.label}
                  </th>
                  {result.columns.map((c, i) => (
                    <td key={i} className="py-1">
                      {c[s.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">
          {KC_JENIS_LABEL[config.jenis]}, {config.kolom} kolom × {config.butir} soal, {config.detik} detik per kolom. Garis
          terjawab yang rata menunjukkan keajegan; garis benar yang tidak turun di akhir menunjukkan ketahanan.
        </p>
      </Card>

      {psiko && (
        <Card className="flex flex-col gap-2.5">
          <h2 className="text-sm font-extrabold">Psikogram sikap kerja · {PSIKO_LEVEL_LABEL[psiko.level]}</h2>
          <table className="w-full border-collapse text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-1.5">ASPEK</th>
                <th className="py-1.5 text-right">WS</th>
                <th className="py-1.5 text-right">KATEGORI</th>
                <th className="py-1.5 text-right">BOBOT</th>
              </tr>
            </thead>
            <tbody>
              {psiko.rows.map((r) => (
                <tr key={r.aspect} className="border-t border-line">
                  <td className="py-2 font-semibold">{r.aspect}</td>
                  <td className="py-2 text-right">{r.ws.toLocaleString("id-ID")}</td>
                  <td
                    className={`py-2 text-right font-bold ${r.category === "KS" || r.category === "K" ? "text-danger-600" : r.category === "C" ? "text-warn-800" : "text-ok-700"}`}
                    title={CATEGORY_LABEL[r.category]}
                  >
                    {r.category} · {CATEGORY_LABEL[r.category]}
                  </td>
                  <td className="py-2 text-right">{r.weight}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-muted">
            Aspek kecerdasan dan kepribadian dinilai di try out psikotes lainnya; psikogram lengkap (MS/TMS) memakai semua
            aspek. Nilai di sini dihitung linear dari hasil latihan, bukan norma resmi Polda.
          </p>
        </Card>
      )}

      <p className="text-center text-xs text-muted">Soal selalu baru setiap kali mengerjakan. Ulangi latihan secara rutin.</p>
    </SiswaShell>
  );
}
