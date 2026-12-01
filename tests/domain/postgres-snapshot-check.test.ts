import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile, type ExecFileException } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { ServerDataSyncStore } from '../../server/dataSyncStore';
import { checkPostgresSnapshot } from '../../scripts/check-postgres-snapshot';
import { assertRuntimeSyncSnapshot } from '../../server/postgres/syncSnapshot';

// Startup PostgreSQL/WASM pada VPS bersama bukan operasi unit dengan SLA 5 detik.
const integrationTimeout = 40000;
const cliTimeout = 30000;
function runSnapshotCli(file: string) {
  const script = fileURLToPath(new URL('../../scripts/check-postgres-snapshot.ts', import.meta.url));
  return new Promise<{ error: ExecFileException | null; stdout: string; stderr: string }>((resolve) => {
    execFile(process.execPath, ['--import', 'tsx', script, file],
      { encoding: 'utf8', timeout: cliTimeout },
      (error, stdout, stderr) => resolve({ error, stdout, stderr }));
  });
}

describe('pemeriksaan snapshot PostgreSQL baca-saja', () => {
  const dirs: string[] = [];
  const makeDir = () => {
    const dir = mkdtempSync(join(tmpdir(), 'ams-snapshot-check-'));
    dirs.push(dir);
    return dir;
  };
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('menyimpan mutasi melalui persistence tanpa direktori disk dan mempertahankan tombstone', () => {
    let snapshot = { version: 1, revision: 0, entries: {}, keyVersions: {} };
    const store = new ServerDataSyncStore({
      read: () => snapshot,
      write: (next) => { snapshot = next; }
    });
    store.setKey('sales_pelanggan', [{ id: 'synthetic' }], 'test', 0);
    store.deleteKey('sales_pelanggan', 1);
    expect(snapshot).toEqual({
      version: 1, revision: 2, entries: {}, keyVersions: { sales_pelanggan: 2 }
    });
    expect(() => assertRuntimeSyncSnapshot(snapshot)).not.toThrow();
  });

  it('tidak menerbitkan state baru ketika persistence menolak penulisan', () => {
    const store = new ServerDataSyncStore({
      read: () => ({ version: 1, revision: 0, entries: {}, keyVersions: {} }),
      write: () => { throw new Error('Persistence unavailable'); }
    });
    expect(() => store.setKey('sales_pelanggan', [], 'test', 0)).toThrow('Persistence unavailable');
    expect(store.getRevision()).toBe(0);
    expect(store.getEntry('sales_pelanggan')).toBeUndefined();
  });

  it('menolak snapshot runtime dengan versi berbeda atau metadata tak didukung tanpa membuang data', () => {
    const snapshot = {
      version: 1, revision: 2,
      entries: { a: { value: null, version: 1, updatedAt: '2026-12-01T00:00:00.000Z', updatedBy: 'test' } },
      keyVersions: { a: 2 }
    };
    const before = structuredClone(snapshot);
    expect(() => assertRuntimeSyncSnapshot(snapshot)).toThrow(/versinya tidak konsisten/);
    expect(snapshot).toEqual(before);
    expect(() => assertRuntimeSyncSnapshot({
      version: 1, revision: 0, entries: {}, keyVersions: {}, unsupported: true
    })).toThrow(/tidak didukung/);
  });

  it('menguji snapshot store sintetis dan tombstone tanpa mengubah file sumber', async () => {
    const dir = makeDir();
    const store = new ServerDataSyncStore(dir);
    store.setKey('a', [{ id: 'synthetic' }], 'test');
    store.setKey('b', [], 'test');
    store.deleteKey('b', 1);
    const file = join(dir, 'app-state.json');
    const original = readFileSync(file);
    expect(await checkPostgresSnapshot(file)).toEqual({ revision: 3, activeEntries: 1, tombstones: 1 });
    expect(readFileSync(file)).toEqual(original);
  }, integrationTimeout);

  it('menolak sumber yang memiliki file sementara tanpa mengubah sumber', async () => {
    const dir = makeDir();
    const file = join(dir, 'app-state.json');
    const source = '{"version":1,"revision":0,"entries":{},"keyVersions":{}}';
    writeFileSync(file, source);
    writeFileSync(`${file}.tmp`, 'pending');
    await expect(checkPostgresSnapshot(file)).rejects.toThrow(/sementara state ditemukan/);
    expect(readFileSync(file, 'utf8')).toBe(source);
    expect(readFileSync(`${file}.tmp`, 'utf8')).toBe('pending');
  });

  it('melaporkan snapshot kosong tanpa menciptakan data sumber', async () => {
    const dir = makeDir();
    const file = join(dir, 'app-state.json');
    const source = '{"version":1,"revision":0,"entries":{},"keyVersions":{}}';
    writeFileSync(file, source);
    const result = await runSnapshotCli(file);
    expect(result.error).toBeNull();
    expect(result.stdout).toContain('SNAPSHOT_SHADOW_CHECK_OK: revision=0, entries=0, tombstones=0');
    expect(readFileSync(file, 'utf8')).toBe(source);
  }, integrationTimeout);

  it('menolak snapshot tidak kompatibel tanpa membocorkan isi pada output CLI', async () => {
    const dir = makeDir();
    const file = join(dir, 'app-state.json');
    const source = JSON.stringify({
      version: 1, revision: 1,
      entries: { a: { value: ['sensitive-fixture'], version: 1, updatedAt: 'sensitive-fixture', updatedBy: 'test' } },
      keyVersions: { a: 1 }
    });
    writeFileSync(file, source);
    const result = await runSnapshotCli(file);
    expect(result.error).toMatchObject({ code: 1, killed: false, signal: null });
    expect(result.stderr).toContain('SNAPSHOT_SHADOW_CHECK_GAGAL');
    expect(result.stderr).not.toContain('sensitive-fixture');
    expect(result.stdout).not.toContain('sensitive-fixture');
    expect(readFileSync(file, 'utf8')).toBe(source);
  }, integrationTimeout);
});
