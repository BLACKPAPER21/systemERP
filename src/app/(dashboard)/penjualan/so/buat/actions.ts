"use server";

import { revalidatePath } from "next/cache";
import { and, asc, eq, gte, sql } from "drizzle-orm";

import { db } from "@/db";
import { customers, products } from "@/db/schema/master";
import { salesOrderItems, salesOrders } from "@/db/schema/sales";
import { requireRole } from "@/lib/auth-guard";
import { logAudit } from "@/services/audit";

export interface FormCustomerOption {
  id: number;
  nama: string;
}

export interface FormProductOption {
  id: number;
  nama: string;
  hargaJual: number;
  stok: number;
}

export interface FormOptionsResult {
  success: boolean;
  customers: FormCustomerOption[];
  products: FormProductOption[];
}

export interface CreateSOItemInput {
  productId: number | string;
  qty: number;
  harga: number;
  subtotal?: number;
}

export interface CreateSOInput {
  customerId: number | string;
  tanggal?: string | null;
  total?: number;
  metodePembayaran?: "cash" | "utang" | string;
  uangDiterima?: number;
  uangKembalian?: number;
  jumlahCicilan?: number;
  tenggat?: string | null;
  bayarAwal?: number;
  sisaPiutang?: number;
  items: CreateSOItemInput[];
}

export interface CreateSOResult {
  success: boolean;
  error?: string;
  id?: number;
  nomor?: string;
  pembayaran?: {
    metodePembayaran: "cash" | "utang";
    uangDiterima: number;
    uangKembalian: number;
    jumlahCicilan: number;
    tenggat: string | null;
    bayarAwal: number;
    sisaPiutang: number;
  };
}

function toFiniteNumber(val: unknown, fallback = 0): number {
  if (val === null || val === undefined || val === "") return fallback;
  const cleaned = typeof val === "string" ? val.replace(/,/g, "").trim() : val;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function extractStokProduk(rec: Record<string, unknown>): number {
  const candidates = [
    rec.stokSaatIni,
    rec.stok_saat_ini,
    rec.stok,
    rec.stokGudang,
    rec.stok_gudang,
    rec.saldoStok,
    rec.saldo_stok,
    rec.jumlahStok,
    rec.jumlah_stok,
    rec.qty,
  ];

  for (const val of candidates) {
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return toFiniteNumber(val, 0);
    }
  }

  return 0;
}

function extractHargaJualProduk(rec: Record<string, unknown>): number {
  const candidates = [
    rec.hargaJual,
    rec.harga_jual,
    rec.harga,
    rec.hargaSatuan,
    rec.harga_satuan,
  ];

  for (const val of candidates) {
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return toFiniteNumber(val, 0);
    }
  }

  return 0;
}

function tanggalHariIniIso(): string {
  return new Date().toISOString().split("T")[0];
}

function formatNomorSO(tanggalIso: string, urutan: number): string {
  const compactDate = tanggalIso.replace(/-/g, "");
  return `SO-${compactDate}-${String(urutan).padStart(4, "0")}`;
}

export async function getFormOptions(): Promise<FormOptionsResult> {
  try {
    await requireRole(["owner", "sales"]);

    const customerRows = await db
      .select({
        id: customers.id,
        nama: customers.nama,
        aktif: customers.aktif,
      })
      .from(customers)
      .orderBy(asc(customers.nama));

    const activeCustomers: FormCustomerOption[] = customerRows
      .filter((c) => c.aktif !== false)
      .map((c) => ({
        id: Number(c.id),
        nama: String(c.nama ?? ""),
      }));

    const productRows = await db.select().from(products).orderBy(asc(products.nama));

    const formattedProducts: FormProductOption[] = productRows
      .filter((p) => {
        const rec = p as Record<string, unknown>;
        return rec.aktif !== false;
      })
      .map((p) => {
        const rec = p as Record<string, unknown>;
        return {
          id: Number(p.id),
          nama: String(p.nama ?? ""),
          hargaJual: extractHargaJualProduk(rec),
          stok: extractStokProduk(rec),
        };
      });

    return {
      success: true,
      customers: activeCustomers,
      products: formattedProducts,
    };
  } catch (error) {
    console.error("Gagal memuat opsi form Sales Order:", error);
    return {
      success: false,
      customers: [],
      products: [],
    };
  }
}

