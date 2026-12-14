/* Validasi createSO tanpa database.
 *   node --import tsx tests/validasi-so.ts
 */
import assert from "node:assert/strict";
import { skemaSO } from "@/lib/validations/penjualan";
import { formatDesimal, subtotalItem, totalItem } from "@/lib/validations/pembelian";

const dasar = { customerId: "1", tanggal: "2026-12-14", items: [{ productId: "1", qty: 2 }] };
const ok = (v: unknown) => skemaSO.safeParse(v).success;

assert.ok(ok(dasar), "payload tunai minimal harus lolos");
assert.ok(ok({ ...dasar, metodePembayaran: "utang", tenggat: "2027-01-14", bayarAwal: 50000 }));

assert.ok(!ok({ ...dasar, items: [] }), "tanpa barang");
assert.ok(!ok({ ...dasar, items: [{ productId: 1, qty: 0 }] }), "qty 0");
assert.ok(!ok({ ...dasar, items: [{ productId: 1, qty: -3 }] }), "qty negatif");
assert.ok(!ok({ ...dasar, items: [{ productId: "x", qty: 1 }] }), "productId bukan angka");
assert.ok(!ok({ ...dasar, tanggal: "2026-02-30" }), "tanggal mustahil");
assert.ok(!ok({ ...dasar, metodePembayaran: "utang" }), "utang tanpa tenggat");
assert.ok(!ok({ ...dasar, metodePembayaran: "gratis" }), "metode tak dikenal");
assert.ok(!ok({ ...dasar, bayarAwal: -1 }), "DP negatif");

// Harga/total kiriman browser dibuang: server menghitung sendiri.
const hasil = skemaSO.parse({ ...dasar, total: 1, items: [{ productId: 1, qty: 2, harga: 1, subtotal: 1 }] });
assert.ok(!("total" in hasil), "total dari klien harus dibuang");
assert.deepEqual(hasil.items[0], { productId: 1, qty: 2 });

// 2,5 × Rp16.000 + 1 × Rp7.999,99 = Rp47.999,99
const total = totalItem([subtotalItem((2.5).toFixed(2), "16000.00"), subtotalItem((1).toFixed(2), "7999.99")]);
assert.equal(total, "47999.99");
assert.equal(formatDesimal(subtotalItem("2.50", "16000.00")), "40000.00");

console.log("LULUS — validasi SO dan perhitungan total server.");
