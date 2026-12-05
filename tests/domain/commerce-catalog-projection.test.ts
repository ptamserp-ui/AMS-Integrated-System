import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import express from 'express';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCommerceCatalogRouter, type CatalogProjection } from '../../server/commerceCatalog';
import { buatKatalogProdukDariDaftarHarga } from '../../src/utils/productCatalog';
import { bangunKontenDefault } from '../../src/utils/website';
import type { ProdukWebsite } from '../../src/types';

const migration = readFileSync(new URL('../../server/postgres/migrations/008_commerce_catalog_projection.sql', import.meta.url), 'utf8');

describe('proyeksi katalog CMS PostgreSQL', () => {
  let db: PGlite;
  const product = (id: string, isActive = true) => ({
    id, isActive, nama: `Produk ${id}`, kategori: 'Alat',
    hargaTayang: 'Rp 100 — referensi', varianSku: [{
      id: 'v1', kodeSKU: `SKU-${id}`, beratPengirimanGram: 500, beratPengirimanTerverifikasi: true
    }]
  });
  const snapshot = (items: unknown[], isPublished = true, isActive = true) => ({
    isPublished, produk: { isActive, item: items }
  });
  const project = (value: unknown, version: number) => db.query<{ count: number }>(
    'SELECT ams_commerce_catalog.project_snapshot($1::jsonb, $2) AS count', [JSON.stringify(value), version]
  );
  const products = () => db.query<{ id: string; source_record: { hargaTayang?: string } }>(
    'SELECT id, source_record FROM ams_commerce_catalog.products ORDER BY id'
  );

  beforeEach(async () => { db = new PGlite(); await db.exec(migration); });
  afterEach(async () => { await db.close(); });

  it('memproyeksikan produk terbit dan varian tanpa mengubah harga referensi', async () => {
    const data = snapshot([product('A'), product('B', false)]);
    expect((await project(data, 1)).rows[0]?.count).toBe(1);
    expect((await project(data, 1)).rows[0]?.count).toBe(1);
    expect((await products()).rows).toMatchObject([{ id: 'A', source_record: { hargaTayang: 'Rp 100 — referensi' } }]);
    expect((await db.query('SELECT product_id, id, sku, source_record FROM ams_commerce_catalog.variants')).rows)
      .toMatchObject([{ product_id: 'A', id: 'v1', sku: 'SKU-A',
        source_record: { beratPengirimanGram: 500, beratPengirimanTerverifikasi: true } }]);
  });

  it('menghapus produk yang tidak lagi dipublikasikan bersama variannya', async () => {
    await project(snapshot([product('A'), product('B')]), 1);
    await project(snapshot([product('B')]), 2);
    expect((await products()).rows.map((row) => row.id)).toEqual(['B']);
    await project(snapshot([product('B')], false), 3);
    expect((await products()).rows).toHaveLength(0);
    expect((await db.query('SELECT id FROM ams_commerce_catalog.variants')).rows).toHaveLength(0);
  });

  it('menolak versi lama, versi sama yang berubah, dan data duplikat tanpa mengubah proyeksi', async () => {
    const data = snapshot([product('A')]);
    await project(data, 2);
    await expect(project(snapshot([product('B')]), 1)).rejects.toThrow(/older/);
    await expect(project(snapshot([product('B')]), 2)).rejects.toThrow(/same version/);
    await expect(project(snapshot([product('B'), product('B')]), 3)).rejects.toThrow(/duplicate catalog product/);
    await expect(project(snapshot([{ ...product('B'), varianSku: [{ id: 'v' }, { id: 'v' }] }]), 3))
      .rejects.toThrow(/duplicate catalog variant/);
    expect((await products()).rows.map((row) => row.id)).toEqual(['A']);
  });

  it('melayani daftar dan detail dari proyeksi serta menolak hasil yang sumbernya berubah', async () => {
    const cfg = bangunKontenDefault({
      izinEdar: [], sertifikat: [], pemasok: [], pelanggan: [], kampanye: [], teritorial: [],
      stok: [], pengetahuanProduk: [], skemaHarga: [], rebate: [], garansi: [], produkKatalog: []
    });
    cfg.isPublished = true;
    cfg.produk.isActive = true;
    cfg.produk.item = buatKatalogProdukDariDaftarHarga().slice(0, 3).map((item, index) => ({
      ...item, isActive: index !== 2
    }));
    let version = 1;
    let changeDuringRead = false;
    const projection: CatalogProjection = {
      read: async (source) => {
        await project(source.snapshot, source.version);
        const result = await db.query<{ source_record: ProdukWebsite }>(
          'SELECT source_record FROM ams_commerce_catalog.products ORDER BY position'
        );
        if (changeDuringRead) version += 1;
        return result.rows.map((row) => row.source_record);
      }
    };
    const app = express();
    app.use('/api/store', createCommerceCatalogRouter(projection, () => ({ snapshot: cfg, version })));
    const server = await new Promise<import('node:http').Server>((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Port uji tidak tersedia');
      const base = `http://127.0.0.1:${address.port}/api/store`;
      const list = await fetch(`${base}/catalog?limit=1`);
      expect(list.headers.get('cache-control')).toBe('no-store');
      expect(await list.json()).toMatchObject({ total: 2, page: 1, items: [{ id: cfg.produk.item[0]!.id }] });
      const sku = encodeURIComponent(cfg.produk.item[1]!.varianSku![0]!.kodeSKU);
      expect(await (await fetch(`${base}/catalog?q=${sku}`)).json())
        .toMatchObject({ total: 1, items: [{ id: cfg.produk.item[1]!.id }] });
      expect((await fetch(`${base}/catalog/${encodeURIComponent(cfg.produk.item[2]!.id)}`)).status).toBe(404);
      expect((await fetch(`${base}/catalog?limit=101`)).status).toBe(400);
      changeDuringRead = true;
      expect((await fetch(`${base}/catalog`)).status).toBe(503);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
