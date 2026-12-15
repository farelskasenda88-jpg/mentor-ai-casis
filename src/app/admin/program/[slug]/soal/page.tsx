import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { isAdminRole, requireRole } from "@/lib/auth";
import { loadProgramForStaff } from "@/lib/akses";
import { SUBJECTS, SUBJECT_LABEL, type Subject } from "@/lib/jadwal";
import { asOptions } from "@/lib/kuis-db";
import { AppShell } from "@/components/app-shell";
import { ProgramNav } from "@/components/program-nav";
import { Card, Notice, toneCls } from "@/components/ui";
import { QuestionBulkForm, QuestionImportForm, QuestionManualForm } from "../../../tangan-forms";

export const metadata: Metadata = { title: "Bank soal" };

const TYPE_LABEL = { PG: "PG", PG_KOMPLEKS: "PG kompleks", POIN: "Berpoin", ESSAY: "Essay" } as const;
const PER_PAGE = 50;

export default async function BankSoalPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ bidang?: string; kategori?: string; status?: string; hal?: string; cari?: string }>;
}) {
  const user = await requireRole("ADMIN", "PELATIH");
  const program = await loadProgramForStaff((await params).slug, user);
  if (!program) notFound();
  const sp = await searchParams;

  const stats = await db.question.groupBy({
    by: ["subject", "category", "active"],
    where: { programId: program.id },
    _count: true,
    orderBy: [{ subject: "asc" }, { category: "asc" }],
  });
  const subject = SUBJECTS.find((s) => s === sp.bidang?.toUpperCase()) as Subject | undefined;
  // Bawaan: tampilkan semua soal (aktif dan nonaktif) supaya soal nonaktif mudah ditemukan lalu diaktifkan.
  const status = sp.status === "nonaktif" ? false : sp.status === "aktif" ? true : undefined;
  const page = Math.max(1, Number(sp.hal) || 1);
  const where: Prisma.QuestionWhereInput = {
    programId: program.id,
    ...(subject ? { subject } : {}),
    ...(sp.kategori ? { category: sp.kategori } : {}),
    ...(status !== undefined ? { active: status } : {}),
    ...(sp.cari ? { text: { contains: sp.cari.slice(0, 80), mode: "insensitive" as const } } : {}),
  };
  const [total, questions] = await Promise.all([
    db.question.count({ where }),
    db.question.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { _count: { select: { assessments: true } } },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const qs = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { bidang: sp.bidang, kategori: sp.kategori, status: sp.status, cari: sp.cari, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : "?";
  };
  const groups = new Map<string, { subject: Subject; category: string; active: number; inactive: number }>();
  for (const s of stats) {
    const k = `${s.subject}|${s.category}`;
    const g = groups.get(k) ?? { subject: s.subject, category: s.category, active: 0, inactive: 0 };
    if (s.active) g.active += s._count;
    else g.inactive += s._count;
    groups.set(k, g);
  }

  return (
    <AppShell user={user} wide>
      <ProgramNav slug={program.slug} name={program.name} active="soal" isAdmin={isAdminRole(user.role)} />

      <div className="grid gap-4 md:grid-cols-3">
        <div className={`flex flex-col gap-3 overflow-hidden rounded-2xl border border-line bg-white md:col-span-2 ${toneCls("daftar")}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
            <h2 className="font-bold">Isi bank soal</h2>
            <span className="text-xs text-muted">Klik kategori untuk melihat soalnya</span>
          </div>
          {groups.size === 0 ? (
            <p className="px-4 pb-4 text-sm text-muted">Belum ada soal. Impor file template di samping.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-surface text-xs tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2.5">BIDANG</th>
                    <th className="px-4 py-2.5">KATEGORI</th>
                    <th className="px-4 py-2.5">AKTIF</th>
                    <th className="px-4 py-2.5">NONAKTIF</th>
                  </tr>
                </thead>
                <tbody>
                  {[...groups.values()].map((g) => (
                    <tr key={`${g.subject}|${g.category}`} className="border-t border-line">
                      <td className="px-4 py-2.5">{SUBJECT_LABEL[g.subject]}</td>
                      <td className="px-4 py-2.5 font-semibold">
                        <Link
                          href={qs({ bidang: g.subject.toLowerCase(), kategori: g.category, hal: undefined, status: undefined })}
                          className="text-brand-600 underline"
                        >
                          {g.category}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">{g.active}</td>
                      <td className="px-4 py-2.5">{g.inactive || "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <Card tone="isi" className="flex flex-col gap-3">
          <h2 className="font-bold">Impor soal</h2>
          <a
            href="/admin/template-bank-soal.xlsx"
            className="flex min-h-11 items-center justify-center gap-2 rounded-lg border-2 border-brand-600 bg-white px-3 text-sm font-bold text-brand-600"
          >
            Unduh template Excel (dengan kolom Poin A–E)
          </a>
          <p className="text-xs text-muted">
            Di template ada contoh tiap cara penilaian dan lembar &quot;Petunjuk&quot;. Template lama dari Drive &quot;BANK
            SOAL MENTOR AI&quot; juga tetap bisa dipakai. Soal yang sama (teks & opsi sama) diperbarui, tidak dobel; jadi
            untuk memberi poin pada soal lama, cukup isi kolom Poin A–E lalu impor ulang.
          </p>
          <QuestionImportForm programId={program.id} />
        </Card>
      </div>

      <details id="tambah-manual" className={`rounded-2xl border border-line bg-white p-4 ${toneCls("isi")}`}>
        <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2">
          <span className="font-bold">Tambah soal satu per satu (tanpa Excel)</span>
          <span className="text-xs text-muted">Klik untuk membuka formulir</span>
        </summary>
        <div className="pt-3">
          <QuestionManualForm programId={program.id} categories={[...new Set(stats.map((s) => s.category))]} />
        </div>
      </details>

      <Card tone="daftar" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-bold">
            Daftar soal · {total}
            {sp.kategori && ` · ${sp.kategori}`}
          </h2>
          <div className="flex gap-3 text-sm">
            {(["semua", "aktif", "nonaktif"] as const).map((s) => (
              <Link
                key={s}
                href={qs({ status: s === "semua" ? undefined : s, hal: undefined })}
                className={`font-semibold ${(sp.status ?? "semua") === s ? "text-ink" : "text-brand-600 underline"}`}
              >
                {s[0].toUpperCase() + s.slice(1)}
              </Link>
            ))}
            {(sp.kategori || sp.bidang) && (
              <Link href="?" className="font-semibold text-brand-600 underline">
                Hapus filter
              </Link>
            )}
          </div>
        </div>
        <form className="flex gap-2">
          {sp.bidang && <input type="hidden" name="bidang" value={sp.bidang} />}
          {sp.kategori && <input type="hidden" name="kategori" value={sp.kategori} />}
          {sp.status && <input type="hidden" name="status" value={sp.status} />}
          <input
            name="cari"
            defaultValue={sp.cari ?? ""}
            placeholder="Cari teks soal…"
            aria-label="Cari teks soal"
            className="h-11 grow rounded-xl border border-[#c9d2e3] px-3 text-sm"
          />
          <button className="h-11 rounded-xl border border-[#c9d2e3] bg-white px-4 text-sm font-semibold">Cari</button>
        </form>
        {questions.length === 0 ? (
          <p className="text-sm text-muted">Tidak ada soal.</p>
        ) : (
          <QuestionBulkForm count={questions.length}>
            <ol className="flex flex-col divide-y divide-line">
            {questions.map((q, i) => {
              const options = asOptions(q.options);
              const hasImage = !!q.imageId || options.some((o) => o.imageId);
              const topPoints = Math.max(0, ...options.map((o) => o.points ?? 0));
              return (
                <li key={q.id} className="flex gap-3 py-3 text-sm">
                  <input
                    type="checkbox"
                    name="ids"
                    value={q.id}
                    aria-label={`Pilih soal nomor ${(page - 1) * PER_PAGE + i + 1}`}
                    className="mt-0.5 size-5 shrink-0 accent-brand-600"
                  />
                  <div className="flex min-w-0 grow flex-col gap-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="text-xs font-bold text-muted">
                      #{(page - 1) * PER_PAGE + i + 1} · {SUBJECT_LABEL[q.subject]} · {q.category} · {TYPE_LABEL[q.type]}
                      {q.type !== "POIN" && ` · bobot ${q.weight}`}
                      {hasImage && " · bergambar"} · dipakai di {q._count.assessments} kuis
                    </span>
                    <span className="flex items-center gap-3">
                      <Link href={`/admin/program/${program.slug}/soal/${q.id}`} className="text-sm font-semibold text-brand-600 underline">
                        Ubah
                      </Link>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${q.active ? "bg-ok-50 text-ok-700" : "bg-surface text-muted"}`}
                      >
                        {q.active ? "Aktif" : "Nonaktif"}
                      </span>
                    </span>
                  </div>
                  {q.missingImages.length > 0 && (
                    <p className="rounded-lg bg-warn-50 px-2.5 py-1.5 text-xs font-semibold text-warn-800">
                      Menunggu gambar: {q.missingImages.join(", ")}. Impor ulang file Excel-nya bersama gambar ini; soal
                      akan aktif otomatis.
                    </p>
                  )}
                  <p className="leading-relaxed whitespace-pre-line">{q.text}</p>
                  {q.imageId && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/berkas/${q.imageId}`} alt="Gambar soal" className="max-h-48 w-fit rounded-lg border border-line" />
                  )}
                  {options.length > 0 && (
                    <ul className="grid gap-1 sm:grid-cols-2">
                      {options.map((o) => {
                        const right =
                          q.type === "POIN" ? topPoints > 0 && o.points === topPoints : (q.answer ?? "").split(",").includes(o.label);
                        return (
                          <li key={o.label} className={right ? "font-bold text-ok-700" : "text-[#33405a]"}>
                            {o.label}. {o.text || (o.imageId ? "(gambar)" : "")}
                            {o.points != null && <span className="text-muted"> · {o.points} poin</span>}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {q.type === "ESSAY" && q.answer && <p className="text-xs text-muted">Contoh jawaban: {q.answer}</p>}
                  {q.explanation && <p className="text-xs text-muted">Pembahasan: {q.explanation}</p>}
                  </div>
                </li>
              );
            })}
            </ol>
          </QuestionBulkForm>
        )}
        {pages > 1 && (
          <nav aria-label="Halaman" className="flex items-center justify-between text-sm">
            {page > 1 ? (
              <Link href={qs({ hal: String(page - 1) })} className="font-semibold text-brand-600 underline">
                ← Sebelumnya
              </Link>
            ) : (
              <span />
            )}
            <span className="text-muted">
              Halaman {page} dari {pages}
            </span>
            {page < pages ? (
              <Link href={qs({ hal: String(page + 1) })} className="font-semibold text-brand-600 underline">
                Berikutnya →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </Card>
      <Notice tone="info">
        Soal yang membutuhkan gambar tetapi gambarnya belum diunggah otomatis disimpan nonaktif dan diberi tanda
        &quot;Menunggu gambar&quot;, supaya tidak muncul rusak di kuis siswa. Soal itu baru bisa diaktifkan setelah
        gambarnya diunggah.
      </Notice>
    </AppShell>
  );
}
