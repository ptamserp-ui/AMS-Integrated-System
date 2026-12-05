import { Client } from 'pg';
import {
  ServerDataSyncStore,
  SyncVersionConflictError,
  SyncRevisionConflictError,
  type AppStateDatabase
} from '../dataSyncStore';
import { assertRuntimeSyncSnapshot, RuntimeSyncSnapshotError } from './syncSnapshot';

type Operation = 'set' | 'batch' | 'delete' | 'reset';
const LOCK_SQL = "SELECT pg_try_advisory_lock(hashtextextended('ams_runtime.sync_state', 0)) AS acquired";
class RuntimeSyncStoreError extends Error {}

export class PostgresDataSyncStore {
  private healthy = true;
  private queue: Promise<void> = Promise.resolve();
  private view: ServerDataSyncStore;

  private constructor(private readonly client: Client, private snapshot: AppStateDatabase) {
    this.view = this.makeView(snapshot);
    client.on('error', () => this.markUnavailable());
    client.on('end', () => this.markUnavailable());
  }

  static async connect(connectionString: string): Promise<PostgresDataSyncStore> {
    if (!connectionString.trim()) throw new Error('AMS_POSTGRES_URL wajib diisi untuk penyimpanan sync PostgreSQL.');
    let client: Client;
    try {
      client = new Client({
        connectionString,
        application_name: 'ams-sync-runtime',
        connectionTimeoutMillis: 10000,
        statement_timeout: 15000,
        query_timeout: 20000,
        keepAlive: true
      });
    } catch {
      throw new Error('Konfigurasi koneksi sync PostgreSQL tidak valid; periksa environment server terlindungi.');
    }
    client.on('error', () => {
      console.error('[postgres-sync] Koneksi PostgreSQL bermasalah; jangan melakukan cutover atau menghapus sumber lama.');
    });
    try {
      await client.connect();
      const lock = await client.query<{ acquired: boolean }>(LOCK_SQL);
      if (!lock.rows[0]?.acquired) {
        throw new RuntimeSyncStoreError('Writer PostgreSQL lain masih aktif. Jalankan hanya satu proses AMS.');
      }
      const result = await client.query<{ snapshot: unknown; revision: string }>(
        'SELECT snapshot, revision FROM ams_runtime.sync_state WHERE singleton'
      );
      if (result.rows.length !== 1) throw new RuntimeSyncStoreError('Snapshot PostgreSQL belum diimpor; startup dibatalkan.');
      const { snapshot, revision } = result.rows[0];
      assertRuntimeSyncSnapshot(snapshot);
      if (snapshot.revision !== Number(revision)) throw new RuntimeSyncStoreError('Revisi snapshot PostgreSQL tidak konsisten.');
      const journal = await client.query<{ matches: boolean }>(
        'SELECT EXISTS (SELECT 1 FROM ams_runtime.sync_journal WHERE revision = $1 AND snapshot = $2::jsonb) AS matches',
        [snapshot.revision, JSON.stringify(snapshot)]
      );
      if (!journal.rows[0]?.matches) throw new RuntimeSyncStoreError('Jurnal PostgreSQL tidak sesuai snapshot; rekonsiliasi diperlukan.');
      return new PostgresDataSyncStore(client, snapshot);
    } catch (error) {
      try {
        await client.end();
      } catch {
        console.error('[postgres-sync] Penutupan koneksi startup gagal; periksa koneksi melalui log database terlindungi.');
      }
      if (error instanceof RuntimeSyncStoreError || error instanceof RuntimeSyncSnapshotError) throw error;
      throw new Error('Startup penyimpanan sync PostgreSQL gagal; periksa koneksi, izin, dan migrasi runtime.');
    }
  }

  private makeView(snapshot: AppStateDatabase, write?: (next: AppStateDatabase) => void): ServerDataSyncStore {
    return new ServerDataSyncStore({
      read: () => structuredClone(snapshot),
      write: (next) => {
        if (!write) throw new Error('Snapshot PostgreSQL baca-saja tidak boleh diubah langsung.');
        write(next);
      }
    });
  }

  private markUnavailable(): void {
    this.healthy = false;
  }

  private assertHealthy(): void {
    if (!this.healthy) throw new Error('Penyimpanan PostgreSQL tidak tersedia; restart AMS setelah rekonsiliasi.');
  }

  public isAvailable(): boolean { return this.healthy; }
  public getRevision() { this.assertHealthy(); return this.view.getRevision(); }
  public getVersions(keys: string[]) { this.assertHealthy(); return this.view.getVersions(keys); }
  public assertExpectedVersions(keys: string[], versions: Record<string, number>) {
    this.assertHealthy();
    this.view.assertExpectedVersions(keys, versions);
  }
  public hasKey(key: string) { this.assertHealthy(); return this.view.hasKey(key); }
  public getEntry(key: string) { this.assertHealthy(); return structuredClone(this.view.getEntry(key)); }
  public getPublicWebsiteMedia(id: string, snapshot: unknown) {
    this.assertHealthy();
    return this.view.getPublicWebsiteMedia(id, snapshot);
  }
  public getPublicState() { this.assertHealthy(); return structuredClone(this.view.getPublicState()); }
  public getCleanSlateEpoch() { this.assertHealthy(); return this.view.getCleanSlateEpoch(); }
  public isCleanSlateActive() { this.assertHealthy(); return this.view.isCleanSlateActive(); }
  public getAllState(versions?: Record<string, number>) {
    this.assertHealthy();
    return structuredClone(this.view.getAllState(versions));
  }

