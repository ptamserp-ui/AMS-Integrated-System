import { lstat, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const migrationFiles = [
  '003_sync_shadow.sql',
  '004_sync_snapshot.sql',
  '005_sync_snapshot_reconciliation.sql',
  '006_sync_contract.sql'
];

const safeDatabaseErrors = new Set([
  'Invalid or unsupported snapshot metadata',
  'Invalid sync snapshot',
  'Snapshot revision exceeds safe integer range',
  'Invalid snapshot key versions',
  'Invalid or unsupported sync entry',
  'Snapshot entry version exceeds safe integer range',
  'Snapshot entry key version is missing',
  'Invalid snapshot key version',
  'Snapshot entry and key versions differ',
  'Snapshot key version exceeds safe integer range',
  'Zero-version tombstone cannot be preserved',
  'Snapshot reconciliation failed',
  'Snapshot differs or shadow has changed',
  'Sync state is missing',
  'Sync shadow is not empty'
]);

async function assertNoPendingFile(snapshotPath: string): Promise<void> {
  try {
    await lstat(`${snapshotPath}.tmp`);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return;
    throw new Error('Berkas sementara tidak dapat diperiksa.', { cause: error });
  }
  throw new Error('Berkas sementara state ditemukan; hentikan pemeriksaan dan rekonsiliasi dahulu.');
}

export async function checkPostgresSnapshot(snapshotPath: string): Promise<{
  revision: number;
  activeEntries: number;
  tombstones: number;
}> {
  await assertNoPendingFile(snapshotPath);
  const source = await readFile(snapshotPath);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(source);
  const db = new PGlite();
  try {
    await db.exec('BEGIN');
    for (const file of migrationFiles) {
      const migration = await readFile(new URL(`../server/postgres/migrations/${file}`, import.meta.url), 'utf8');
      await db.exec(migration);
    }
    const importSnapshot = () => db.query(
      'SELECT ams_sync_shadow.import_snapshot($1::jsonb, $2)',
      [text, 'snapshot-dry-run']
    );
    await importSnapshot();
    await importSnapshot();
    const result = await db.query<{ revision: number; active_entries: number; tombstones: number }>(`
      SELECT state.revision,
        count(*) FILTER (WHERE NOT entry.deleted)::integer AS active_entries,
        count(*) FILTER (WHERE entry.deleted)::integer AS tombstones
      FROM ams_sync_shadow.state AS state
      LEFT JOIN ams_sync_shadow.entries AS entry ON true
      WHERE state.singleton
      GROUP BY state.revision
    `);
    const row = result.rows[0];
    if (!row) throw new Error('State shadow tidak tersedia setelah impor.');
    await db.exec('ROLLBACK');
    await assertNoPendingFile(snapshotPath);
    const current = await readFile(snapshotPath);
    if (!source.equals(current)) throw new Error('Berkas state berubah selama pemeriksaan.');
    return {
      revision: Number(row.revision),
      activeEntries: row.active_entries,
      tombstones: row.tombstones
    };
  } finally {
    await db.close();
  }
}

async function main(): Promise<void> {
  if (process.argv.length !== 3) {
    console.error('Pemakaian: npx tsx scripts/check-postgres-snapshot.ts <path-app-state.json>');
    process.exitCode = 1;
    return;
  }
  try {
    const report = await checkPostgresSnapshot(resolve(process.argv[2]));
    console.log(`SNAPSHOT_SHADOW_CHECK_OK: revision=${report.revision}, entries=${report.activeEntries}, tombstones=${report.tombstones}`);
    console.log('Pemeriksaan lokal dalam memori; bukan backup, rekonsiliasi seluruh sumber, atau persetujuan cutover.');
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const safeMessage = safeDatabaseErrors.has(message) || [
      'Berkas sementara tidak dapat diperiksa.',
      'Berkas sementara state ditemukan; hentikan pemeriksaan dan rekonsiliasi dahulu.',
      'State shadow tidak tersedia setelah impor.',
      'Berkas state berubah selama pemeriksaan.'
    ].includes(message) ? message : 'Berkas tidak dapat dibaca atau tidak kompatibel dengan shadow.';
    console.error(`SNAPSHOT_SHADOW_CHECK_GAGAL: ${safeMessage}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main();
}
