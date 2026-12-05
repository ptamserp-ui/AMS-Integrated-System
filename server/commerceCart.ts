import type { ProdukWebsite } from '../src/types';
import { hargaJualItem } from '../src/utils/productCatalogPrimitives';

type RecordValue = Record<string, unknown>;
export interface CommerceInventory {
  stock: unknown;
  recalls: unknown;
  licenses: unknown;
  bins: unknown;
}

export class CartValidationError extends Error {
  constructor(public readonly code: string, message: string, public readonly status = 400) {
    super(message);
  }
}

const object = (value: unknown): value is RecordValue =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));
const records = (value: unknown): RecordValue[] => {
  if (!Array.isArray(value) || !value.every(object)) {
    throw new CartValidationError('INVENTORY_UNAVAILABLE', 'Data stok belum siap diverifikasi.', 503);
  }
  return value;
};
const text = (value: unknown): string => typeof value === 'string' ? value.trim() : '';
const dateIsCurrent = (value: unknown, today: string): boolean => {
  const date = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date && date >= today;
};

export function quoteCommerceCart(
  input: unknown,
  catalog: ProdukWebsite[],
  inventory: CommerceInventory,
  today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date())
) {
  if (!object(input) || Object.keys(input).some((key) => !['items', 'coupon'].includes(key)) ||
      !Array.isArray(input.items) || input.items.length > 30 ||
      (input.coupon !== undefined && (typeof input.coupon !== 'string' || input.coupon.length > 100))) {
    throw new CartValidationError('INVALID_CART', 'Data keranjang tidak valid.');
  }
  if (typeof input.coupon === 'string' && input.coupon.trim()) {
    throw new CartValidationError('COUPON_UNAVAILABLE', 'Kupon belum tersedia untuk toko.', 503);
  }
  if (input.items.length === 0) return { items: [], subtotalIdr: 0, discountIdr: 0, totalIdr: 0 };
  const stock = records(inventory.stock);
  const recalls = records(inventory.recalls);
  const licenses = records(inventory.licenses);
  const bins = records(inventory.bins);
  if (recalls.some((row) => typeof row.status !== 'string' || !text(row.nomorBatchTerdampak))) {
    throw new CartValidationError('INVENTORY_UNAVAILABLE', 'Data recall belum siap diverifikasi.', 503);
  }
  const seen = new Set<string>();
  const skuTotals = new Map<string, number>();
  const skuLicenses = new Map<string, string>();
  let subtotal = 0;
  const items = input.items.map((row: unknown) => {
    if (!object(row) || Object.keys(row).some((key) => !['productId', 'variantId', 'quantity'].includes(key)) ||
        typeof row.productId !== 'string' || !row.productId || row.productId.length > 100 ||
        typeof row.variantId !== 'string' || row.variantId.length > 100 ||
        typeof row.quantity !== 'number' || !Number.isSafeInteger(row.quantity) ||
        row.quantity < 1 || row.quantity > 1000000) {
      throw new CartValidationError('INVALID_ITEM', 'Produk atau jumlah keranjang tidak valid.');
    }
    const identity = JSON.stringify([row.productId, row.variantId]);
    if (seen.has(identity)) throw new CartValidationError('DUPLICATE_ITEM', 'Produk dan varian tidak boleh berulang.');
    seen.add(identity);
    const product = catalog.find((item) => item.id === row.productId && item.isActive);
    const variants = product?.varianSku ?? [];
    const variant = variants.length ? variants.find((item) => item.id === row.variantId) : undefined;
    if (!product || (variants.length > 0 && !variant) || (variants.length === 0 && row.variantId !== '')) {
      throw new CartValidationError('PRODUCT_UNAVAILABLE', 'Produk atau varian tidak tersedia.', 409);
    }
    const chosen = variant ?? product;
    const sku = text(chosen.kodeSKU).toUpperCase();
    const nie = text(chosen.nomorIzinEdar).toUpperCase();
    const price = hargaJualItem(chosen);
    if (!sku || !nie || chosen.statusIzinEdar !== 'Aktif' || price === undefined) {
      throw new CartValidationError('PRODUCT_UNAVAILABLE', 'SKU, izin edar atau harga jual belum diverifikasi.', 409);
    }
    const matches = licenses.filter((item) => text(item.nomorIzinEdar).toUpperCase() === nie);
    if (matches.length !== 1 || matches[0].status !== 'Aktif' || !dateIsCurrent(matches[0].tanggalKedaluwarsa, today)) {
      throw new CartValidationError('PRODUCT_UNAVAILABLE', 'Izin edar produk belum siap.', 409);
    }
    if (skuLicenses.has(sku) && skuLicenses.get(sku) !== nie) {
      throw new CartValidationError('PRODUCT_UNAVAILABLE', 'SKU memiliki izin edar yang tidak konsisten.', 409);
    }
    skuLicenses.set(sku, nie);
    const quantity = (skuTotals.get(sku) ?? 0) + row.quantity;
    if (!Number.isSafeInteger(quantity)) throw new CartValidationError('INVALID_CART', 'Jumlah keranjang terlalu besar.');
    skuTotals.set(sku, quantity);
    const lineTotal = price * row.quantity;
    subtotal += lineTotal;
    if (!Number.isSafeInteger(lineTotal) || !Number.isSafeInteger(subtotal)) {
      throw new CartValidationError('INVALID_CART', 'Nilai keranjang terlalu besar.');
    }
    return {
      productId: product.id, variantId: row.variantId, name: product.nama,
      sku, quantity: row.quantity, priceIdr: price, lineTotalIdr: lineTotal
    };
  });
  for (const [sku, quantity] of skuTotals) {
    let available = 0;
    for (const row of stock) {
      if (text(row.kodeSKU).toUpperCase() !== sku) continue;
      const matchingBins = bins.filter((item) => text(item.id) && text(item.id) === text(row.binId));
      const recalled = recalls.some((item) => item.status !== 'Ditutup' &&
        text(row.nomorBatch) && text(item.nomorBatchTerdampak).toUpperCase().includes(text(row.nomorBatch).toUpperCase()));
      const expectedNie = skuLicenses.get(sku);
      if (!expectedNie || text(row.nomorIzinEdar).toUpperCase() !== expectedNie ||
          row.statusStok !== 'AVAILABLE' || row.statusFEFO === 'Kedaluwarsa' ||
          !dateIsCurrent(row.tanggalKedaluwarsa, today) || !text(row.nomorBatch) ||
          text(row.nomorSerial) || row.jalur === 'B' || row.tipeLacak === 'SERIAL_NUMBER' ||
          recalled || matchingBins.length !== 1 || matchingBins[0].statusZona !== 'RELEASED') continue;
      const count = row.jumlahStok;
      const reserved = row.qtyDipesan ?? 0;
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 ||
          typeof reserved !== 'number' || !Number.isSafeInteger(reserved) || reserved < 0) {
        throw new CartValidationError('INVENTORY_UNAVAILABLE', 'Data stok belum siap diverifikasi.', 503);
      }
      available += Math.max(0, count - reserved);
      if (!Number.isSafeInteger(available)) throw new CartValidationError('INVENTORY_UNAVAILABLE', 'Data stok tidak valid.', 503);
    }
    if (quantity > available) {
      throw new CartValidationError('INSUFFICIENT_STOCK', 'Jumlah melebihi stok yang dapat diverifikasi.', 409);
    }
  }
  return { items, subtotalIdr: subtotal, discountIdr: 0, totalIdr: subtotal };
}
