import { isLegacyRbacSyncKey, isValidSyncKey, type AppStateDatabase } from '../dataSyncStore';

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const counter = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const own = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);

export class RuntimeSyncSnapshotError extends Error {}

export function assertRuntimeSyncSnapshot(value: unknown): asserts value is AppStateDatabase {
  if (!record(value) || value.version !== 1 || !counter(value.revision) ||
      !record(value.entries) || !record(value.keyVersions) ||
      Object.keys(value).some((key) => !['version', 'revision', 'entries', 'keyVersions'].includes(key))) {
    throw new RuntimeSyncSnapshotError('Snapshot runtime PostgreSQL tidak valid atau versinya tidak didukung.');
  }
  for (const [key, version] of Object.entries(value.keyVersions)) {
    if (!isValidSyncKey(key) || isLegacyRbacSyncKey(key) || !counter(version) || version === 0) {
      throw new RuntimeSyncSnapshotError('Peta versi snapshot runtime PostgreSQL tidak valid.');
    }
  }
  for (const [key, entry] of Object.entries(value.entries)) {
    if (!isValidSyncKey(key) || isLegacyRbacSyncKey(key) || !record(entry) ||
        !own(entry, 'value') || !counter(entry.version) || entry.version === 0 ||
        value.keyVersions[key] !== entry.version ||
        typeof entry.updatedAt !== 'string' || !Number.isFinite(Date.parse(entry.updatedAt)) ||
        typeof entry.updatedBy !== 'string' || !entry.updatedBy.trim() ||
        Object.keys(entry).some((field) => !['value', 'version', 'updatedAt', 'updatedBy'].includes(field))) {
      throw new RuntimeSyncSnapshotError('Entri snapshot runtime PostgreSQL tidak valid atau versinya tidak konsisten.');
    }
  }
}
