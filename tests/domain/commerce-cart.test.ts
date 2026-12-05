import express from 'express';
import { describe, expect, it } from 'vitest';
import { quoteCommerceCart, type CommerceInventory } from '../../server/commerceCart';
import { createCommerceCatalogRouter } from '../../server/commerceCatalog';
import { buatKatalogProdukDariDaftarHarga } from '../../src/utils/productCatalog';
import { bangunKontenDefault } from '../../src/utils/website';

const original = buatKatalogProdukDariDaftarHarga()[0]!;
const variant = {
  ...original.varianSku[0]!, id: 'variant', kodeSKU: 'SKU-1', nomorIzinEdar: 'NIE-1',
  statusIzinEdar: 'Aktif', hargaJualIdr: 10000, hargaJualTerverifikasi: true
};
const product = { ...original, id: 'product', isActive: true, varianSku: [variant] };
const line = { productId: 'product', variantId: 'variant', quantity: 2 };
const stock = {
  kodeSKU: 'SKU-1', nomorIzinEdar: 'NIE-1', nomorBatch: 'BATCH-1',
  statusStok: 'AVAILABLE', statusFEFO: 'Aman', tanggalKedaluwarsa: '2030-01-01',
  binId: 'BIN-1', jumlahStok: 5, qtyDipesan: 1
};
const inventory: CommerceInventory = {
  stock: [stock],
  recalls: [],
  licenses: [{ nomorIzinEdar: 'NIE-1', status: 'Aktif', tanggalKedaluwarsa: '2030-01-01' }],
  bins: [{ id: 'BIN-1', statusZona: 'RELEASED' }]
};
const quote = (items: unknown[], source: CommerceInventory = inventory) =>
  quoteCommerceCart({ items }, [product], source, '2026-12-05');

describe('validasi keranjang toko', () => {
  it('menghitung subtotal dari harga jual server yang diverifikasi, bukan harga browser atau referensi', () => {
    expect(quote([line])).toMatchObject({
      subtotalIdr: 20000, totalIdr: 20000, items: [{ sku: 'SKU-1', priceIdr: 10000, quantity: 2 }]
    });
    expect(() => quote([{ ...line, priceIdr: 1 }])).toThrow('tidak valid');
    expect(() => quoteCommerceCart({ items: [line] }, [{
      ...product, varianSku: [{ ...variant, hargaJualTerverifikasi: false }]
    }], inventory, '2026-12-05')).toThrow('belum diverifikasi');
  });

  it('menolak jumlah melebihi stok bebas atau stok recall, karantina, zona tertutup dan serial', () => {
    expect(() => quote([{ ...line, quantity: 5 }])).toThrow('melebihi stok');
    expect(() => quote([line], { ...inventory, recalls: [{ status: 'Aktif', nomorBatchTerdampak: 'BATCH-1' }] })).toThrow('melebihi stok');
    expect(() => quote([line], { ...inventory, recalls: [{ status: 'Aktif', nomorBatchTerdampak: 'BATCH-0, BATCH-1' }] })).toThrow('melebihi stok');
    expect(() => quote([line], { ...inventory, stock: [{ ...stock, statusStok: 'QUARANTINE' }] })).toThrow('melebihi stok');
    expect(() => quote([line], { ...inventory, bins: [{ id: 'BIN-1', statusZona: 'QUARANTINE' }] })).toThrow('melebihi stok');
    expect(() => quote([line], { ...inventory, stock: [{ ...stock, nomorSerial: 'SERIAL-1' }] })).toThrow('melebihi stok');
    expect(() => quote([line], { ...inventory, stock: [{ ...stock, jalur: 'B' }] })).toThrow('melebihi stok');
    expect(() => quote([line], { ...inventory, stock: [{ ...stock, tipeLacak: 'SERIAL_NUMBER' }] })).toThrow('melebihi stok');
  });

  it('menggabungkan jumlah varian dengan SKU yang sama sebelum pemeriksaan stok', () => {
    const second = { ...variant, id: 'variant-2' };
    expect(() => quoteCommerceCart({ items: [line, { ...line, variantId: 'variant-2', quantity: 3 }] },
      [{ ...product, varianSku: [variant, second] }], inventory, '2026-12-05')).toThrow('melebihi stok');
  });

  it('menolak data stok yang tidak ada dan kupon yang belum terintegrasi tanpa diskon palsu', () => {
    expect(() => quote([line], { ...inventory, recalls: undefined })).toThrow('stok belum siap');
    expect(() => quoteCommerceCart({ items: [line], coupon: 'TEST' }, [product], inventory, '2026-12-05'))
      .toThrow('Kupon belum tersedia');
  });

  it('API membatasi origin, memvalidasi ulang harga dan stok, dan menolak fitur nonaktif', async () => {
    const cfg = bangunKontenDefault({
      izinEdar: [], sertifikat: [], pemasok: [], pelanggan: [], kampanye: [], teritorial: [],
      stok: [], pengetahuanProduk: [], skemaHarga: [], rebate: [], garansi: [], produkKatalog: []
    });
    let currentProduct = product;
    let currentInventory = inventory;
    const app = express();
    app.use('/store', createCommerceCatalogRouter(
      { read: async () => [currentProduct] }, () => ({ snapshot: cfg, version: 1 }),
      () => currentInventory, 'https://store.example.test'
    ));
    app.use('/disabled', createCommerceCatalogRouter(null, () => null, () => inventory, 'https://store.example.test'));
    const server = await new Promise<import('node:http').Server>((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Port uji tidak tersedia');
      const base = `http://127.0.0.1:${address.port}`;
      const post = (path: string, body: unknown, origin = 'https://store.example.test') =>
        fetch(`${base}${path}/cart/quote`, {
          method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body)
        });
      expect((await post('/store', { items: [line] }, 'https://other.example.test')).status).toBe(403);
      expect((await post('/store', { items: [{ ...line, quantity: -1 }] })).status).toBe(400);
      const first = await post('/store', { items: [line] });
      expect(first.headers.get('cache-control')).toBe('no-store');
      expect(await first.json()).toMatchObject({ subtotalIdr: 20000, reserved: false });
      currentProduct = { ...product, varianSku: [{ ...variant, hargaJualIdr: 12000 }] };
      expect(await (await post('/store', { items: [line] })).json()).toMatchObject({ subtotalIdr: 24000 });
      currentInventory = { ...inventory, stock: [{ ...stock, jumlahStok: 1 }] };
      expect((await post('/store', { items: [line] })).status).toBe(409);
      expect((await post('/disabled', { items: [line] })).status).toBe(503);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
