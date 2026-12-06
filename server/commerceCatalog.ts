import express from 'express';
import { Pool } from 'pg';
import type { KonfigurasiSitus, ProdukWebsite } from '../src/types';
import { cocokPencarianProduk } from '../src/utils/productCatalogPrimitives';
import { cocokKategoriProduk } from '../src/utils/websitePrimitives';
import { requireCustomerOrigin } from './customerRoutes';
import { CartValidationError, quoteCommerceCart, type CommerceInventory } from './commerceCart';

export interface CatalogSource {
  snapshot: KonfigurasiSitus;
  version: number;
}

export interface CatalogProjection {
  read(source: CatalogSource): Promise<ProdukWebsite[]>;
}

/** Proyeksi katalog langsung dari snapshot CMS terbit (dipakai saat PostgreSQL e-commerce terpisah tidak dikonfigurasi). */
export class SnapshotCatalogProjection implements CatalogProjection {
  async read(source: CatalogSource): Promise<ProdukWebsite[]> {
    const items = Array.isArray(source.snapshot.produk?.item) ? source.snapshot.produk.item : [];
    return items.filter((item) => item && item.isActive === true);
  }
}

export class PostgresCatalogProjection implements CatalogProjection {
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      application_name: 'ams-commerce-catalog',
      max: 2,
      connectionTimeoutMillis: 10000,
      statement_timeout: 15000,
      query_timeout: 20000
    });
    this.pool.on('error', () => {
      console.error('[commerce-catalog] Koneksi PostgreSQL bermasalah.');
    });
  }

  async read(source: CatalogSource): Promise<ProdukWebsite[]> {
    const client = await this.pool.connect();
    let active = false;
    let discard = false;
    let committing = false;
    try {
      await client.query('BEGIN');
      active = true;
      await client.query('SELECT ams_commerce_catalog.project_snapshot($1::jsonb, $2)', [
        JSON.stringify(source.snapshot), source.version
      ]);
      const result = await client.query<{ source_record: ProdukWebsite }>(
        'SELECT source_record FROM ams_commerce_catalog.products ORDER BY position'
      );
      committing = true;
      const commit = await client.query('COMMIT');
      if (commit.command !== 'COMMIT') throw new Error('Komit proyeksi tidak dikonfirmasi.');
      active = false;
      return result.rows.map((row) => row.source_record);
    } catch (error) {
      if (committing) discard = true;
      if (active) {
        try {
          await client.query('ROLLBACK');
        } catch {
          discard = true;
          console.error('[commerce-catalog] Rollback gagal; periksa koneksi database.');
        }
      }
      throw error;
    } finally {
      client.release(discard);
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

function positiveInteger(value: unknown, fallback: number, max: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= max ? parsed : null;
}

export function createCommerceCatalogRouter(
  projection: CatalogProjection | null,
  source: () => CatalogSource | null,
  inventory?: () => CommerceInventory,
  origin?: string
) {
  const router = express.Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/status', (_req, res) => res.json({ enabled: projection !== null }));
  const hits = new Map<string, { count: number; until: number }>();
  router.use((req, res, next) => {
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    let hit = hits.get(ip);
    if (!hit || hit.until <= now) {
      if (!hit && hits.size >= 10000) {
        for (const [key, entry] of hits) if (entry.until <= now) hits.delete(key);
        if (hits.size >= 10000) {
          res.status(503).json({ error: 'RATE_LIMIT_CAPACITY', pesan: 'Layanan sedang sibuk. Coba lagi.' });
          return;
        }
      }
      hit = { count: 0, until: now + 60000 };
      hits.set(ip, hit);
    }
    if (hit.count >= 120) {
      res.set('Retry-After', String(Math.ceil((hit.until - now) / 1000)))
        .status(429).json({ error: 'RATE_LIMIT', pesan: 'Terlalu banyak permintaan. Coba lagi.' });
      return;
    }
    hit.count += 1;
    next();
  });

  const read = async (): Promise<{ items: ProdukWebsite[]; version: number } | null> => {
    if (!projection) return null;
    const current = source();
    if (!current) throw new Error('Snapshot CMS tidak tersedia.');
    const items = await projection.read(current);
    const latest = source();
    if (!latest || latest.version !== current.version) {
      throw new Error('Snapshot CMS berubah selama pembacaan proyeksi.');
    }
    return { items, version: current.version };
  };
  const handle = (handler: (req: express.Request, res: express.Response) => Promise<void>) =>
    (req: express.Request, res: express.Response) => {
      void handler(req, res).catch(() => {
        console.error('[commerce-catalog] Pembacaan proyeksi gagal; periksa migrasi dan versi snapshot.');
        res.status(503).json({ error: 'CATALOG_UNAVAILABLE', pesan: 'Katalog toko belum tersedia. Silakan coba lagi.' });
      });
    };
  router.get('/catalog', handle(async (req, res) => {
    const page = positiveInteger(req.query.page, 1, 100000);
    const limit = positiveInteger(req.query.limit, 24, 100);
    const { q = '', category = '', sort = 'catalog' } = req.query;
    if (page === null || limit === null || typeof q !== 'string' || q.length > 200 ||
        typeof category !== 'string' || category.length > 100 ||
        typeof sort !== 'string' || !['catalog', 'name'].includes(sort)) {
      res.status(400).json({ error: 'INVALID_QUERY', pesan: 'Filter katalog tidak valid.' });
      return;
    }
    const result = await read();
    if (!result) {
      res.status(503).json({ error: 'CATALOG_DISABLED', pesan: 'Katalog toko belum diaktifkan.' });
      return;
    }
    const items = result.items.filter((item) =>
      cocokPencarianProduk(item, q) && (!category || cocokKategoriProduk(item, category))
    );
    if (sort === 'name') items.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const start = (page - 1) * limit;
    res.json({ items: items.slice(start, start + limit), total: items.length, page, limit, version: result.version });
  }));
  router.get('/catalog/:id', handle(async (req, res) => {
    const result = await read();
    if (!result) {
      res.status(503).json({ error: 'CATALOG_DISABLED', pesan: 'Katalog toko belum diaktifkan.' });
      return;
    }
    const item = result.items.find((product) => product.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'NOT_FOUND', pesan: 'Produk tidak ditemukan.' });
      return;
    }
    res.json({ item, version: result.version });
  }));
  router.post('/cart/quote', requireCustomerOrigin(origin), express.json({ limit: '32kb' }), async (req, res) => {
    try {
      const result = await read();
      if (!result || !inventory) {
        res.status(503).json({ error: 'CART_DISABLED', pesan: 'Keranjang toko belum diaktifkan.' });
        return;
      }
      const quote = quoteCommerceCart(req.body, result.items, inventory());
      res.json({ ...quote, catalogVersion: result.version, reserved: false });
    } catch (error) {
      if (error instanceof CartValidationError) {
        res.status(error.status).json({ error: error.code, pesan: error.message });
        return;
      }
      console.error('[commerce-cart] Validasi keranjang gagal; periksa proyeksi dan sumber stok.');
      res.status(503).json({ error: 'CART_UNAVAILABLE', pesan: 'Validasi keranjang tidak tersedia. Coba lagi.' });
    }
  });
  return router;
}
