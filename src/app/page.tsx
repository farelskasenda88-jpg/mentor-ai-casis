import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, homePathFor } from "@/lib/auth";
import { db } from "@/lib/db";
import { todayDate } from "@/lib/jadwal";
import { adminWhatsapp } from "@/lib/atur-sandi";
import { formatDateId } from "@/lib/date";
import { formatPhone } from "@/lib/phone";
import { PERINTIS, PERINTIS_SISA_KURSI, formatRupiah } from "@/lib/paket";
import { buildLandingGroups, MODE_INFO } from "@/lib/landing";
import { GALERI_ALUMNI, TESTIMONI } from "@/lib/testimoni";
import Image from "next/image";
import { Logo } from "@/components/ui";
import { LandingPaket } from "@/components/landing-paket";

export const metadata: Metadata = {
  title: { absolute: "Mentor AI · Bimbingan seleksi Polri, TNI, CPNS bersama Rumah Binlat" },
  description:
    "Mentor AI, ruang belajar online Rumah Binlat sejak 2013. Jadwal, materi, kuis, dan tryout terbuka otomatis sesuai paket. Lihat paket dan harga.",
};

const PROGRAM_ICON: Record<string, [string, string]> = {
  polri: ["🚓", "bg-[#fde3e3]"],
  tni: ["🎖️", "bg-[#e2ebfa]"],
  "akpol-akmil": ["⭐", "bg-[#fff4cc]"],
  "sekolah-kedinasan": ["🏛️", "bg-[#eee]"],
  cpns: ["🏛️", "bg-[#fff4cc]"],
  "sma-taruna-nusantara": ["🎓", "bg-[#e2ebfa]"],
  smart: ["📘", "bg-[#fde3e3]"],
  satpam: ["🛡️", "bg-[#eee]"],
};

const FITUR: { icon: string; bg: string; title: string; text: string; soon?: boolean }[] = [
  { icon: "📅", bg: "bg-[#fde3e3]", title: "Jadwal otomatis", text: "Jadwal belajar terbuka sendiri sesuai tanggal mulai. Bisa ditambahkan ke Google Calendar atau kalender iPhone." },
  { icon: "📚", bg: "bg-[#fff4cc]", title: "Materi per pertemuan", text: "Modul dan bahan belajar dari silabus Rumah Binlat, terbuka bertahap sesuai jadwal." },
  { icon: "📝", bg: "bg-[#e2ebfa]", title: "Kuis & tryout bernilai otomatis", text: "Nilai langsung keluar, lengkap dengan pembahasan. Tryout boleh diulang dan soalnya diacak." },
  { icon: "🎯", bg: "bg-[#eee]", title: "Tes kecermatan psikotes", text: "Latihan kolom angka, huruf, dan simbol seperti tes Polri, lengkap dengan grafik hasil." },
  { icon: "📈", bg: "bg-[#fde3e3]", title: "Laporan progres & peringkat", text: "Pantau perkembangan nilai dan posisimu dari waktu ke waktu." },
  { icon: "🤖", bg: "bg-[#fff4cc]", title: "Tutor AI", text: "Tanya materi kapan saja, dijawab dari bahan belajar Rumah Binlat.", soon: true },
];

const FAQ: [string, string][] = [
  ["Kapan paket saya mulai?", "Tanggal mulai diatur admin setelah pembayaran. Kelas mandiri bisa mulai kapan saja, kelas angkatan mulai bersama sesuai tanggal kelas."],
  ["Apa bedanya Online, Hybrid, dan Tatap muka?", "Online belajar lewat Zoom dari mana saja. Hybrid gabungan tatap muka di Manado dan online. Tatap muka penuh belajar langsung di kantor Rumah Binlat. Semuanya mendapat akses Mentor AI."],
  ["Apakah bisa dibuka di HP?", "Bisa. Mentor AI dibuka lewat browser HP dan bisa dipasang seperti aplikasi di layar utama."],
  ["Siswa masih di bawah 18 tahun, bagaimana?", "Boleh mendaftar. Akun aktif setelah ada persetujuan orang tua atau wali, dan pembayaran dilakukan oleh orang tua atau wali."],
  ["Bagaimana dengan data pribadi siswa?", "Data siswa dilindungi sesuai UU Pelindungan Data Pribadi dan tidak dibagikan ke pihak lain."],
];