export async function createSO(input: CreateSOInput): Promise<CreateSOResult> {
  try {
    const sesi = await requireRole(["owner", "sales"]);

    const customerIdNum = toFiniteNumber(input?.customerId, NaN);
    if (!Number.isFinite(customerIdNum) || customerIdNum <= 0) {
      return { success: false, error: "Pelanggan tidak valid." };
    }

    const rawItems = Array.isArray(input?.items) ? input.items : [];
    if (rawItems.length === 0) {
      return { success: false, error: "Minimal harus ada satu item barang pada Sales Order." };
    }

    const normalizedItems: Array<{
      productId: number;
      qty: number;
      harga: number;
      subtotal: number;
    }> = [];

    for (const item of rawItems) {
      const productId = toFiniteNumber(item?.productId, NaN);
      const qty = Math.floor(toFiniteNumber(item?.qty, 0));
      const harga = toFiniteNumber(item?.harga, 0);

      if (!Number.isFinite(productId) || productId <= 0 || qty <= 0 || harga < 0) {
        return {
          success: false,
          error: "Setiap baris produk harus memilih produk valid dengan qty > 0 dan harga >= 0.",
        };
      }

      normalizedItems.push({
        productId,
        qty,
        harga,
        subtotal: qty * harga,
      });
    }

    const computedTotal = normalizedItems.reduce((sum, item) => sum + item.subtotal, 0);
    if (computedTotal <= 0) {
      return { success: false, error: "Total tagihan Sales Order harus lebih dari 0." };
    }

    const tanggalBersih =
      typeof input?.tanggal === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.tanggal.trim())
        ? input.tanggal.trim()
        : tanggalHariIniIso();

    const metode: "cash" | "utang" =
      input?.metodePembayaran === "utang" ? "utang" : "cash";

    const uangDiterima =
      metode === "cash" ? Math.max(0, toFiniteNumber(input?.uangDiterima, 0)) : 0;
    const uangKembalian =
      metode === "cash" ? Math.max(0, uangDiterima - computedTotal) : 0;

    if (metode === "cash" && uangDiterima < computedTotal) {
      return {
        success: false,
        error: "Nominal uang cash pelanggan kurang dari total tagihan Sales Order.",
      };
    }

    const jumlahCicilan =
      metode === "utang"
        ? Math.max(1, Math.floor(toFiniteNumber(input?.jumlahCicilan, 1)))
        : 1;
    const tenggat =
      metode === "utang" &&
      typeof input?.tenggat === "string" &&
      input.tenggat.trim().length > 0
        ? input.tenggat.trim()
        : null;
    const bayarAwal =
      metode === "utang" ? Math.max(0, toFiniteNumber(input?.bayarAwal, 0)) : 0;
    const sisaPiutang =
      metode === "utang" ? Math.max(0, computedTotal - bayarAwal) : 0;

    if (metode === "utang" && bayarAwal >= computedTotal) {
      return {
        success: false,
        error: "Bayar awal tidak boleh sama dengan atau melebihi total tagihan untuk skema utang.",
      };
    }

    const [pelanggan] = await db
      .select({ id: customers.id, aktif: customers.aktif })
      .from(customers)
      .where(eq(customers.id, customerIdNum));

    if (!pelanggan || pelanggan.aktif === false) {
      return {
        success: false,
        error: "Pelanggan tidak ditemukan atau sudah nonaktif.",
      };
    }

    const soCols = salesOrders as unknown as Record<string, unknown>;
    const itemCols = salesOrderItems as unknown as Record<string, unknown>;

    const hasil = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(741852)`);

      const existingOrders = await tx
        .select({ id: salesOrders.id })
        .from(salesOrders)
        .where(and(gte(salesOrders.id, 1)));

      const urutanBerikutnya = existingOrders.length + 1;
      const nomorSO = formatNomorSO(tanggalBersih, urutanBerikutnya);

      const orderPayload: Record<string, unknown> = {
        nomor: nomorSO,
        customerId: customerIdNum,
        tanggal: tanggalBersih,
        total: String(computedTotal),
        status: "draft",
      };

      if (soCols.metodePembayaran) orderPayload.metodePembayaran = metode;
      if (soCols.uangDiterima) orderPayload.uangDiterima = String(uangDiterima);
      if (soCols.uangKembalian) orderPayload.uangKembalian = String(uangKembalian);
      if (soCols.jumlahCicilan) orderPayload.jumlahCicilan = jumlahCicilan;
      if (soCols.tenggat) orderPayload.tenggat = tenggat;
      if (soCols.bayarAwal) orderPayload.bayarAwal = String(bayarAwal);
      if (soCols.sisaPiutang) orderPayload.sisaPiutang = String(sisaPiutang);
      if (soCols.createdBy && sesi?.userId) orderPayload.createdBy = sesi.userId;
      if (soCols.dibuatOleh && sesi?.userId) orderPayload.dibuatOleh = sesi.userId;

      const [insertedOrder] = await tx
        .insert(salesOrders)
        .values(orderPayload as typeof salesOrders.$inferInsert)
        .returning({
          id: salesOrders.id,
          nomor: salesOrders.nomor,
        });

      const orderId = insertedOrder!.id;

      for (const item of normalizedItems) {
        await tx
          .select({ id: products.id })
          .from(products)
          .where(eq(products.id, item.productId));

        const itemPayload: Record<string, unknown> = {
          productId: item.productId,
          qty: item.qty,
          subtotal: String(item.subtotal),
        };

        if (itemCols.salesOrderId) itemPayload.salesOrderId = orderId;
        if (itemCols.soId) itemPayload.soId = orderId;
        if (itemCols.harga) itemPayload.harga = String(item.harga);
        if (itemCols.hargaSatuan) itemPayload.hargaSatuan = String(item.harga);

        await tx
          .insert(salesOrderItems)
          .values(itemPayload as typeof salesOrderItems.$inferInsert);
      }

      return {
        id: orderId,
        nomor: insertedOrder?.nomor ?? nomorSO,
      };
    });

    try {
      await logAudit(db as unknown as Parameters<typeof logAudit>[0], {
        userId: sesi?.userId,
        aksi: "create",
        entitas: "sales_orders",
        entitasId: hasil.id,
        detail: {
          nomor: hasil.nomor,
          customerId: customerIdNum,
          total: computedTotal,
          metodePembayaran: metode,
        },
      });
    } catch (auditError) {
      console.error("Audit log SO gagal dicatat:", auditError);
    }

    revalidatePath("/penjualan/so");
    revalidatePath("/penjualan/so/buat");

    return {
      success: true,
      id: hasil.id,
      nomor: hasil.nomor,
      pembayaran: {
        metodePembayaran: metode,
        uangDiterima,
        uangKembalian,
        jumlahCicilan,
        tenggat,
        bayarAwal,
        sisaPiutang,
      },
    };
  } catch (error) {
    console.error("Gagal membuat Sales Order:", error);
    const detailError =
      error instanceof Error && error.message
        ? `Terjadi kesalahan saat menyimpan Sales Order: ${error.message}`
        : "Terjadi kesalahan saat menyimpan Sales Order.";
    return {
      success: false,
      error: detailError,
    };
  }
}