  private mutate<T>(operation: Operation, actor: string, apply: (store: ServerDataSyncStore) => T): Promise<T> {
    const run = async (): Promise<T> => {
      this.assertHealthy();
      let transaction = false;
      let committing = false;
      try {
        await this.client.query('BEGIN');
        transaction = true;
        const row = await this.client.query<{ matches: boolean }>(
          'SELECT snapshot = $1::jsonb AS matches FROM ams_runtime.sync_state WHERE singleton FOR UPDATE',
          [JSON.stringify(this.snapshot)]
        );
        if (row.rows.length !== 1 || !row.rows[0].matches) {
          this.markUnavailable();
          throw new Error('Snapshot PostgreSQL berubah di luar writer AMS; rekonsiliasi diperlukan.');
        }
        let next = this.snapshot;
        const staged = this.makeView(this.snapshot, (value) => { next = value; });
        const result = apply(staged);
        if (next !== this.snapshot) {
          const serialized = JSON.stringify(next);
          const durable: unknown = JSON.parse(serialized);
          assertRuntimeSyncSnapshot(durable);
          await this.client.query(
            'INSERT INTO ams_runtime.sync_journal (revision, snapshot, operation, actor) VALUES ($1, $2::jsonb, $3, $4)',
            [next.revision, serialized, operation, actor]
          );
          await this.client.query(
            'UPDATE ams_runtime.sync_state SET revision = $1, snapshot = $2::jsonb WHERE singleton',
            [next.revision, serialized]
          );
          next = durable;
        }
        committing = true;
        const commit = await this.client.query('COMMIT');
        if (commit.command !== 'COMMIT') throw new Error('Transaksi tidak dikonfirmasi COMMIT.');
        transaction = false;
        this.snapshot = next;
        this.view = this.makeView(next);
        return structuredClone(result);
      } catch (error) {
        if (committing) this.markUnavailable();
        if (transaction) {
          try {
            await this.client.query('ROLLBACK');
          } catch {
            this.markUnavailable();
            console.error('[postgres-sync] Rollback koneksi gagal; writer dinonaktifkan sampai restart dan rekonsiliasi.');
          }
        }
        if (error instanceof SyncVersionConflictError || error instanceof SyncRevisionConflictError) throw error;
        console.error('[postgres-sync] Mutasi gagal; respons sukses dan siaran tidak boleh dikirim.');
        throw new Error('Mutasi PostgreSQL gagal atau hasil commit belum pasti; rekonsiliasi sebelum mencoba ulang.');
      }
    };
    const pending = this.queue.then(run);
    this.queue = pending.then(() => undefined, () => undefined);
    return pending;
  }

  public setKey(...args: Parameters<ServerDataSyncStore['setKey']>): Promise<ReturnType<ServerDataSyncStore['setKey']>> {
    const [key, value, actor, expected] = structuredClone(args);
    const versions = this.getVersions([key]);
    return this.mutate('set', actor, (store) =>
      store.setKey(key, value, actor, expected ?? versions[key]));
  }

  public setBatch(...args: Parameters<ServerDataSyncStore['setBatch']>): Promise<ReturnType<ServerDataSyncStore['setBatch']>> {
    const [updates, deletes = [], actor, expected] = structuredClone(args);
    const versions = expected ?? this.getVersions([...Object.keys(updates), ...deletes]);
    return this.mutate('batch', actor, (store) => store.setBatch(updates, deletes, actor, versions));
  }

  public deleteKey(...args: Parameters<ServerDataSyncStore['deleteKey']>): Promise<ReturnType<ServerDataSyncStore['deleteKey']>> {
    const [key, expected] = args;
    const versions = this.getVersions([key]);
    return this.mutate('delete', 'sync-delete', (store) => store.deleteKey(key, expected ?? versions[key]));
  }

  public resetAll(...args: Parameters<ServerDataSyncStore['resetAll']>): Promise<ReturnType<ServerDataSyncStore['resetAll']>> {
    return this.mutate('reset', 'sync-reset', (store) => store.resetAll(...args));
  }

  public purgeAllNonPreserved(...args: Parameters<ServerDataSyncStore['purgeAllNonPreserved']>): Promise<ReturnType<ServerDataSyncStore['purgeAllNonPreserved']>> {
    const [actor] = args;
    return this.mutate('reset', actor || 'sync-purge-non-preserved', (store) => store.purgeAllNonPreserved(...args));
  }

  public hydrateFromCloud(..._args: Parameters<ServerDataSyncStore['hydrateFromCloud']>): Promise<ReturnType<ServerDataSyncStore['hydrateFromCloud']>> {
    return Promise.reject(new Error('Pemulihan cloud otomatis dinonaktifkan untuk runtime PostgreSQL; gunakan migrasi dan rekonsiliasi eksplisit.'));
  }

  public async close(): Promise<void> {
    this.markUnavailable();
    await this.queue;
    await this.client.end();
  }
}
