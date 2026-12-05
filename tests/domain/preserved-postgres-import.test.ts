import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, describe, expect, it } from 'vitest';
import { assertExpectedProductCount, assertPreservedTarget, assertSourcesUnchanged, importPreserved, readPreservedSources, type Query } from '../../server/postgres/preservedImport';

const migration = readFileSync(new URL('../../server/postgres/migrations/009_preserved_domains.sql', import.meta.url), 'utf8');

describe('isolasi impor akun, katalog dan CMS', () => {
  const dirs: string[] = [];
  function fixture() {
    const root = mkdtempSync(path.join(tmpdir(), 'ams-preserved-test-'));
    dirs.push(root);
    const dataDir = path.join(root, 'data');
    const appDir = path.join(root, 'app');
    mkdirSync(path.join(dataDir, 'uploads'), { recursive: true });
    mkdirSync(path.join(appDir, 'public'), { recursive: true });
    const content = Buffer.from('synthetic media');
    const index = { version: 1, items: { photo: {
      id: 'photo', ext: 'png', size: content.length, sha256: createHash('sha256').update(content).digest('hex')
    } } };
    const entry = (value: unknown) => ({ value, version: 1, updatedAt: '2026-01-01T00:00:00.000Z', updatedBy: 'test' });
    const entries = {
      product_catalog: entry([{ id: 'product' }]),
      website_draft: entry({ id: 'draft' }),
      website_published: entry({ id: 'published' }),
      sales_prospek: entry([{ id: 'exclude' }])
    };
    writeFileSync(path.join(dataDir, 'rbac-db.json'), JSON.stringify({ roles: [], users: [{ id: 'account' }], sessions: [] }));
    writeFileSync(path.join(dataDir, 'customer-portal-db.json'), JSON.stringify({ customers: [{ id: 'customer' }], sessions: [] }));
    writeFileSync(path.join(dataDir, 'app-state.json'), JSON.stringify({
      version: 1, revision: 1, entries,
      keyVersions: { product_catalog: 1, website_draft: 1, website_published: 1, sales_prospek: 1, website_old: 1 }
    }));
    writeFileSync(path.join(dataDir, 'media-index.json'), JSON.stringify(index));
    writeFileSync(path.join(dataDir, 'uploads', 'photo.png'), content);
    writeFileSync(path.join(appDir, 'public', 'website-published.json'), '{"published":true}');
    return { dataDir, appDir, content };
  }
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('menolak target selain database staging lokal termasuk override host', () => {
    expect(() => assertPreservedTarget('postgresql://test@localhost/ams_preserved_staging')).not.toThrow();
    expect(() => assertPreservedTarget('postgresql://test@other-host/ams_preserved_staging')).toThrow('Target harus');
    expect(() => assertPreservedTarget('postgresql://test@localhost/production')).toThrow('Target harus');
    expect(() => assertPreservedTarget('postgresql://test@localhost/ams_preserved_staging?host=other-host')).toThrow('Target harus');
  });

  it('menyalin akun, katalog, CMS dan media secara atomik tanpa koleksi operasional lain', async () => {
    const { dataDir, appDir, content } = fixture();
    const bundle = await readPreservedSources(dataDir, appDir);
    expect(() => assertExpectedProductCount(bundle, 1)).not.toThrow();
    expect(() => assertExpectedProductCount(bundle, 114)).toThrow('Jumlah produk tidak sesuai');
    const db = new PGlite();
    try {
      await db.exec(migration);
      const query: Query = async (sql, params) => db.query(sql, params);
      await importPreserved(query, bundle, () => assertSourcesUnchanged(bundle));
      const accounts = await db.query<{ state: { users: Array<{ id: string }> } }>("SELECT state FROM ams_accounts.imported_state WHERE source = 'rbac'");
      expect(accounts.rows[0].state.users[0].id).toBe('account');
      const portal = await db.query<{ state: { customers: Array<{ id: string }> } }>("SELECT state FROM ams_accounts.imported_state WHERE source = 'customer_portal'");
      expect(portal.rows[0].state.customers[0].id).toBe('customer');
      const catalog = await db.query<{ key: string }>('SELECT key FROM ams_catalog.imported_entries');
      expect(catalog.rows.map((row) => row.key)).toEqual(['product_catalog']);
      const cms = await db.query<{ key: string }>('SELECT key FROM ams_cms.imported_entries ORDER BY key');
      expect(cms.rows.map((row) => row.key)).toEqual(['website_draft', 'website_published']);
      const versions = await db.query<{ key_versions: Record<string, number> }>('SELECT key_versions FROM ams_catalog.imported_versions');
      expect(versions.rows[0].key_versions.website_old).toBe(1);
      expect(versions.rows[0].key_versions.sales_prospek).toBeUndefined();
      const media = await db.query<{ contents: Uint8Array }>('SELECT contents FROM ams_cms.imported_media');
      expect(Buffer.from(media.rows[0].contents)).toEqual(content);
      await expect(importPreserved(query, bundle, async () => {})).rejects.toThrow('Target tidak kosong');
    } finally {
      await db.close();
    }
  }, 40000);

  it('menolak media tidak cocok dan perubahan sumber sebelum commit', async () => {
    const { dataDir, appDir } = fixture();
    const bundle = await readPreservedSources(dataDir, appDir);
    writeFileSync(path.join(dataDir, 'uploads', 'photo.png'), 'changed');
    await expect(readPreservedSources(dataDir, appDir)).rejects.toThrow('Isi media tidak sesuai');
    const db = new PGlite();
    try {
      await db.exec(migration);
      const query: Query = async (sql, params) => db.query(sql, params);
      await expect(importPreserved(query, bundle, () => assertSourcesUnchanged(bundle))).rejects.toThrow('Sumber berubah');
      const count = await db.query<{ count: number }>('SELECT count(*)::integer AS count FROM ams_accounts.imported_state');
      expect(count.rows[0].count).toBe(0);
    } finally {
      await db.close();
    }
  }, 40000);

  it('menolak sumber opsional yang muncul setelah snapshot awal', async () => {
    const { dataDir, appDir } = fixture();
    const bundle = await readPreservedSources(dataDir, appDir);
    writeFileSync(path.join(dataDir, 'website-published.json'), '{"published":true}');
    await expect(assertSourcesUnchanged(bundle)).rejects.toThrow('Sumber berubah');
  });
});
