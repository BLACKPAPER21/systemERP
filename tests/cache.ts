/* Uji aturan CacheMemori tanpa database.
 * Jalankan: node --import tsx tests/cache.ts
 */
import assert from "node:assert/strict";

import { CacheMemori } from "../src/db/cache";

async function main() {
  const c = new CacheMemori();

  // Simpan lalu baca; hasil berupa salinan (mutasi pemanggil tidak merusak cache).
  assert.equal(await c.get("k1"), undefined);
  await c.put("k1", [{ id: 1 }], ["products"]);
  const r = (await c.get("k1")) as { id: number }[];
  assert.deepEqual(r, [{ id: 1 }]);
  r.push({ id: 2 });
  assert.deepEqual(await c.get("k1"), [{ id: 1 }]);

  // Aturan 1: penulisan ke tabel menghapus cache yang membacanya, tabel lain aman.
  await c.get("k2");
  await c.put("k2", [{ n: 1 }], ["customers"]);
  await c.onMutate({ tables: "products" });
  assert.equal(await c.get("k1"), undefined);
  assert.deepEqual(await c.get("k2"), [{ n: 1 }]);

  // Aturan 3: bacaan yang dimulai sebelum penulisan tidak boleh disimpan.
  const c3 = new CacheMemori();
  await c3.get("lama");
  await c3.onMutate({ tables: "invoices" });
  await c3.put("lama", [{ total: 0 }], ["invoices"]);
  assert.equal(await c3.get("lama"), undefined);

  // Aturan 2 & 3: di dalam transaksi cache mati; selama transaksi yang menulis
  // belum selesai, bacaan dari luar tidak disimpan.
  const c2 = new CacheMemori();
  await c2.get("luar");
  await c2.put("luar", [{ v: "lama" }], ["payments"]);
  let lanjut!: () => void;
  const tahan = new Promise<void>((s) => (lanjut = s));
  const tx = c2.dalamTransaksi(async () => {
    assert.equal(await c2.get("luar"), undefined, "cache tidak dipakai di dalam transaksi");
    await c2.onMutate({ tables: "payments" });
    await tahan;
  });
  await new Promise((s) => setTimeout(s, 10));
  await c2.get("baru");
  await c2.put("baru", [{ v: "sebelum-commit" }], ["payments"]);
  assert.equal((c2 as unknown as { entri: Map<string, unknown> }).entri.has("baru"), false, "tidak menyimpan saat tabel sedang ditulis");
  lanjut();
  await tx;
  await c2.get("baru");
  await c2.put("baru", [{ v: "sesudah-commit" }], ["payments"]);
  assert.deepEqual(await c2.get("baru"), [{ v: "sesudah-commit" }]);

  // Catatan bacaan yatim (kueri gagal, tanpa put) tidak mengunci kunci selamanya.
  const c4 = new CacheMemori();
  const asliNow = Date.now;
  await c4.get("yatim");
  await c4.dalamTransaksi(() => c4.onMutate({ tables: "users" }));
  Date.now = () => asliNow() + 31_000;
  try {
    await c4.get("yatim");
    await c4.put("yatim", [{ ok: true }], ["users"]);
    assert.deepEqual(await c4.get("yatim"), [{ ok: true }]);
  } finally {
    Date.now = asliNow;
  }

  // Bentuk asli dari driver node-postgres: objek Result berisi fungsi parser.
  const c5 = new CacheMemori();
  const hasilPg = { rows: [[1, "a"]], _parsers: [(v: string) => parseInt(v, 10)] };
  await c5.get("pg");
  await c5.put("pg", hasilPg, ["users"]);
  const dariCache = (await c5.get("pg")) as unknown as typeof hasilPg;
  assert.deepEqual(dariCache.rows, [[1, "a"]]);
  dariCache.rows[0][1] = "diubah";
  assert.deepEqual(((await c5.get("pg")) as unknown as typeof hasilPg).rows, [[1, "a"]]);

  console.log("PASS cache: simpan/salin, invalidasi per tabel, transaksi, bacaan basi ditolak");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
