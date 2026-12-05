import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { Client } from 'pg';
import { loadDeploymentEnv } from '../server/envLoader';
import { assertExpectedProductCount, assertPreservedTarget, assertSourcesUnchanged, importPreserved, readPreservedSources, type Query } from '../server/postgres/preservedImport';

const execFileAsync = promisify(execFile);

async function assertServiceStopped(): Promise<void> {
  const { stdout } = await execFileAsync('systemctl', [
    'show', 'ams', '--property=LoadState', '--property=ActiveState',
    '--property=User', '--property=WorkingDirectory'
  ], { timeout: 10000 });
  const properties = Object.fromEntries(stdout.trim().split('\n').map((line) => {
    const i = line.indexOf('=');
    return [line.slice(0, i), line.slice(i + 1)];
  }));
  if (properties.LoadState !== 'loaded' || properties.ActiveState !== 'inactive' ||
      properties.User !== 'ams' || properties.WorkingDirectory !== '/opt/ams/app') {
    throw new Error('Identitas service AMS tidak sesuai atau service belum dihentikan.');
  }
}

async function main(): Promise<void> {
  const expectedMatch = process.argv[3]?.match(/^--expected-products=([1-9]\d*)$/);
  if (process.argv.length !== 4 || process.argv[2] !== '--write-freeze-confirmed' || !expectedMatch) {
    throw new Error('Impor memerlukan --write-freeze-confirmed dan --expected-products=JUMLAH setelah seluruh writer dan perangkat dihentikan.');
  }
  if (process.env.DEPLOYMENT_ENV !== 'staging') throw new Error('Impor hanya dapat dijalankan untuk staging.');
  const appDir = path.resolve(process.cwd());
  if (appDir !== '/opt/ams/app') throw new Error('Jalankan importer dari checkout staging /opt/ams/app.');
  loadDeploymentEnv(appDir);
  const dataDir = process.env.AMS_DATA_DIR?.trim();
  if (!dataDir || !path.isAbsolute(dataDir)) throw new Error('AMS_DATA_DIR harus berupa path absolut.');
  const connectionString = process.env.AMS_PRESERVED_POSTGRES_URL?.trim();
  if (!connectionString) throw new Error('AMS_PRESERVED_POSTGRES_URL belum dikonfigurasi.');
  assertPreservedTarget(connectionString);
  await assertServiceStopped();
  const bundle = await readPreservedSources(dataDir, appDir);
  assertExpectedProductCount(bundle, Number(expectedMatch[1]));
  if (process.env.CUSTOMER_PORTAL_ENABLED === 'true' &&
      !bundle.accounts.some((account) => account.source === 'customer_portal')) {
    throw new Error('Database Customer Portal aktif tidak ditemukan.');
  }
  const client = new Client({
    connectionString, application_name: 'ams-preserved-import',
    connectionTimeoutMillis: 10000, statement_timeout: 30000, query_timeout: 35000
  });
  client.on('error', () => {
    console.error('[preserved-import] Koneksi terputus; rekonsiliasi target sebelum mengulangi.');
  });
  try {
    await client.connect();
    const target = await client.query<{ target: string; address: string | null }>(
      'SELECT current_database() AS target, host(inet_server_addr()) AS address'
    );
    if (target.rows[0]?.target !== 'ams_preserved_staging' ||
        ![null, '127.0.0.1', '::1'].includes(target.rows[0].address)) {
      throw new Error('Database target tidak sesuai.');
    }
    const query: Query = async (sql, params) => client.query(sql, params);
    await importPreserved(query, bundle, async () => {
      await assertServiceStopped();
      await assertSourcesUnchanged(bundle);
    });
    console.log(`PRESERVED_IMPORT_OK: accountStores=${bundle.accounts.length}, products=${bundle.productCount}, catalogEntries=${bundle.catalog.length}, cmsEntries=${bundle.cms.length}, media=${bundle.media.length}, revision=${bundle.revision}`);
    console.log('Sumber lama tidak diubah; hasil ini belum menjadi penyimpanan aktif dan belum menghapus data dummy.');
  } finally {
    await client.end();
  }
}

const safeErrors = new Set([
  'Impor memerlukan --write-freeze-confirmed dan --expected-products=JUMLAH setelah seluruh writer dan perangkat dihentikan.',
  'Impor hanya dapat dijalankan untuk staging.',
  'Jalankan importer dari checkout staging /opt/ams/app.',
  'AMS_DATA_DIR harus berupa path absolut.',
  'AMS_PRESERVED_POSTGRES_URL belum dikonfigurasi.',
  'Konfigurasi koneksi PostgreSQL tidak valid.',
  'Target harus database ams_preserved_staging di PostgreSQL lokal VPS.',
  'Identitas service AMS tidak sesuai atau service belum dihentikan.',
  'Database Customer Portal aktif tidak ditemukan.',
  'Database target tidak sesuai.',
  'Target tidak kosong; impor ditolak.',
  'Sumber berubah selama impor; impor dibatalkan.',
  'Direktori media berubah selama impor; impor dibatalkan.',
  'Berkas sementara ditemukan; rekonsiliasi sumber terlebih dahulu.',
  'Katalog atau snapshot CMS yang diwajibkan tidak tersedia.',
  'Jumlah produk tidak sesuai dengan jumlah yang telah dikonfirmasi.',
  'Data akun RBAC tidak valid.',
  'Data akun Customer Portal tidak valid.',
  'Indeks media tidak valid.',
  'Metadata media tidak valid.',
  'Isi media tidak sesuai indeks.',
  'Ukuran media melebihi batas.',
  'Direktori media mengandung berkas yang belum direkonsiliasi.',
  'Rekonsiliasi akun gagal.',
  'Rekonsiliasi katalog gagal.',
  'Rekonsiliasi versi gagal.',
  'Rekonsiliasi CMS gagal.',
  'Rekonsiliasi media gagal.',
  'Rekonsiliasi snapshot gagal.',
  'Hasil commit tidak pasti; rekonsiliasi target sebelum percobaan ulang.',
  'Rollback gagal; rekonsiliasi target sebelum percobaan ulang.'
]);

main().catch((error: unknown) => {
  const reason = error instanceof Error && safeErrors.has(error.message)
    ? error.message
    : 'Pemeriksaan sumber, akses, migrasi skema atau koneksi gagal; periksa log operator terlindungi.';
  console.error(`PRESERVED_IMPORT_GAGAL: ${reason} Jangan ulangi sebelum rekonsiliasi.`);
  process.exitCode = 1;
});
