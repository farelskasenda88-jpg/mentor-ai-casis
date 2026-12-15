import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLandingGroups, shortRupiah } from "./landing";
import { normalizePhone } from "./phone";

const base = { promoPriceRupiah: null, promoLabel: null, promoUntil: null, intensive: false };

test("paket disusun per jenis kelas, harga perintis dipakai selama masih berlaku", () => {
  const until = new Date(Date.UTC(2027, 0, 31));
  const pkgs = [
    { ...base, id: "o6", durationMonths: 6, deliveryMode: "ONLINE" as const, priceRupiah: 2_199_000, promoPriceRupiah: 999_000, promoLabel: "Harga perintis", promoUntil: until },
    { ...base, id: "o1", durationMonths: 1, deliveryMode: "ONLINE" as const, priceRupiah: 499_000 },
    { ...base, id: "t3p", durationMonths: 3, deliveryMode: "TATAP_MUKA" as const, priceRupiah: 3_000_000, intensive: true },
  ];
  const groups = buildLandingGroups(pkgs, new Date(Date.UTC(2026, 11, 15)));
  assert.equal(groups.length, 1); // paket padat tidak ditampilkan di kartu
  assert.deepEqual(groups[0].cards.map((c) => c.id), ["o1", "o6"]);
  const six = groups[0].cards[1];
  assert.equal(six.price, 999_000);
  assert.equal(six.oldPrice, 2_199_000);
  assert.equal(six.perMonth, 167_000);
  assert.equal(six.best, true);
  assert.equal(groups[0].cards[0].perMonth, null);

  const after = buildLandingGroups(pkgs, new Date(Date.UTC(2027, 1, 1)));
  assert.equal(after[0].cards[1].price, 2_199_000);
  assert.equal(after[0].cards[1].oldPrice, null);
});

test("angka pendek di kartu harga", () => {
  assert.equal(shortRupiah(999_000), "Rp999rb");
  assert.equal(shortRupiah(1_299_000), "Rp1.299rb");
  assert.equal(shortRupiah(20_000_000), "Rp20jt");
  assert.equal(shortRupiah(1_500_000), "Rp1,5jt");
  assert.equal(shortRupiah(12_900_000), "Rp12,9jt");
});

test("nomor WA admin dari pemilik", () => {
  assert.equal(normalizePhone("0813 4188 9769"), "6281341889769");
});
