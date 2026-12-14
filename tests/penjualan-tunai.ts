/* Regresi penjualan TUNAI: invoice → cetak (pelunasan via terimaFromPelanggan)
 * harus membentuk J5 (D Kas / K Piutang) sehingga saldo Piutang di buku besar
 * sama dengan total invoice yang belum lunas. Langkah DB identik dengan
 * generateInvoiceAndCutStock + markCashInvoicePaidOnPrint.
 * Satu transaksi yang SELALU di-rollback — data tidak berubah.
 *   node --env-file=.env.local --import tsx tests/penjualan-tunai.ts
 */
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { db, pool, type Transaction } from "@/db";
import { recordStockOut } from "@/services/stock";
import { createJournalEntry } from "@/services/journal";
import { generateDocNumber } from "@/services/numbering";
import { terimaFromPelanggan } from "@/services/payment";

const saldoAkun = async (tx: Transaction, kode: string) =>
  Number((await tx.execute(sql`
    SELECT COALESCE(SUM(jl.debit - jl.kredit), 0) AS s FROM journal_lines jl
    JOIN accounts a ON a.id = jl.account_id WHERE a.kode = ${kode}`)).rows[0]!.s);
const piutangBelumLunas = async (tx: Transaction) =>
  Number((await tx.execute(sql`
    SELECT COALESCE(SUM(total), 0) AS s FROM invoices
    WHERE status = 'posted' AND status_bayar = 'belum'`)).rows[0]!.s);

const BATAL = new Error("__rollback__");

async function main() {
  try {
    await db.transaction(async (tx) => {
      const total = 100000;
      const kasAwal = await saldoAkun(tx, "1-100");
      const selisihAwal = (await saldoAkun(tx, "1-200")) - (await piutangBelumLunas(tx));

      const userId = Number((await tx.execute(sql`SELECT id FROM users LIMIT 1`)).rows[0]!.id);
      const customerId = Number((await tx.execute(sql`SELECT id FROM customers LIMIT 1`)).rows[0]!.id);
      const productId = Number((await tx.execute(sql`
        INSERT INTO products (sku, nama, satuan, harga_jual, stok_saat_ini, harga_pokok_rata_rata, stok_minimum, aktif)
        VALUES ('UJI-TUNAI', 'Produk Uji Tunai', 'pcs', ${total}, 10, 60000, 0, true) RETURNING id`)).rows[0]!.id);
      const soId = Number((await tx.execute(sql`
        INSERT INTO sales_orders (nomor, customer_id, tanggal, status, total, metode_pembayaran, uang_diterima, dibuat_oleh)
        VALUES ('SO-UJI-TUNAI', ${customerId}, CURRENT_DATE, 'confirmed', ${total}, 'cash', ${total}, ${userId})
        RETURNING id`)).rows[0]!.id);
      await tx.execute(sql`INSERT INTO sales_order_items (so_id, product_id, qty, harga_satuan, subtotal)
        VALUES (${soId}, ${productId}, 1, ${total}, ${total})`);

      // generateInvoiceAndCutStock
      const nomor = await generateDocNumber(tx, "INV");
      const invoiceId = Number((await tx.execute(sql`
        INSERT INTO invoices (nomor, so_id, tanggal, jatuh_tempo, total, total_hpp, status)
        VALUES (${nomor}, ${soId}, CURRENT_DATE, CURRENT_DATE + 30, ${total}, 0, 'posted') RETURNING id`)).rows[0]!.id);
      const { hppTotal } = await recordStockOut(tx, { productId, qty: 1, refType: "invoice", refId: invoiceId, keterangan: nomor });
      assert.equal(Number(hppTotal), 60000);
      await createJournalEntry(tx, { tanggal: new Date(), keterangan: `Penjualan ${nomor}`, refType: "invoice", refId: invoiceId, userId,
        lines: [{ accountCode: "1-200", debit: total, kredit: 0 }, { accountCode: "4-100", debit: 0, kredit: total }] });

      // markCashInvoicePaidOnPrint
      const bayar = await terimaFromPelanggan(tx, { invoiceId, tanggal: new Date(), jumlah: total, metode: "kas", userId });
      console.log("pembayaran    :", bayar.nomor);

      const selisih = (await saldoAkun(tx, "1-200")) - (await piutangBelumLunas(tx));
      console.log("selisih piutang buku besar vs invoice belum lunas:", selisih - selisihAwal, "(harap 0)");
      assert.equal(selisih, selisihAwal, "Piutang buku besar tidak cocok dengan invoice belum lunas");
      assert.equal((await saldoAkun(tx, "1-100")) - kasAwal, total, "Kas tidak bertambah sebesar penjualan");
      const st = (await tx.execute(sql`SELECT status_bayar FROM invoices WHERE id = ${invoiceId}`)).rows[0]!;
      assert.equal(st.status_bayar, "lunas");

      // Cetak ulang tidak boleh mencatat pembayaran kedua.
      await assert.rejects(
        () => terimaFromPelanggan(tx, { invoiceId, tanggal: new Date(), jumlah: total, metode: "kas", userId }),
        /sudah dilunasi/,
      );
      console.log("LULUS — kas bertambah, piutang nol, pembayaran tidak ganda. Membatalkan transaksi…");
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
