import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDateOnly } from "./date";
import { accessUntil, type ScheduledSession } from "./jadwal";
import {
  currentStudyMonth,
  formatRange,
  formatShort,
  greeting,
  nextTryout,
  sessionStatus,
  studyProgress,
  weeksOfMonth,
} from "./siswa";

const d = (s: string) => parseDateOnly(s)!;

function sesi(key: string, date: string | null, extra: Partial<ScheduledSession> = {}): ScheduledSession {
  return {
    key,
    itemId: key,
    part: 1,
    parts: 1,
    month: 1,
    subject: "AKADEMIK",
    kind: "MATERI",
    module: "Kelas C",
    topic: key,
    subtopic: null,
    emphasis: null,
    date: date ? d(date) : null,
    startTime: "08:00",
    endTime: "10:00",
    room: null,
    phase: null,
    ...extra,
  } as ScheduledSession;
}

test("kemajuan masa belajar: hari ke-11 dari 182", () => {
  const start = d("2026-11-23");
  const last = accessUntil(start, 6); // 22 Mei 2027
  const p = studyProgress(start, last, d("2026-12-03"));
  assert.equal(p.day, 11);
  assert.equal(p.total, 181);
  assert.equal(p.notStarted, false);
  assert.equal(studyProgress(start, last, d("2026-11-20")).notStarted, true);
  assert.equal(studyProgress(start, last, d("2027-06-01")).ended, true);
});

test("status pertemuan: hari ini, terbuka, terkunci, berakhir", () => {
  const last = d("2026-12-31");
  const today = d("2026-12-06");
  assert.equal(sessionStatus(sesi("a", "2026-12-06"), today, last), "hari-ini");
  assert.equal(sessionStatus(sesi("a", "2026-12-01"), today, last), "terbuka");
  assert.equal(sessionStatus(sesi("a", "2026-12-07"), today, last), "terkunci");
  assert.equal(sessionStatus(sesi("a", null), today, last), "belum-terjadwal");
  assert.equal(sessionStatus(sesi("a", "2026-12-01"), d("2027-01-01"), last), "berakhir");
});

test("bulan belajar berjalan dan pembagian minggu", () => {
  const start = d("2026-11-23");
  assert.equal(currentStudyMonth(start, d("2026-12-03"), 6), 1);
  assert.equal(currentStudyMonth(start, d("2026-12-21"), 6), 2); // hari ke-29
  assert.equal(currentStudyMonth(start, d("2028-01-01"), 6), 6);
  assert.equal(currentStudyMonth(start, d("2026-11-01"), 6), 1);

  const list = [sesi("a", "2026-11-23"), sesi("b", "2026-12-01"), sesi("c", "2026-12-15")];
  const weeks = weeksOfMonth(list, start, accessUntil(start, 6), 1, d("2026-12-03"));
  assert.equal(weeks.length, 4);
  assert.deepEqual(
    weeks.map((w) => [w.state, w.sessions.length]),
    [
      ["selesai", 1],
      ["berjalan", 1],
      ["terkunci", 0],
      ["terkunci", 1],
    ],
  );
  assert.equal(formatRange(weeks[1].from, weeks[1].to), "30 Nov–6 Des");
  assert.equal(formatRange(weeks[0].from, weeks[0].to), "23–29 Nov");
});

test("paket 1 bulan: minggu dipotong di hari terakhir akses", () => {
  const start = d("2026-02-01");
  const weeks = weeksOfMonth([], start, accessUntil(start, 1), 1, d("2026-02-01")); // akses s.d. 28 Feb
  assert.equal(weeks.length, 4);
  assert.equal(weeks[3].to.toISOString().slice(0, 10), "2026-02-28");
});

test("try out berikutnya", () => {
  const list = [
    sesi("a", "2026-12-01", { kind: "TRYOUT" }),
    sesi("b", "2026-12-10"),
    sesi("c", "2026-12-19", { kind: "TRYOUT" }),
  ];
  assert.equal(nextTryout(list, d("2026-12-03"))?.key, "c");
  assert.equal(nextTryout(list, d("2026-12-20")), null);
});

test("sapaan memakai jam WITA dan tanggal pendek bahasa Indonesia", () => {
  assert.equal(greeting(new Date("2026-12-06T00:30:00Z")), "Selamat pagi"); // 08.30 WITA
  assert.equal(greeting(new Date("2026-12-06T12:00:00Z")), "Selamat malam"); // 20.00 WITA
  assert.match(formatShort(d("2026-12-07")), /Sen.*7 Des/);
});
