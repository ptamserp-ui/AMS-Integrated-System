import { readFile, lstat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { assertRuntimeSyncSnapshot, RuntimeSyncSnapshotError } from '../server/postgres/syncSnapshot';

class ImportFailure extends Error {}

async function assertNoTemporaryFile(file: string): Promise<void> {
  try {
    await lstat(`${file}.tmp`);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return;
    throw new ImportFailure('Pemeriksaan berkas sementara gagal.');
  }
  throw new ImportFailure('Berkas sementara ditemukan. Rekonsiliasi sumber sebelum impor.');
}

async function main(): Promise<void> {
  const [file, confirmation, ...extra] = process.argv.slice(2);
  if (!file || confirmation !== '--write-freeze-confirmed' || extra.length) {
    throw new ImportFailure('Pemakaian: npm run postgres:import-sync -- <snapshot.json> --write-freeze-confirmed. Backup dan pembekuan seluruh writer wajib disetujui dahulu.');
  }
  const connectionString = process.env.AMS_POSTGRES_URL?.trim();
  if (!connectionString) throw new ImportFailure('AMS_POSTGRES_URL wajib disediakan melalui environment terlindungi.');
  const sourcePath = resolve(file);
  await assertNoTemporaryFile(sourcePath);
  const bytes = await readFile(sourcePath);
  const snapshot: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  assertRuntimeSyncSnapshot(snapshot);
  const client = new Client({
    connectionString, application_name: 'ams-sync-import',
    connectionTimeoutMillis: 10000, statement_timeout: 30000, query_timeout: 35000
  });
  client.on('error', () => {
    console.error('[postgres-import] Koneksi terputus; hasil impor harus direkonsiliasi sebelum retry.');
  });
  let transaction = false;
  try {
    await client.connect();
    const lock = await client.query<{ acquired: boolean }>(
      "SELECT pg_try_advisory_lock(hashtextextended('ams_runtime.sync_state', 0)) AS acquired"
    );
    if (!lock.rows[0]?.acquired) throw new ImportFailure('Writer PostgreSQL sedang aktif; impor ditolak.');
    await client.query('BEGIN');
    transaction = true;
    await client.query('LOCK TABLE ams_runtime.sync_state, ams_runtime.sync_journal IN EXCLUSIVE MODE');
    const target = await client.query<{ empty: boolean }>(
      'SELECT NOT EXISTS (SELECT 1 FROM ams_runtime.sync_state) AND NOT EXISTS (SELECT 1 FROM ams_runtime.sync_journal) AS empty'
    );
    if (!target.rows[0]?.empty) throw new ImportFailure('Target runtime tidak kosong; tidak ada data yang ditimpa.');
    const serialized = JSON.stringify(snapshot);
    await client.query(
      'INSERT INTO ams_runtime.sync_journal (revision, snapshot, operation, actor) VALUES ($1, $2::jsonb, $3, $4)',
      [snapshot.revision, serialized, 'import', 'migration-operator']
    );
    await client.query(
      'INSERT INTO ams_runtime.sync_state (revision, snapshot) VALUES ($1, $2::jsonb)',
      [snapshot.revision, serialized]
    );
    const check = await client.query<{ matches: boolean }>(
      'SELECT snapshot = $1::jsonb AND revision = $2 AS matches FROM ams_runtime.sync_state WHERE singleton',
      [serialized, snapshot.revision]
    );
    if (!check.rows[0]?.matches) throw new ImportFailure('Rekonsiliasi target gagal.');
    await assertNoTemporaryFile(sourcePath);
    if (!bytes.equals(await readFile(sourcePath))) throw new ImportFailure('Sumber berubah selama impor; impor dibatalkan.');
    const commit = await client.query('COMMIT');
    if (commit.command !== 'COMMIT') throw new ImportFailure('Transaksi impor tidak dikonfirmasi COMMIT; rekonsiliasi target diperlukan.');
    transaction = false;
    console.log(`POSTGRES_SYNC_IMPORT_OK: revision=${snapshot.revision}, entries=${Object.keys(snapshot.entries).length}`);
    console.log('Hanya state sinkronisasi; RBAC, identitas, portal, media, Firebase dan antrean perangkat belum dimigrasikan.');
  } finally {
    try {
      if (transaction) await client.query('ROLLBACK');
    } finally {
      await client.end();
    }
  }
}

main().catch((error: unknown) => {
  const reason = error instanceof ImportFailure || error instanceof RuntimeSyncSnapshotError
    ? error.message
    : 'Koneksi, pembacaan sumber, transaksi atau hasil commit bermasalah; periksa log database secara terlindungi.';
  console.error(`POSTGRES_SYNC_IMPORT_GAGAL: ${reason} Jangan hapus sumber atau ulangi impor tanpa rekonsiliasi.`);
  process.exitCode = 1;
});
