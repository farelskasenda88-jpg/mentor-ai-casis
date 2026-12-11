// Hasil tes kecermatan: tiga aspek sikap kerja, grafik jumlah dikerjakan per kolom, dan psikogram.

import Link from "next/link";
import { CATEGORY_LABEL, PSIKO_LEVEL_LABEL, type PsikoResult } from "@/lib/psikogram";
import type { KcConfig, KcResult } from "@/lib/kecermatan";
import { KC_JENIS_LABEL } from "@/lib/kecermatan";
import { formatScore } from "@/lib/penilaian";
import { Card } from "@/components/ui";
import { Icon, SiswaShell } from "@/components/siswa-shell";

const ASPEK = [
  { key: "kecepatan", label: "Kecepatan", hint: "Banyaknya soal yang dikerjakan dibanding seluruh soal." },
  { key: "ketelitian", label: "Ketelitian", hint: "Persentase jawaban benar dari soal yang dikerjakan." },
  { key: "ketahanan", label: "Ketahanan", hint: "Kestabilan jumlah kerja dari kolom ke kolom, tidak menurun di akhir." },
] as const;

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
  const maxCol = Math.max(config.butir, 1);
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
      <Card className="grid grid-cols-3 gap-2 text-center">
        {ASPEK.map((a) => (
          <div key={a.key} className="flex flex-col" title={a.hint}>
            <strong className={`text-2xl ${result[a.key] >= 61 ? "text-ok-700" : "text-danger-600"}`}>
              {Math.round(result[a.key])}
            </strong>
            <span className="text-xs font-semibold">{a.label}</span>
          </div>
        ))}
      </Card>

      <Card className="flex flex-col gap-2.5">
        <h2 className="text-sm font-extrabold">Jumlah dikerjakan per kolom</h2>
        <div className="flex h-36 items-end gap-1" role="img" aria-label="Grafik jumlah soal dikerjakan dan benar per kolom">
          {result.columns.map((c, i) => (
            <div key={i} className="flex h-full grow flex-col items-center justify-end gap-1">
              <span className="text-[10px] font-bold text-muted">{c.dijawab}</span>
              <div className="flex w-full flex-col justify-end rounded-t bg-danger-50" style={{ height: `${(c.dijawab / maxCol) * 100}%` }}>
                <div className="w-full rounded-t bg-ok-700" style={{ height: c.dijawab ? `${(c.benar / c.dijawab) * 100}%` : 0 }} />
              </div>
              <span className="text-[10px] text-muted">{i + 1}</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted">
          Batang hijau = benar, merah muda = salah. Garis yang rata (tidak naik-turun atau menurun di akhir) menunjukkan
          ketahanan yang baik. {KC_JENIS_LABEL[config.jenis]}, {config.kolom} kolom × {config.butir} soal, {config.detik} detik
          per kolom.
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

      <Card className="flex flex-col gap-1.5 text-sm leading-relaxed">
        <h2 className="font-extrabold">Tips latihan</h2>
        <ul className="list-disc pl-5">
          {result.ketelitian < 80 && <li>Ketelitian masih rendah: perlambat sedikit, pastikan karakter benar-benar hilang sebelum menekan.</li>}
          {result.kecepatan < 50 && <li>Kecepatan masih rendah: hafalkan kunci kolom di 3–5 detik pertama, lalu cukup cari yang tidak ada.</li>}
          {result.ketahanan < 70 && <li>Ketahanan menurun: atur napas dan jaga ritme yang sama dari kolom pertama sampai terakhir.</li>}
          <li>Ulangi latihan secara rutin; soal selalu baru setiap kali mengerjakan.</li>
        </ul>
      </Card>
    </SiswaShell>
  );
}
