import { test } from "node:test";
import assert from "node:assert/strict";
import { POLRI_PRICES, currentPrice } from "./paket";

test("12 paket Polri: 3 jenis kelas × 4 durasi", () => {
  assert.equal(POLRI_PRICES.length, 12);
  assert.equal(new Set(POLRI_PRICES.map((p) => `${p.mode}-${p.months}`)).size, 12);
});

test("harga perintis berlaku sampai 31 Jan 2027 (inklusif)", () => {
  const pkg = { priceRupiah: 2_199_000, promoPriceRupiah: 999_000, promoUntil: new Date(Date.UTC(2027, 0, 31)) };
  assert.deepEqual(currentPrice(pkg, new Date(Date.UTC(2027, 0, 31))), { price: 999_000, promo: true });
  assert.deepEqual(currentPrice(pkg, new Date(Date.UTC(2027, 1, 1))), { price: 2_199_000, promo: false });
  assert.deepEqual(currentPrice({ ...pkg, promoPriceRupiah: null }, new Date(Date.UTC(2027, 0, 1))), {
    price: 2_199_000,
    promo: false,
  });
});
