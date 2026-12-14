/* Regresi penjualan: invoice → pelunasan (terimaFromPelanggan) harus menjaga
 * saldo Piutang di buku besar = total sisa piutang invoice yang belum lunas.
 *   1. TUNAI  — cetak invoice melunasi penuh (markCashInvoicePaidOnPrint).
 *   2. UTANG  — DP dicatat saat invoice dibuat (generateInvoiceAndCutStock),
 *               lalu cicilan sampai lunas.
 * Langkah DB identik dengan Server Action-nya. Satu transaksi yang SELALU
 * di-rollback — data tidak berubah.
 *   node --env-file=.env.local --import tsx tests/penjualan.ts
 */
import assert from "node:assert/strict";
import { and, eq, sql } from "drizzle-orm";
import { db, pool, type Transaction } from "@/db";
import { invoices } from "@/db/schema";
import { recordStockOut } from "@/services/stock";
import { createJournalEntry } from "@/services/journal";
import { generateDocNumber } from "@/services/numbering";
import { sisaPiutangSql, terimaFromPelanggan } from "@/services/payment";

const saldoAkun = async (tx: Transaction, kode: string) =>
  Number((await tx.execute(sql`
    SELECT COALESCE(SUM(jl.debit - jl.kredit), 0) AS s FROM journal_lines jl
    JOIN accounts a ON a.id = jl.account_id WHERE a.kode = ${kode}`)).rows[0]!.s);
const totalSisaPiutang = async (tx: Transaction) =>
  (await tx.select({ s: sisaPiutangSql }).from(invoices)
    .where(and(eq(invoices.status, "posted"), eq(invoices.statusBayar, "belum"))))
    .reduce((t, r) => t + Number(r.s), 0);
const sisaInvoice = async (tx: Transaction, id: number) =>
  Number((await tx.select({ s: sisaPiutangSql }).from(invoices).where(eq(invoices.id, id)))[0]!.s);
const statusBayar = async (tx: Transaction, id: number) =>
  (await tx.select({ s: invoices.statusBayar }).from(invoices).where(eq(invoices.id, id)))[0]!.s;

/* Selisih buku besar vs sub-ledger harus tetap sama dengan sebelum uji. */
async function cekSeimbang(tx: Transaction, awal: number, tahap: string) {
  const selisih = (await saldoAkun(tx, "1-200")) - (await totalSisaPiutang(tx));
  assert.equal(selisih, awal, `${tahap}: Piutang buku besar ≠ sisa piutang invoice`);
}

/* SO confirmed + invoice + J3/J4, persis generateInvoiceAndCutStock. */
async function buatInvoice(tx: Transaction, ctx: { userId: number; customerId: number; productId: number },
  nomorSo: string, total: number, metode: "cash" | "utang", bayarAwal: number) {
  const soId = Number((await tx.execute(sql`
    INSERT INTO sales_orders (nomor, customer_id, tanggal, status, total, metode_pembayaran, uang_diterima, bayar_awal, dibuat_oleh)
    VALUES (${nomorSo}, ${ctx.customerId}, CURRENT_DATE, 'confirmed', ${total}, ${metode},
            ${metode === "cash" ? total : 0}, ${bayarAwal}, ${ctx.userId})
    RETURNING id`)).rows[0]!.id);
  await tx.execute(sql`INSERT INTO sales_order_items (so_id, product_id, qty, harga_satuan, subtotal)
    VALUES (${soId}, ${ctx.productId}, 1, ${total}, ${total})`);

  const nomor = await generateDocNumber(tx, "INV");
  const invoiceId = Number((await tx.execute(sql`
    INSERT INTO invoices (nomor, so_id, tanggal, jatuh_tempo, total, total_hpp, status)
    VALUES (${nomor}, ${soId}, CURRENT_DATE, CURRENT_DATE + 30, ${total}, 0, 'posted') RETURNING id`)).rows[0]!.id);
  const { hppTotal } = await recordStockOut(tx, { productId: ctx.productId, qty: 1, refType: "invoice", refId: invoiceId, keterangan: nomor });
  await createJournalEntry(tx, { tanggal: new Date(), keterangan: `Penjualan ${nomor}`, refType: "invoice", refId: invoiceId, userId: ctx.userId,
    lines: [{ accountCode: "1-200", debit: total, kredit: 0 }, { accountCode: "4-100", debit: 0, kredit: total }] });
  await createJournalEntry(tx, { tanggal: new Date(), keterangan: `HPP ${nomor}`, refType: "invoice_hpp", refId: invoiceId, userId: ctx.userId,
    lines: [{ accountCode: "5-100", debit: Number(hppTotal), kredit: 0 }, { accountCode: "1-300", debit: 0, kredit: Number(hppTotal) }] });
  if (metode === "utang" && bayarAwal > 0) {
    await terimaFromPelanggan(tx, { invoiceId, tanggal: new Date(), jumlah: bayarAwal, metode: "kas", userId: ctx.userId });
  }
  return invoiceId;
}

