import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseDateOnly } from "./date";
import {
  DEFAULT_WEEKLY_SLOTS,
  MAX_LATE_DAYS,
  addDays,
  lateMonths,
  monthSource,
  accessState,
  accessUntil,
  addMonths,
  buildSchedule,
  dateKey,
  summarize,
  todayDate,
  weekdayOf,
  type SyllabusItemInput,
} from "./jadwal";
import { parseSyllabusCsv } from "./silabus";

const d = (s: string) => parseDateOnly(s)!;

const polri = (() => {
  const r = parseSyllabusCsv(readFileSync(new URL("../../prisma/data/silabus-polri-2027.csv", import.meta.url), "utf8"));
  assert.ok(r.ok);
  return r.rows.map((row, i): SyllabusItemInput => ({ ...row, id: `item${i}` }));
})();

test("hari dalam minggu: Senin = 1, Minggu = 7", () => {
  assert.equal(weekdayOf(d("2027-01-04")), 1);
  assert.equal(weekdayOf(d("2027-01-10")), 7);
});

test("tambah bulan tidak meloncat di akhir bulan", () => {
  assert.equal(dateKey(addMonths(d("2027-01-31"), 1)), "2027-02-28");
  assert.equal(dateKey(addMonths(d("2028-01-31"), 1)), "2028-02-29");
  assert.equal(dateKey(accessUntil(d("2027-01-04"), 6)), "2027-07-03");
});

test("hari ini dihitung di WITA, bukan UTC", () => {
  // 4 Jan 2027 pukul 16.30 UTC = 5 Jan 2027 pukul 00.30 WITA
  assert.equal(dateKey(todayDate(new Date("2027-01-04T16:30:00Z"))), "2027-01-05");
  assert.equal(dateKey(todayDate(new Date("2027-01-04T15:59:00Z"))), "2027-01-04");
});

test("silabus Polri 2027 terbaca: 288 pertemuan inti", () => {
  const total = polri.reduce((n, i) => n + i.sessions, 0);
  assert.equal(total, 288); // 144 akademik + 72 psikotes + 72 jasmani
});

test("paket 6 bulan: semua 288 pertemuan dapat slot, tepat 4 minggu per bulan belajar", () => {
  const s = buildSchedule({
    startDate: d("2027-01-04"),
    durationMonths: 6,
    level: "A",
    items: polri,
    slots: DEFAULT_WEEKLY_SLOTS,
  });
  assert.equal(s.length, 288);
  assert.equal(s.filter((x) => !x.date).length, 0);
  // Pertemuan pertama: Senin 4 Jan pukul 08.00, Akademik (orientasi).
  assert.equal(dateKey(s[0].date!), "2027-01-04");
  assert.equal(s[0].subject, "AKADEMIK");
  assert.equal(s[0].topic, "Orientasi & tes diagnostik");
  // Bulan belajar 2 (Modul 1) mulai 28 hari kemudian.
  const firstModul1 = s.find((x) => x.month === 2)!;
  assert.equal(dateKey(firstModul1.date!), "2027-02-01");
  // Try out penempatan akademik jatuh di minggu ke-4 bulan 1.
  const tryout = s.find((x) => x.topic === "Try out penempatan akademik")!;
  assert.ok(tryout.date! >= d("2027-01-25") && tryout.date! <= d("2027-01-31"));
  // Penekanan Kelas A dipakai mulai bulan 2; bulan 1 (Kelas C) tanpa penekanan.
  assert.equal(firstModul1.emphasis, "Soal HOTS & berbatas waktu");
  assert.equal(s[0].emphasis, null);
  for (const row of summarize(s)) {
    assert.equal(row[1].AKADEMIK.total, 24);
    assert.equal(row[1].PSIKOTES.total, 12);
    assert.equal(row[1].JASMANI.total, 12);
  }
});

test("paket 1 bulan hanya berisi Kelas C", () => {
  const s = buildSchedule({
    startDate: d("2027-01-04"),
    durationMonths: 1,
    level: "C",
    items: polri,
    slots: DEFAULT_WEEKLY_SLOTS,
  });
  assert.deepEqual([...new Set(s.map((x) => x.month))], [1]);
  assert.equal(s.length, 48);
});

test("paket 3 bulan: Kelas C + Modul 1–2", () => {
  const s = buildSchedule({
    startDate: d("2027-01-04"),
    durationMonths: 3,
    level: "B",
    items: polri,
    slots: DEFAULT_WEEKLY_SLOTS,
  });
  assert.deepEqual([...new Set(s.map((x) => x.month))], [1, 2, 3]);
  assert.equal(s.find((x) => x.month === 2)!.emphasis, "Ulang konsep SMP, langkah terbimbing");
});

test("mandiri: mulai hari Rabu, jadwal ikut tanggal mulai siswa", () => {
  const s = buildSchedule({
    startDate: d("2027-03-10"),
    durationMonths: 1,
    level: "C",
    items: polri,
    slots: DEFAULT_WEEKLY_SLOTS,
  });
  assert.equal(dateKey(s[0].date!), "2027-03-10");
  assert.ok(s.every((x) => x.date && x.date < d("2027-04-07")));
});

