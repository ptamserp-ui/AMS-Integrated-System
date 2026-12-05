import type { KonfigurasiSitus, ProdukWebsite } from '../types';
import { adalahKonfigurasiSitus } from '../utils/websitePrimitives';

export async function muatKatalogToko(
  cfg: KonfigurasiSitus,
  signal: AbortSignal
): Promise<ProdukWebsite[] | null> {
  const status = await fetch('/api/store/status', { cache: 'no-store', signal });
  if (status.status === 404) return null;
  if (!status.ok) throw new Error('Status katalog toko tidak tersedia.');
  if (!status.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Status katalog toko tidak valid.');
  }
  const body: unknown = await status.json();
  if (!body || typeof body !== 'object' || !('enabled' in body) || typeof body.enabled !== 'boolean') {
    throw new Error('Status katalog toko tidak valid.');
  }
  if (!body.enabled) return null;

  const items: unknown[] = [];
  let version: number | undefined;
  let total = 0;
  let page = 1;
  do {
    const response = await fetch(`/api/store/catalog?limit=100&page=${page}`, { cache: 'no-store', signal });
    if (!response.ok) throw new Error('Katalog toko tidak tersedia.');
    const result: unknown = await response.json();
    if (!result || typeof result !== 'object' ||
        !('items' in result) || !Array.isArray(result.items) ||
        !('total' in result) || typeof result.total !== 'number' ||
        !Number.isSafeInteger(result.total) || result.total < 0 || result.total > 10000 ||
        !('version' in result) || typeof result.version !== 'number' ||
        !Number.isSafeInteger(result.version) || result.version < 0 ||
        !('page' in result) || result.page !== page ||
        !('limit' in result) || result.limit !== 100) {
      throw new Error('Jawaban katalog toko tidak valid.');
    }
    if (version !== undefined && (version !== result.version || total !== result.total)) {
      throw new Error('Katalog berubah saat dimuat. Coba lagi.');
    }
    version = result.version;
    total = result.total;
    const expected = Math.min(100, Math.max(0, total - items.length));
    if (result.items.length !== expected) throw new Error('Jumlah produk katalog tidak konsisten.');
    items.push(...result.items);
    page += 1;
  } while (items.length < total);

  const checked = { ...cfg, produk: { ...cfg.produk, item: items } };
  if (!adalahKonfigurasiSitus(checked)) throw new Error('Data produk katalog tidak valid.');
  return checked.produk.item;
}
