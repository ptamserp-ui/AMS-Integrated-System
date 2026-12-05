import { createHash } from 'node:crypto';
import { lstat, open, readdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { MAX_MEDIA_FILE_BYTES } from '../mediaStore';
import { assertRuntimeSyncSnapshot } from './syncSnapshot';

type JsonRecord = Record<string, unknown>;
type SourceFile = { path: string; bytes: Buffer | null };
export type PreservedImport = {
  accounts: Array<{ source: 'rbac' | 'customer_portal'; state: JsonRecord }>;
  catalog: Array<{ key: string; entry: unknown }>;
  cms: Array<{ key: string; entry: unknown }>;
  productCount: number;
  revision: number;
  keyVersions: Record<string, number>;
  media: Array<{ id: string; metadata: JsonRecord; contents: Buffer }>;
  snapshots: Array<{ source: 'data' | 'public' | 'media_index'; contents: Buffer }>;
  sources: SourceFile[];
  uploads: string[];
  uploadsDir: string;
};

const isRecord = (value: unknown): value is JsonRecord =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

async function readFile(file: string, required: boolean, maxBytes?: number): Promise<Buffer | null> {
  let handle;
  try {
    handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
    const stat = await handle.stat();
    if (!stat.isFile()) throw new Error('Sumber bukan berkas biasa.');
    if (maxBytes !== undefined && stat.size > maxBytes) throw new Error('Ukuran media melebihi batas.');
    return await handle.readFile();
  } catch (error) {
    if (!required && error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  } finally {
    await handle?.close();
  }
}

async function assertNoTemporaryFile(file: string): Promise<void> {
  try {
    await lstat(`${file}.tmp`);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return;
    throw error;
  }
  throw new Error('Berkas sementara ditemukan; rekonsiliasi sumber terlebih dahulu.');
}

function parseJson(bytes: Buffer | null): unknown {
  if (!bytes) throw new Error('Berkas sumber wajib tidak ditemukan.');
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

export async function readPreservedSources(dataDir: string, appDir: string): Promise<PreservedImport> {
  const sources: SourceFile[] = [];
  const readSource = async (file: string, required = true, maxBytes?: number): Promise<Buffer | null> => {
    await assertNoTemporaryFile(file);
    const bytes = await readFile(file, required, maxBytes);
    sources.push({ path: file, bytes });
    return bytes;
  };
  const rbac = parseJson(await readSource(path.join(dataDir, 'rbac-db.json')));
  if (!isRecord(rbac) || !Array.isArray(rbac.roles) || !Array.isArray(rbac.users) || !Array.isArray(rbac.sessions)) {
    throw new Error('Data akun RBAC tidak valid.');
  }
  const accounts: PreservedImport['accounts'] = [{ source: 'rbac', state: rbac }];
  const portalBytes = await readSource(path.join(dataDir, 'customer-portal-db.json'), false);
  if (portalBytes) {
    const portal = parseJson(portalBytes);
    if (!isRecord(portal) || !Array.isArray(portal.customers) || !Array.isArray(portal.sessions)) {
      throw new Error('Data akun Customer Portal tidak valid.');
    }
    accounts.push({ source: 'customer_portal', state: portal });
  }

  const state = parseJson(await readSource(path.join(dataDir, 'app-state.json')));
  assertRuntimeSyncSnapshot(state);
  if (!Array.isArray(state.entries.product_catalog?.value) ||
      state.entries.product_catalog.value.length === 0 ||
      !state.entries.website_draft || !state.entries.website_published) {
    throw new Error('Katalog atau snapshot CMS yang diwajibkan tidak tersedia.');
  }
  const catalog = Object.entries(state.entries)
    .filter(([key]) => key === 'product_catalog' || key === 'catalog_settings_v1')
    .map(([key, entry]) => ({ key, entry }));
  const cms = Object.entries(state.entries)
    .filter(([key]) => key.startsWith('website_'))
    .map(([key, entry]) => ({ key, entry }));

  const indexBytes = await readSource(path.join(dataDir, 'media-index.json'));
  const index = parseJson(indexBytes);
  if (!isRecord(index) || !isRecord(index.items)) throw new Error('Indeks media tidak valid.');
  const uploadsDir = path.join(dataDir, 'uploads');
  if (!(await lstat(uploadsDir)).isDirectory()) throw new Error('Direktori media tidak valid.');
  const uploads = (await readdir(uploadsDir)).sort();
  const media: PreservedImport['media'] = [];
  for (const [id, value] of Object.entries(index.items)) {
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || !isRecord(value) || value.id !== id ||
        typeof value.ext !== 'string' || !['png', 'jpg', 'webp'].includes(value.ext) ||
        typeof value.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(value.sha256) ||
        typeof value.size !== 'number' || !Number.isSafeInteger(value.size) ||
        value.size < 1 || value.size > MAX_MEDIA_FILE_BYTES) {
      throw new Error('Metadata media tidak valid.');
    }
    const contents = await readSource(path.join(uploadsDir, `${id}.${value.ext}`), true, MAX_MEDIA_FILE_BYTES);
    if (!contents || contents.length !== value.size ||
        createHash('sha256').update(contents).digest('hex') !== value.sha256) {
      throw new Error('Isi media tidak sesuai indeks.');
    }
    media.push({ id, metadata: value, contents });
  }
  if (uploads.length !== media.length) {
    throw new Error('Direktori media mengandung berkas yang belum direkonsiliasi.');
  }
  if (!indexBytes) throw new Error('Indeks media tidak tersedia.');
  const snapshots: PreservedImport['snapshots'] = [{ source: 'media_index', contents: indexBytes }];
  for (const [source, file] of [
    ['data', path.join(dataDir, 'website-published.json')],
    ['public', path.join(appDir, 'public', 'website-published.json')]
  ] as const) {
    const contents = await readSource(file, false);
    if (contents) {
      parseJson(contents);
      snapshots.push({ source, contents });
    }
  }
  const keyVersions = Object.fromEntries(Object.entries(state.keyVersions).filter(([key]) =>
    key === 'product_catalog' || key === 'catalog_settings_v1' || key.startsWith('website_')
  ));
  return {
    accounts, catalog, cms, productCount: state.entries.product_catalog.value.length,
    revision: state.revision, keyVersions, media, snapshots, sources, uploads, uploadsDir
  };
}

export function assertExpectedProductCount(bundle: PreservedImport, expected: number): void {
  if (!Number.isSafeInteger(expected) || expected < 1 || bundle.productCount !== expected) {
    throw new Error('Jumlah produk tidak sesuai dengan jumlah yang telah dikonfirmasi.');
  }
}

export async function assertSourcesUnchanged(bundle: PreservedImport): Promise<void> {
  for (const source of bundle.sources) {
    await assertNoTemporaryFile(source.path);
    const current = await readFile(source.path, false);
    if ((source.bytes === null) !== (current === null) ||
        (source.bytes && current && !source.bytes.equals(current))) {
      throw new Error('Sumber berubah selama impor; impor dibatalkan.');
    }
  }
  const uploads = (await readdir(bundle.uploadsDir)).sort();
  if (uploads.length !== bundle.uploads.length || uploads.some((name, i) => name !== bundle.uploads[i])) {
    throw new Error('Direktori media berubah selama impor; impor dibatalkan.');
  }
}

export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>>; command?: string }>;

export function assertPreservedTarget(connectionString: string): void {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error('Konfigurasi koneksi PostgreSQL tidak valid.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      url.pathname !== '/ams_preserved_staging' ||
      ['host', 'hostaddr', 'dbname', 'database', 'service'].some((key) => url.searchParams.has(key))) {
    throw new Error('Target harus database ams_preserved_staging di PostgreSQL lokal VPS.');
  }
}

export async function importPreserved(
  query: Query, bundle: PreservedImport, beforeCommit: () => Promise<void>
): Promise<void> {
  let transaction = false;
  let committing = false;
  try {
    await query('BEGIN');
    transaction = true;
    await query('LOCK TABLE ams_accounts.imported_state, ams_catalog.imported_entries, ams_catalog.imported_versions, ams_cms.imported_entries, ams_cms.imported_media, ams_cms.imported_snapshots IN EXCLUSIVE MODE');
    const target = await query(`SELECT
      NOT EXISTS (SELECT 1 FROM ams_accounts.imported_state) AND
      NOT EXISTS (SELECT 1 FROM ams_catalog.imported_entries) AND
      NOT EXISTS (SELECT 1 FROM ams_catalog.imported_versions) AND
      NOT EXISTS (SELECT 1 FROM ams_cms.imported_entries) AND
      NOT EXISTS (SELECT 1 FROM ams_cms.imported_media) AND
      NOT EXISTS (SELECT 1 FROM ams_cms.imported_snapshots) AS empty`);
    if (target.rows[0]?.empty !== true) throw new Error('Target tidak kosong; impor ditolak.');
    for (const item of bundle.accounts) {
      await query('INSERT INTO ams_accounts.imported_state (source, state) VALUES ($1, $2::jsonb)', [item.source, JSON.stringify(item.state)]);
    }
    for (const item of bundle.catalog) {
      await query('INSERT INTO ams_catalog.imported_entries (key, entry) VALUES ($1, $2::jsonb)', [item.key, JSON.stringify(item.entry)]);
    }
    await query('INSERT INTO ams_catalog.imported_versions (source_revision, key_versions) VALUES ($1, $2::jsonb)', [bundle.revision, JSON.stringify(bundle.keyVersions)]);
    for (const item of bundle.cms) {
      await query('INSERT INTO ams_cms.imported_entries (key, entry) VALUES ($1, $2::jsonb)', [item.key, JSON.stringify(item.entry)]);
    }
    for (const item of bundle.media) {
      await query('INSERT INTO ams_cms.imported_media (id, metadata, contents) VALUES ($1, $2::jsonb, $3)', [item.id, JSON.stringify(item.metadata), item.contents]);
    }
    for (const item of bundle.snapshots) {
      await query('INSERT INTO ams_cms.imported_snapshots (source, contents) VALUES ($1, $2)', [item.source, item.contents]);
    }
    for (const item of bundle.accounts) {
      const check = await query('SELECT state = $2::jsonb AS matches FROM ams_accounts.imported_state WHERE source = $1', [item.source, JSON.stringify(item.state)]);
      if (check.rows[0]?.matches !== true) throw new Error('Rekonsiliasi akun gagal.');
    }
    for (const item of bundle.catalog) {
      const check = await query('SELECT entry = $2::jsonb AS matches FROM ams_catalog.imported_entries WHERE key = $1', [item.key, JSON.stringify(item.entry)]);
      if (check.rows[0]?.matches !== true) throw new Error('Rekonsiliasi katalog gagal.');
    }
    const versionCheck = await query('SELECT source_revision = $1 AND key_versions = $2::jsonb AS matches FROM ams_catalog.imported_versions WHERE singleton', [bundle.revision, JSON.stringify(bundle.keyVersions)]);
    if (versionCheck.rows[0]?.matches !== true) throw new Error('Rekonsiliasi versi gagal.');
    for (const item of bundle.cms) {
      const check = await query('SELECT entry = $2::jsonb AS matches FROM ams_cms.imported_entries WHERE key = $1', [item.key, JSON.stringify(item.entry)]);
      if (check.rows[0]?.matches !== true) throw new Error('Rekonsiliasi CMS gagal.');
    }
    for (const item of bundle.media) {
      const check = await query('SELECT metadata = $2::jsonb AND contents = $3::bytea AS matches FROM ams_cms.imported_media WHERE id = $1', [item.id, JSON.stringify(item.metadata), item.contents]);
      if (check.rows[0]?.matches !== true) throw new Error('Rekonsiliasi media gagal.');
    }
    for (const item of bundle.snapshots) {
      const check = await query('SELECT contents = $2::bytea AS matches FROM ams_cms.imported_snapshots WHERE source = $1', [item.source, item.contents]);
      if (check.rows[0]?.matches !== true) throw new Error('Rekonsiliasi snapshot gagal.');
    }
    await beforeCommit();
    committing = true;
    const result = await query('COMMIT');
    if (result.command !== 'COMMIT') throw new Error('Commit tidak dikonfirmasi.');
    transaction = false;
  } catch (error) {
    if (transaction && !committing) {
      try {
        await query('ROLLBACK');
      } catch {
        throw new Error('Rollback gagal; rekonsiliasi target sebelum percobaan ulang.', { cause: error });
      }
    }
    if (committing) throw new Error('Hasil commit tidak pasti; rekonsiliasi target sebelum percobaan ulang.', { cause: error });
    throw error;
  }
}