test("slot kurang: sisa pertemuan ditandai belum terjadwal", () => {
  const s = buildSchedule({
    startDate: d("2027-01-04"),
    durationMonths: 1,
    level: "C",
    items: polri,
    slots: DEFAULT_WEEKLY_SLOTS.filter((x) => x.subject !== "JASMANI" || x.weekday === 2),
  });
  const jasmani = s.filter((x) => x.subject === "JASMANI");
  assert.equal(jasmani.filter((x) => x.date).length, 4); // 4 Selasa
  assert.equal(jasmani.filter((x) => !x.date).length, 8);
});

test("slot khusus tingkat: Kelas A dan B bisa beda jam", () => {
  const slots = [
    ...DEFAULT_WEEKLY_SLOTS.filter((x) => x.subject !== "AKADEMIK"),
    ...[1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startTime: "08:00", endTime: "10:00", subject: "AKADEMIK" as const, level: "C" as const })),
    ...[1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startTime: "08:00", endTime: "10:00", subject: "AKADEMIK" as const, level: "A" as const })),
    ...[1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startTime: "15:30", endTime: "17:30", subject: "AKADEMIK" as const, level: "B" as const })),
  ];
  const b = buildSchedule({ startDate: d("2027-01-04"), durationMonths: 2, level: "B", items: polri, slots });
  assert.equal(b.find((x) => x.month === 1 && x.subject === "AKADEMIK")!.startTime, "08:00");
  assert.equal(b.find((x) => x.month === 2 && x.subject === "AKADEMIK")!.startTime, "15:30");
});

test("aturan buka konten", () => {
  const last = d("2027-07-03");
  assert.equal(accessState({ date: d("2027-01-05") }, d("2027-01-04"), last), "terkunci");
  assert.equal(accessState({ date: d("2027-01-04") }, d("2027-01-04"), last), "terbuka");
  assert.equal(accessState({ date: d("2027-01-04") }, d("2027-03-01"), last), "terbuka");
  assert.equal(accessState({ date: d("2027-01-04") }, d("2027-07-04"), last), "berakhir");
  assert.equal(accessState({ date: null }, d("2027-03-01"), last), "terkunci");
});

test("sementara: paket 12 bulan = bulan 7–11 pendalaman (ulang Modul 1–5), bulan 12 simulasi seleksi", () => {
  assert.deepEqual(monthSource(7, 6, 12), { month: 2, phase: "PENDALAMAN" });
  assert.deepEqual(monthSource(11, 6, 12), { month: 6, phase: "PENDALAMAN" });
  assert.deepEqual(monthSource(12, 6, 12), { month: null, phase: "SIMULASI" });
  assert.deepEqual(monthSource(6, 6, 12), { month: 6, phase: null });
  const s = buildSchedule({ startDate: d("2027-01-04"), durationMonths: 12, level: "B", items: polri, slots: DEFAULT_WEEKLY_SLOTS });
  const months = new Set(s.map((x) => x.month));
  assert.equal(months.size, 12);
  assert.ok(s.filter((x) => x.month === 9).every((x) => x.phase === "PENDALAMAN"));
  const sim = s.filter((x) => x.month === 12);
  assert.ok(sim.length > 0 && sim.every((x) => x.phase === "SIMULASI" && x.kind !== "MATERI"));
  // Kunci tetap unik walau materi diulang.
  assert.equal(new Set(s.map((x) => x.key)).size, s.length);
  // Semua pertemuan masih dalam masa akses paket.
  const last = accessUntil(d("2027-01-04"), 12);
  assert.ok(s.every((x) => !x.date || x.date <= last));
});

test("sementara: paket padat 3 bulan memuat materi 6 bulan (bulan belajar 2 minggu)", () => {
  const s = buildSchedule({ startDate: d("2027-01-04"), durationMonths: 3, level: "A", items: polri, slots: DEFAULT_WEEKLY_SLOTS, pace: 2 });
  assert.equal(s.length, 288);
  assert.equal(s.filter((x) => !x.date).length, 0);
  assert.ok(s.every((x) => x.date! <= accessUntil(d("2027-01-04"), 3)));
  // Bulan belajar 2 dimulai 2 minggu setelah tanggal mulai.
  const m2 = s.filter((x) => x.month === 2).map((x) => x.date!.getTime());
  assert.equal(dateKey(new Date(Math.min(...m2))), "2027-01-18");
});

test("sementara: matrikulasi 2 minggu per bulan tertinggal, maks. 3 bulan", () => {
  assert.equal(lateMonths(d("2027-01-04"), d("2027-01-04")), 0);
  assert.equal(lateMonths(d("2027-01-04"), d("2027-01-20")), 1);
  assert.equal(lateMonths(d("2027-01-04"), d("2027-03-29")), 3);
  assert.equal(MAX_LATE_DAYS, 84);
  const joinedAt = d("2027-03-01"); // masuk bulan belajar ke-3 (56 hari terlambat = 2 bulan)
  const s = buildSchedule({ startDate: d("2027-01-04"), durationMonths: 12, level: "C", items: polri, slots: DEFAULT_WEEKLY_SLOTS, joinedAt });
  const matr = s.filter((x) => x.phase === "MATRIKULASI");
  assert.equal(matr.length, 96); // bulan 1–2 (48 + 48 pertemuan)
  assert.ok(matr.every((x) => x.date! >= joinedAt && x.date! < addDays(joinedAt, 28) && x.startTime === null));
  // Tidak ada pertemuan yang tanggalnya sebelum siswa bergabung.
  assert.ok(s.every((x) => !x.date || x.date >= joinedAt));
});