const BATAL = new Error("__rollback__");

async function main() {
  try {
    await db.transaction(async (tx) => {
      const awal = (await saldoAkun(tx, "1-200")) - (await totalSisaPiutang(tx));
      const ctx = {
        userId: Number((await tx.execute(sql`SELECT id FROM users LIMIT 1`)).rows[0]!.id),
        customerId: Number((await tx.execute(sql`SELECT id FROM customers LIMIT 1`)).rows[0]!.id),
        productId: Number((await tx.execute(sql`
          INSERT INTO products (sku, nama, satuan, harga_jual, stok_saat_ini, harga_pokok_rata_rata, stok_minimum, aktif)
          VALUES ('UJI-JUAL', 'Produk Uji Penjualan', 'pcs', 100000, 10, 60000, 0, true) RETURNING id`)).rows[0]!.id),
      };
      const bayar = (invoiceId: number, jumlah: number) =>
        terimaFromPelanggan(tx, { invoiceId, tanggal: new Date(), jumlah, metode: "kas", userId: ctx.userId });

      // 1. TUNAI
      let kas = await saldoAkun(tx, "1-100");
      const tunai = await buatInvoice(tx, ctx, "SO-UJI-TUNAI", 100000, "cash", 0);
      await bayar(tunai, 100000); // cetak invoice
      assert.equal(await statusBayar(tx, tunai), "lunas");
      assert.equal((await saldoAkun(tx, "1-100")) - kas, 100000, "tunai: Kas tidak bertambah");
      await cekSeimbang(tx, awal, "tunai");
      await assert.rejects(() => bayar(tunai, 100000), /sudah dilunasi/);
      console.log("TUNAI  : lunas saat cetak, kas +100.000, cetak ulang ditolak");

      // 2. UTANG dengan DP 30.000 lalu dua cicilan
      kas = await saldoAkun(tx, "1-100");
      const utang = await buatInvoice(tx, ctx, "SO-UJI-UTANG", 100000, "utang", 30000);
      assert.equal(await sisaInvoice(tx, utang), 70000, "DP tidak mengurangi sisa piutang");
      assert.equal((await saldoAkun(tx, "1-100")) - kas, 30000, "DP tidak masuk Kas");
      assert.equal(await statusBayar(tx, utang), "belum");
      await cekSeimbang(tx, awal, "setelah DP");

      await bayar(utang, 50000);
      assert.equal(await sisaInvoice(tx, utang), 20000);
      assert.equal(await statusBayar(tx, utang), "belum");
      await cekSeimbang(tx, awal, "cicilan 1");

      await assert.rejects(() => bayar(utang, 20001), /tidak melebihi sisa/);
      await assert.rejects(() => bayar(utang, 0), /lebih dari 0/);

      await bayar(utang, 20000);
      assert.equal(await sisaInvoice(tx, utang), 0);
      assert.equal(await statusBayar(tx, utang), "lunas");
      assert.equal((await saldoAkun(tx, "1-100")) - kas, 100000, "total kas utang ≠ nilai invoice");
      await cekSeimbang(tx, awal, "lunas");
      console.log("UTANG  : DP 30.000 → sisa 70.000 → cicilan 50.000 → 20.000 → lunas; lebih bayar ditolak");

      console.log("LULUS — buku besar Piutang selalu = sisa piutang invoice. Membatalkan transaksi…");
      throw BATAL;
    });
  } catch (e) {
    if (e !== BATAL) throw e;
    console.log("Transaksi dibatalkan, database tidak berubah.");
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error("GAGAL:", e);
  process.exit(1);
});