const btn = "inline-flex h-12 items-center justify-center whitespace-nowrap rounded-xl border-2 px-6 font-bold";

/**
 * Landing page: halaman depan untuk pengunjung yang belum masuk (profil, program, fitur, paket & harga).
 * Siswa/staf yang sudah masuk langsung diarahkan ke berandanya. Harga SELALU dari database paket.
 */
export default async function Home() {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user));

  const today = todayDate();
  const [programs, polri] = await Promise.all([
    db.program.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { slug: true, name: true, description: true, _count: { select: { packages: { where: { active: true } } } } },
    }),
    db.program.findUnique({
      where: { slug: "polri" },
      select: {
        name: true,
        packages: {
          where: { active: true },
          select: {
            id: true,
            durationMonths: true,
            deliveryMode: true,
            priceRupiah: true,
            promoPriceRupiah: true,
            promoLabel: true,
            promoUntil: true,
            intensive: true,
          },
        },
      },
    }),
  ]);
  const groups = buildLandingGroups(polri?.packages ?? [], today);
  const anyPromo = groups.some((g) => g.cards.some((c) => c.oldPrice != null));
  const promoNote = anyPromo ? `untuk 100 pendaftar pertama atau sampai ${formatDateId(PERINTIS.until)}.` : null;
  const months = [...new Set(groups.flatMap((g) => g.cards.map((c) => c.months)))].sort((a, b) => a - b);
  const wa = adminWhatsapp();
  const waHref = wa
    ? `https://wa.me/${wa}?text=${encodeURIComponent("Halo admin Mentor AI Rumah Binlat, saya ingin bertanya tentang paket belajar.")}`
    : null;

  return (
    <div className="bg-white text-rb-black">
      {/* Bagian atas */}
      <header className="sticky top-0 z-20 border-b border-[#eee] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-5 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="rounded-full ring-[3px] ring-rb-yellow">
              <Logo size={40} />
            </span>
            <span className="flex flex-col leading-none">
              <b className="text-lg font-extrabold">Mentor AI</b>
              <span className="mt-1 bg-rb-black px-1.5 py-px text-[9px] font-extrabold tracking-[0.22em] text-rb-yellow">
                RUMAH BINLAT
              </span>
            </span>
          </Link>
          <nav className="ml-auto hidden gap-6 text-[15px] font-semibold text-[#333] lg:flex">
            <a href="#program" className="hover:text-rb-red">Program</a>
            <a href="#fitur" className="hover:text-rb-red">Fitur</a>
            <a href="#harga" className="hover:text-rb-red">Paket &amp; Harga</a>
            <a href="#alumni" className="hover:text-rb-red">Alumni</a>
            <a href="#tanya-jawab" className="hover:text-rb-red">Tanya Jawab</a>
          </nav>
          <div className="ml-auto flex gap-2 lg:ml-0">
            <Link href="/masuk" className="inline-flex h-10 items-center rounded-xl border-2 border-rb-black bg-white px-4 text-sm font-bold hover:bg-[#f3f3f3]">
              Masuk
            </Link>
            <Link href="/daftar" className="inline-flex h-10 items-center rounded-xl border-2 border-rb-black bg-rb-yellow px-4 text-sm font-bold hover:brightness-95">
              Daftar
            </Link>
          </div>
        </div>
      </header>

      {/* Pembuka */}
      <section className="relative overflow-hidden py-10 sm:py-16">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute -right-10 -top-16 h-32 w-[70%] -skew-y-6 bg-rb-red sm:h-52 sm:w-[46%]" />
          <div className="absolute -right-10 top-[3.3rem] h-3 w-[50%] -skew-y-6 bg-rb-yellow sm:top-[9.5rem] sm:w-[34%]" />
          <div className="absolute -bottom-8 -left-8 h-16 w-[30%] skew-y-6 bg-rb-black" />
          <div className="absolute -left-8 bottom-9 h-2 w-[20%] skew-y-6 bg-rb-blue" />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="mb-4 inline-block rounded-full border-2 border-rb-black bg-rb-yellow px-3 py-1 text-[13px] font-extrabold">
              🎖️ Pendaftaran program Polri dibuka
            </span>
            <h1 className="text-[31px] font-extrabold leading-[1.12] sm:text-[46px]">
              Persiapan seleksi <span className="text-rb-red">Polri</span> yang terarah, dari HP kamu.
            </h1>
            <p className="mb-6 mt-4 max-w-xl text-base text-[#555] sm:text-lg">
              Mentor AI adalah ruang belajar online Rumah Binlat. Jadwal, materi, kuis, dan tryout terbuka otomatis
              sesuai paket. Nilai langsung keluar, progres terpantau.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/daftar" className={`${btn} border-rb-red bg-rb-red text-white hover:bg-rb-red-700`}>
                Daftar sekarang
              </Link>
              <a href="#harga" className={`${btn} border-rb-black bg-white hover:bg-[#f3f3f3]`}>
                Lihat paket &amp; harga
              </a>
            </div>
            <div className="mt-8 grid max-w-lg grid-cols-3 gap-4 text-[11px] text-[#555] sm:text-[13px]">
              <div><b className="block text-base font-extrabold text-rb-black sm:text-2xl">Sejak 2013</b>membimbing calon abdi negara</div>
              <div><b className="block text-base font-extrabold text-rb-black sm:text-2xl">3 aspek</b>akademik, psikologi, jasmani</div>
              <div><b className="block text-base font-extrabold text-rb-black sm:text-2xl">Online</b>bisa dari seluruh Indonesia</div>
            </div>
          </div>
          {/* Contoh tampilan aplikasi di HP (gambar hiasan, bukan data siswa sungguhan) */}
          <div aria-hidden="true" className="mx-auto w-60 overflow-hidden rounded-[36px] border-[10px] border-rb-black bg-white shadow-[0_24px_60px_rgba(0,0,0,0.25)] sm:w-72">
            <div className="bg-rb-red px-4 pb-3.5 pt-5 text-white">
              <p className="text-[11px] opacity-85">Selamat pagi,</p>
              <p className="font-bold">Siswa · Polri Online 6 bln</p>
            </div>
            <div className="flex flex-col gap-2.5 bg-[#fafafa] p-3 text-xs">
              {[
                ["📅 Hari ini, 19.00 WITA", "Zoom: Tes Kecerdasan – Deret Angka"],
                ["📝 Tryout Mingguan", "Nilai keluar otomatis + pembahasan"],
                ["📈 Progres belajar", "Bulan 2 dari 6"],
                ["🎯 Kecermatan", "Latihan kolom angka siap dikerjakan"],
              ].map(([t, d], i) => (
                <div key={t} className="rounded-xl border-[1.5px] border-[#e5e5e5] bg-white px-3 py-2.5">
                  <b className="block text-[13px]">{t}</b>
                  {d}
                  {i === 2 && (
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#eee]">
                      <div className="h-full w-[38%] bg-rb-blue" />
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1.5 border-t border-[#eee] p-2.5 text-center text-[10px] font-bold">
              <span className="rounded-lg bg-[#fde3e3] py-1.5">Beranda</span>
              <span className="rounded-lg bg-[#fff4cc] py-1.5">Jadwal</span>
              <span className="rounded-lg bg-[#e2ebfa] py-1.5">Materi</span>
              <span className="rounded-lg bg-[#eee] py-1.5">Nilai</span>
            </div>
          </div>
        </div>
      </section>

      {/* Program */}
      <section id="program" className="scroll-mt-16 bg-[#f6f6f4] py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-5">
          <SecHead kicker="PROGRAM" title="Pilih tujuan seleksimu" sub="Satu aplikasi untuk semua program Rumah Binlat." />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {programs.map((p) => {
              const open = p._count.packages > 0;
              const [icon, bg] = PROGRAM_ICON[p.slug] ?? ["📘", "bg-[#eee]"];
              return (
                <div key={p.slug} className="relative rounded-2xl border-2 border-rb-black bg-white p-4 sm:p-5">
                  <span
                    className={`mb-2 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-extrabold sm:absolute sm:right-3.5 sm:top-3.5 sm:mb-0 ${
                      open ? "bg-rb-red text-white" : "bg-[#eee] text-[#666]"
                    }`}
                  >
                    {open ? "Dibuka" : "Segera"}
                  </span>
                  <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl text-xl sm:h-12 sm:w-12 sm:text-2xl ${bg}`}>
                    {icon}
                  </div>
                  <b className="text-[15px] sm:text-lg">{p.name}</b>
                  {p.description && <p className="mt-1 text-xs text-[#555] sm:text-sm">{p.description}</p>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Fitur */}
      <section id="fitur" className="scroll-mt-16 py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-5">
          <SecHead kicker="FITUR" title="Yang kamu dapat di Mentor AI" sub="Semua sudah termasuk di setiap paket." />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FITUR.map((f) => (
              <div key={f.title} className="rounded-2xl border-[1.5px] border-[#e3e3e3] bg-white p-5">
                <div className={`mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-2xl ${f.bg}`}>{f.icon}</div>
                <b className="text-[17px]">
                  {f.title}
                  {f.soon && (
                    <span className="ml-2 rounded-md bg-rb-black px-2 py-0.5 align-middle text-[11px] font-extrabold text-rb-yellow">
                      SEGERA
                    </span>
                  )}
                </b>
                <p className="mt-1.5 text-sm text-[#555]">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Paket & harga */}
      <section id="harga" className="scroll-mt-16 bg-[#f6f6f4] py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-5">
          <SecHead
            kicker="PAKET & HARGA"
            title={`Paket ${polri?.name ?? "Polri"}`}
            sub="Semua paket mencakup psikologi, akademik, dan jasmani + akses penuh Mentor AI."
          />
          <LandingPaket groups={groups} promoNote={promoNote} seats={anyPromo ? PERINTIS_SISA_KURSI : null} />

          {groups.length > 1 && (
            <div className="mt-9 overflow-x-auto rounded-2xl border-2 border-rb-black bg-white">
              <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-rb-black text-white">
                    <th className="px-3.5 py-3">Bandingkan</th>
                    {groups.map((g) => (
                      <th key={g.mode} className="px-3.5 py-3">{MODE_INFO[g.mode].tab}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="[&_td]:border-b [&_td]:border-[#eee] [&_td]:px-3.5 [&_td]:py-3 [&_td]:align-top">
                  <tr>
                    <td className="font-bold">Pertemuan</td>
                    {groups.map((g) => (
                      <td key={g.mode}>{MODE_INFO[g.mode].meeting(1)}{g.mode === "ONLINE" ? " per bulan" : ""}</td>
                    ))}
                  </tr>
                  {months.map((m) => (
                    <tr key={m}>
                      <td className="font-bold">{m} bulan</td>
                      {groups.map((g) => {
                        const c = g.cards.find((x) => x.months === m);
                        return (
                          <td key={g.mode}>
                            {!c || c.price == null ? (
                              "–"
                            ) : c.oldPrice != null ? (
                              <>
                                <s className="text-[#999]">{formatRupiah(c.oldPrice)}</s>
                                <br />
                                <b className="text-rb-red">perintis {formatRupiah(c.price)}</b>
                              </>
                            ) : (
                              formatRupiah(c.price)
                            )}
                            {c && m === 6 && g.mode !== "ONLINE" && <small className="block text-[#777]">bisa cicil 3x</small>}
                            {c && m === 12 && g.mode === "TATAP_MUKA" && (
                              <small className="block text-[#777]">6 bln tatap muka + 6 bln hybrid</small>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  <tr>
                    <td className="font-bold">Mentor AI</td>
                    {groups.map((g) => (
                      <td key={g.mode}>✓ {g.mode === "TATAP_MUKA" ? "Bonus" : "Termasuk"}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-6 grid gap-3.5 text-sm sm:grid-cols-3">
            <div className="rounded-2xl border-[1.5px] border-dashed border-[#bbb] bg-white px-4 py-3.5">
              <b className="block">🏁 Tryout nasional</b>
              Rp49.000 per tryout, paket 4x Rp149.000. Gratis untuk siswa yang punya paket aktif.
            </div>
            <div className="rounded-2xl border-[1.5px] border-dashed border-[#bbb] bg-white px-4 py-3.5">
              <b className="block">👥 Ajak teman</b>
              Teman yang kamu ajak dapat potongan 10%, kamu dapat tambahan 1 bulan akses online.
            </div>
            <div className="rounded-2xl border-[1.5px] border-dashed border-[#bbb] bg-white px-4 py-3.5">
              <b className="block">🏫 Sekolah, Polres, Pemda</b>
              Potongan 20–40% untuk 10 siswa atau lebih, dengan laporan nilai bulanan. Hubungi admin.
            </div>
          </div>
        </div>
      </section>

      {/* Cara daftar */}
      <section id="cara-daftar" className="scroll-mt-16 py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-5">
          <SecHead kicker="CARA DAFTAR" title="Mulai belajar dalam 3 langkah" />
          <div className="grid gap-6 sm:grid-cols-3">
            {[
              ["Buat akun", "Daftar dengan nomor HP. Siswa di bawah 18 tahun perlu persetujuan orang tua atau wali."],
              ["Pilih paket & bayar", "Hubungi admin lewat WhatsApp untuk memilih paket dan pembayaran."],
              ["Langsung belajar", "Jadwal, materi, dan tryout terbuka otomatis sejak tanggal mulai."],
            ].map(([t, d], i) => (
              <div key={t} className="text-center">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border-2 border-rb-black bg-rb-yellow text-2xl font-extrabold">
                  {i + 1}
                </div>
                <b className="text-[17px]">{t}</b>
                <p className="mt-1 text-sm text-[#555]">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tentang */}
      <section className="bg-[#f6f6f4] py-12 sm:py-16">
        <div className="mx-auto grid max-w-6xl items-center gap-9 px-5 lg:grid-cols-2">
          <div>
            <p className="text-xs font-extrabold tracking-[0.2em] text-rb-red">TENTANG KAMI</p>
            <h2 className="mt-1.5 text-[26px] font-extrabold leading-tight sm:text-[34px]">
              Rumah Binlat, bimbingan seleksi dari Manado
            </h2>
            <p className="mt-3 text-[#555]">
              PT Rumah Binlat Indonesia membimbing calon anggota Polri, TNI, CPNS, dan Satpam secara tatap muka sejak
              2013. Mentor AI adalah platform belajar online terbaru di bawah naungan Rumah Binlat, yang membawa cara
              belajar Rumah Binlat ke HP siswa di seluruh Indonesia dan akan terus dikembangkan dengan teknologi AI.
            </p>
          </div>
          <div className="relative overflow-hidden rounded-3xl bg-rb-black p-8 text-white">
            <div aria-hidden="true" className="absolute -right-8 -top-5 h-16 w-40 -skew-y-6 bg-rb-red" />
            <b className="block text-5xl font-extrabold leading-none text-rb-yellow">2013</b>
            <p className="mt-2 opacity-85">Tahun berdiri Rumah Binlat di Manado</p>
            <b className="mt-6 block text-3xl font-extrabold text-rb-yellow">1.000+ alumni</b>
            <p className="mt-2 opacity-85">#SIRUBI dari program Polri, TNI, Akpol/Akmil, dan Kedinasan</p>
          </div>
        </div>
      </section>

      {/* Alumni: galeri poster kelulusan + testimoni tertulis (bila sudah diisi) */}
      {(GALERI_ALUMNI.length > 0 || TESTIMONI.length > 0) && (
        <section id="alumni" className="scroll-mt-16 py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-5">
            <SecHead
              kicker="ALUMNI #SIRUBI"
              title="Mereka sudah membuktikan"
              sub="Lebih dari 1.000 alumni Rumah Binlat sejak 2013. Sebagian alumni yang lulus seleksi tahun 2023:"
            />
            {GALERI_ALUMNI.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {GALERI_ALUMNI.map((g) => (
                  <Image
                    key={g.src}
                    src={g.src}
                    alt={g.alt}
                    width={280}
                    height={351}
                    className="h-auto w-full rounded-xl border-2 border-rb-black"
                  />
                ))}
              </div>
            )}
            {TESTIMONI.length > 0 && (
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {TESTIMONI.map((t) => (
                  <figure key={t.nama} className="rounded-2xl border-2 border-rb-black bg-white p-5">
                    <blockquote className="text-sm text-[#333]">“{t.kutipan}”</blockquote>
                    <figcaption className="mt-4 border-t border-[#eee] pt-3">
                      <b className="block">{t.nama}</b>
                      <span className="text-xs font-bold text-rb-red">{t.keterangan}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
            <p className="mt-5 text-center text-sm">
              <a
                href="https://www.instagram.com/rumahbinlat/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-rb-blue underline"
              >
                Lihat testimoni lainnya di Instagram @rumahbinlat
              </a>
            </p>
          </div>
        </section>
      )}

      {/* Tanya jawab */}
      <section id="tanya-jawab" className="scroll-mt-16 py-12 sm:py-16">
        <div className="mx-auto max-w-3xl px-5">
          <SecHead kicker="TANYA JAWAB" title="Pertanyaan yang sering ditanyakan" />
          <div className="flex flex-col gap-2.5">
            {FAQ.map(([q, a], i) => (
              <details key={q} open={i === 0} className="rounded-xl border-[1.5px] border-[#ddd] bg-white px-4 py-3.5">
                <summary className="cursor-pointer font-bold">{q}</summary>
                <p className="mt-2 text-sm text-[#555]">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Ajakan akhir */}
      <section className="bg-rb-red py-12 text-center text-white sm:py-16">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-[26px] font-extrabold sm:text-[34px]">Siap mulai persiapan seleksi?</h2>
          <p className="mb-6 mt-2 opacity-90">
            {anyPromo ? "Daftar sekarang dan amankan harga perintis." : "Daftar sekarang dan mulai belajar hari ini."}
          </p>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/daftar" className={`${btn} border-rb-black bg-rb-yellow text-rb-black hover:brightness-95`}>
              Daftar sekarang
            </Link>
            <Link href="/masuk" className={`${btn} border-rb-black bg-white text-rb-black hover:bg-[#f3f3f3]`}>
              Sudah punya akun? Masuk
            </Link>
          </div>
        </div>
      </section>
      <div aria-hidden="true" className="flex h-2.5">
        <div className="w-2/3 bg-rb-yellow" />
        <div className="w-1/3 bg-rb-blue" />
      </div>
      <footer className="bg-rb-black pb-24 pt-9 text-[13px] text-[#ccc] sm:pb-7">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 sm:grid-cols-3">
          <div>
            <b className="mb-1.5 block text-white">Mentor AI · Rumah Binlat</b>
            PT Rumah Binlat Indonesia
            <br />
            Ruko Kawasan Lion Square Blok A No. 25, Sario Tumpaan, Manado
            <br />
            <a href="https://www.instagram.com/rumahbinlat/" target="_blank" rel="noopener noreferrer" className="hover:text-white">
              Instagram @rumahbinlat
            </a>
          </div>
          <div>
            <b className="mb-1.5 block text-white">Menu</b>
            <a href="#harga" className="hover:text-white">Paket &amp; Harga</a> ·{" "}
            <Link href="/masuk" className="hover:text-white">Masuk</Link> ·{" "}
            <Link href="/daftar" className="hover:text-white">Daftar</Link>
          </div>
          <div>
            <b className="mb-1.5 block text-white">Bantuan</b>
            {waHref && (
              <>
                <a href={waHref} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                  WhatsApp admin {formatPhone(wa!)}
                </a>
                <br />
              </>
            )}
            <Link href="/privasi" className="hover:text-white">Kebijakan privasi</Link>
          </div>
          <p className="border-t border-[#333] pt-3.5 text-xs text-[#999] sm:col-span-3">
            © {today.getUTCFullYear()} PT Rumah Binlat Indonesia. Mentor AI adalah merek terdaftar. Hasil seleksi
            ditentukan sepenuhnya oleh panitia resmi.
          </p>
        </div>
      </footer>

      {waHref && (
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-4 right-4 z-30 rounded-full bg-[#1f9d55] px-4 py-3 text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(0,0,0,0.25)] hover:bg-[#178246]"
          style={{ marginBottom: "env(safe-area-inset-bottom)" }}
        >
          💬 Tanya admin
        </a>
      )}
    </div>
  );
}

function SecHead({ kicker, title, sub }: { kicker: string; title: string; sub?: string }) {
  return (
    <div className="mb-8 text-center">
      <p className="text-xs font-extrabold tracking-[0.2em] text-rb-red">{kicker}</p>
      <h2 className="mt-1.5 text-[26px] font-extrabold leading-tight sm:text-[34px]">{title}</h2>
      {sub && <p className="mt-2 text-[#555]">{sub}</p>}
    </div>
  );
}

