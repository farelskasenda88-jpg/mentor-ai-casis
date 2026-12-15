import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDateOnly } from "./date";
import type { ScheduledSession } from "./jadwal";
import { buildIcs, buildTeachingIcs, calendarUrls, teachingSessions, foldLine, icsText, monthGrid, sessionsByDate, weekDates, witaToIcsUtc } from "./kalender";

const d = (s: string) => parseDateOnly(s)!;

function sesi(over: Partial<ScheduledSession>): ScheduledSession {
  return {
    key: "item1:1",
    itemId: "item1",
    part: 1,
    parts: 1,
    month: 1,
    subject: "AKADEMIK",
    kind: "MATERI",
    module: "Kelas C",
    topic: "Bahasa Indonesia",
    subtopic: null,
    emphasis: null,
    date: d("2026-12-14"),
    startTime: "08:00",
    endTime: "09:30",
    room: null,
    phase: null,
    ...over,
  };
}

test("minggu dimulai Senin", () => {
  const w = weekDates(d("2026-12-13")); // Minggu
  assert.equal(w[0].toISOString().slice(0, 10), "2026-12-07");
  assert.equal(w[6].toISOString().slice(0, 10), "2026-12-13");
});

test("kotak kalender Desember 2026: 1 Des = Selasa, 5 baris", () => {
  const g = monthGrid(2026, 11);
  assert.equal(g.length, 5);
  assert.equal(g[0][0].toISOString().slice(0, 10), "2026-11-30");
  assert.equal(g.at(-1)!.at(-1)!.toISOString().slice(0, 10), "2027-01-03");
});

test("pertemuan dikelompokkan per tanggal dan diurut jam", () => {
  const m = sessionsByDate([sesi({ key: "a", startTime: "10:15" }), sesi({ key: "b" }), sesi({ key: "c", date: null })]);
  assert.deepEqual(m.get("2026-12-14")!.map((x) => x.key), ["b", "a"]);
  assert.equal(m.size, 1);
});

test("jam WITA diubah ke UTC (WITA = UTC+8)", () => {
  assert.equal(witaToIcsUtc(d("2026-12-14"), "08:00"), "20261214T000000Z");
  assert.equal(witaToIcsUtc(d("2026-12-14"), "06:30"), "20261213T223000Z");
});

test("teks ICS di-escape dan baris panjang dilipat", () => {
  assert.equal(icsText("a,b;c\nd"), "a\\,b\\;c\\nd");
  const folded = foldLine("SUMMARY:" + "x".repeat(200));
  for (const l of folded.split("\r\n")) assert.ok(new TextEncoder().encode(l).length <= 75);
});

test("file ICS: acara berjam, sepanjang hari, dan dibatasi masa akses", () => {
  const ics = buildIcs({
    sessions: [
      sesi({ room: "Ruang 1" }),
      sesi({ key: "m:1", startTime: null, endTime: null, phase: "MATRIKULASI", date: d("2026-12-15") }),
      sesi({ key: "lewat:1", date: d("2027-02-01") }),
    ],
    lastDay: d("2027-01-31"),
    uidPrefix: "enr1",
    appUrl: "https://mentoraicasis.com",
    now: new Date("2026-12-11T00:00:00Z"),
  });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.equal(ics.match(/BEGIN:VEVENT/g)!.length, 2);
  assert.match(ics, /DTSTART:20261214T000000Z\r\nDTEND:20261214T013000Z/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261215\r\nDTEND;VALUE=DATE:20261216/);
  assert.match(ics, /SUMMARY:Akademik: Bahasa Indonesia/);
  assert.match(ics, /LOCATION:Ruang 1/);
  assert.doesNotMatch(ics, /UID:enr1-lewat/);
});

test("alamat langganan Google dan iPhone", () => {
  const u = calendarUrls("https://mentoraicasis.com", "abc");
  assert.equal(u.https, "https://mentoraicasis.com/kalender/abc.ics");
  assert.equal(u.webcal, "webcal://mentoraicasis.com/kalender/abc.ics");
  assert.ok(u.google.startsWith("https://calendar.google.com/calendar/render?cid=webcal%3A%2F%2F"));
});

test("kalender mengajar: siswa di jam & materi yang sama digabung, matrikulasi dilewati", () => {
  const list = teachingSessions([
    { classId: "k1", className: "Angkatan 1", level: "A", sessions: [sesi({}), sesi({ key: "m", phase: "MATRIKULASI" })] },
    { classId: "k1", className: "Angkatan 1", level: "B", sessions: [sesi({})] },
    { classId: "k1", className: "Angkatan 1", level: "C", sessions: [sesi({ itemId: "item2", key: "item2:1" })] },
  ]);
  assert.equal(list.length, 2);
  assert.equal(list[0].students + list[1].students, 3);
  const merged = list.find((x) => x.students === 2)!;
  assert.deepEqual(merged.levels, ["A", "B"]);
  const ics = buildTeachingIcs({ sessions: list, appUrl: "https://mentoraicasis.com" });
  assert.match(ics, /X-WR-CALNAME:Jadwal Mengajar Mentor AI/);
  assert.match(ics, /SUMMARY:Akademik: Bahasa Indonesia · Angkatan 1/);
  assert.match(ics, /2 siswa \(tingkat A\/B\)/);
});
