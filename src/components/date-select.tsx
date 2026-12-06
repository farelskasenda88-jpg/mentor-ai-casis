"use client";

import { useState } from "react";
import { FieldError } from "./ui";

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const selectClass =
  "h-12 min-w-0 rounded-xl border border-[#c9d2e3] bg-white px-2.5 text-base text-ink outline-none focus:border-brand-600";

/**
 * Isian tanggal dengan tiga pilihan (tanggal, bulan, tahun) — lebih mudah di HP daripada kalender bawaan.
 * Nilai dikirim lewat input tersembunyi berformat YYYY-MM-DD; server tetap memvalidasi ulang.
 */
export function DateSelect({
  label,
  name,
  errors,
  onChange,
  fromYear,
  toYear,
}: {
  label: string;
  name: string;
  errors?: string[];
  onChange?: (value: string) => void;
  fromYear: number;
  toYear: number;
}) {
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const value = day && month && year ? `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}` : "";

  function update(d: string, m: string, y: string) {
    setDay(d);
    setMonth(m);
    setYear(y);
    onChange?.(d && m && y ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : "");
  }

  const years: number[] = [];
  for (let y = toYear; y >= fromYear; y--) years.push(y);

  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <input type="hidden" name={name} value={value} />
      <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
        <select aria-label={`${label}: tanggal`} value={day} onChange={(e) => update(e.target.value, month, year)} className={selectClass} required>
          <option value="">Tgl</option>
          {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <select aria-label={`${label}: bulan`} value={month} onChange={(e) => update(day, e.target.value, year)} className={selectClass} required>
          <option value="">Bulan</option>
          {MONTHS.map((m, i) => (
            <option key={m} value={String(i + 1)}>{m}</option>
          ))}
        </select>
        <select aria-label={`${label}: tahun`} value={year} onChange={(e) => update(day, month, e.target.value)} className={selectClass} required>
          <option value="">Tahun</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>{y}</option>
          ))}
        </select>
      </div>
      <FieldError messages={errors} />
    </fieldset>
  );
}
