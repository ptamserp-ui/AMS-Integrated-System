import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDeploymentEnv } from '../server/envLoader';
import { ServerDataSyncStore, mergeCatalogIntoDraftConfig, mergeCatalogIntoPublishedSnapshot } from '../server/dataSyncStore';
import { ServerRbacStore } from '../server/rbacStore';
import { ServerCustomerStore } from '../server/customerStore';
import { getFirebaseAdminDb, initializeFirebaseAdmin } from '../server/firebaseAdmin';
import { isProtectedCatalogOrWebsiteKey } from '../src/utils/purgeProtection';
import { buatKatalogProdukDariDaftarHarga } from '../src/utils/productCatalog';

function isNieSeedDummyProduct(item: unknown): boolean {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const rec = item as { id?: unknown; sumberId?: unknown; dikunci?: unknown };
  if (rec.dikunci === true) return false;
  return (
    (typeof rec.id === 'string' && /^produk-NIE-00[1-6]$/.test(rec.id)) ||
    (typeof rec.sumberId === 'string' && /^NIE-00[1-6]$/.test(rec.sumberId))
  );
}

async function cleanFirestoreNonPreserved(rootDir: string): Promise<{
  deletedSyncDocs: number;
  keptSyncDocs: string[];
  deletedOtherDocs: number;
}> {
  const status = initializeFirebaseAdmin({ rootDir, forceReinit: true });
  const adminDb = getFirebaseAdminDb();
  if (!status.initialized || !adminDb) {
    throw new Error(`Firebase Admin belum terhubung: ${status.lastError || 'tidak tersedia'}`);
  }
  const preservedCollections = new Set(['public_site', 'ams_media_assets', 'ams_rbac_roles', 'ams_rbac_users']);
  let deletedSyncDocs = 0;
  let deletedOtherDocs = 0;
  const keptSyncDocs: string[] = [];

  const collections = await adminDb.listCollections();
  for (const col of collections) {
    if (preservedCollections.has(col.id)) continue;
    if (col.id === 'ams_sync_entries') {
      const snap = await col.get();
      for (const docSnap of snap.docs) {
        if (isProtectedCatalogOrWebsiteKey(docSnap.id) || docSnap.id === 'sistem_data_manifest') {
          keptSyncDocs.push(docSnap.id);
        } else {
          await docSnap.ref.delete();
          deletedSyncDocs += 1;
        }
      }
      continue;
    }
    if (col.id.startsWith('ams_') && col.id !== 'ams_archives') {
      const snap = await col.get();
      for (const docSnap of snap.docs) {
        await docSnap.ref.delete();
        deletedOtherDocs += 1;
      }
    }
  }
  return { deletedSyncDocs, keptSyncDocs, deletedOtherDocs };
}

export async function purgeDirectoryNonPreserved(options: {
  dataDir: string;
  actor: string;
  expectedProducts?: number;
  stripNieSeed?: boolean;
  seed114IfMissing?: boolean;
  syncDataSnapshotFile?: boolean;
}): Promise<{
  dataDir: string;
  deletedCount: number;
  keptKeys: string[];
  productCount: number;
  rbacUsers: number;
  rbacRoles: number;
  customerAccounts: number;
  revision: number;
  cleanSlateEpoch: number;
}> {
  const dataDir = path.resolve(options.dataDir);
  if (!fs.existsSync(dataDir)) {
    throw new Error(`Direktori data tidak ditemukan: ${dataDir}`);
  }

  const syncStore = new ServerDataSyncStore(dataDir);
  let catalogEntry = syncStore.getEntry('product_catalog');
  let catalogItems = Array.isArray(catalogEntry?.value) ? [...catalogEntry.value] : null;

  if ((!catalogItems || catalogItems.length === 0) && options.seed114IfMissing) {
    catalogItems = buatKatalogProdukDariDaftarHarga();
    syncStore.setKey('product_catalog', catalogItems, options.actor);
  } else if (catalogItems && options.stripNieSeed) {
    const filtered = catalogItems.filter((item) => !isNieSeedDummyProduct(item));
    if (filtered.length !== catalogItems.length) {
      catalogItems = filtered;
      syncStore.setKey('product_catalog', catalogItems, options.actor);
      const draft = syncStore.getEntry('website_draft')?.value as Record<string, unknown> | undefined;
      if (draft) {
        const nextDraft = mergeCatalogIntoDraftConfig(draft, catalogItems, options.actor);
        if (nextDraft) syncStore.setKey('website_draft', nextDraft, options.actor);
      }
      const published = syncStore.getEntry('website_published')?.value as Record<string, unknown> | undefined;
      if (published) {
        const nextPub = mergeCatalogIntoPublishedSnapshot(published, catalogItems, options.actor);
        if (nextPub) {
          syncStore.setKey('website_published', nextPub, options.actor);
          if (options.syncDataSnapshotFile) {
            const snapFile = path.join(dataDir, 'website-published.json');
            if (fs.existsSync(snapFile)) {
              fs.writeFileSync(snapFile, JSON.stringify(nextPub, null, 2), 'utf8');
            }
          }
        }
      }
    }
  }

  catalogEntry = syncStore.getEntry('product_catalog');
  const finalCatalog = Array.isArray(catalogEntry?.value) ? catalogEntry.value : [];
  if (options.expectedProducts !== undefined && finalCatalog.length !== options.expectedProducts) {
    throw new Error(
      `Jumlah produk katalog (${finalCatalog.length}) tidak sesuai target (${options.expectedProducts}); penghapusan dibatalkan.`
    );
  }

  const purgeRes = syncStore.purgeAllNonPreserved(options.actor);

  let rbacUsers = 0;
  let rbacRoles = 0;
  const rbacFile = path.join(dataDir, 'rbac-db.json');
  if (fs.existsSync(rbacFile)) {
    const rbacStore = new ServerRbacStore(dataDir);
    rbacStore.clearAuditHistory();
    rbacUsers = rbacStore.listAllUsersForCloudSync().length;
    rbacRoles = rbacStore.listRoles().length;
  }

  let customerAccounts = 0;
  const customerFile = path.join(dataDir, 'customer-portal-db.json');
  if (fs.existsSync(customerFile)) {
    const customerStore = new ServerCustomerStore(dataDir);
    const res = customerStore.clearNonAccountData();
    customerAccounts = res.customersPreserved;
  }

  for (const trafficFile of [
    'traffic-monitor.sqlite',
    'traffic-monitor.sqlite-wal',
    'traffic-monitor.sqlite-shm'
  ]) {
    const target = path.join(dataDir, trafficFile);
    if (fs.existsSync(target)) {
      try {
        fs.unlinkSync(target);
      } catch {
        /* abaikan bila berkas sedang dikunci proses aktif */
      }
    }
  }

  return {
    dataDir,
    deletedCount: purgeRes.deleted.length,
    keptKeys: purgeRes.kept.sort(),
    productCount: finalCatalog.length,
    rbacUsers,
    rbacRoles,
    customerAccounts,
    revision: purgeRes.revision,
    cleanSlateEpoch: purgeRes.cleanSlateEpoch
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (!args.includes('--confirm-purge-non-preserved')) {
    throw new Error('Wajib menyertakan --confirm-purge-non-preserved.');
  }
  const rootDir = path.resolve(process.cwd());
  loadDeploymentEnv(rootDir);

  const dirArg = args.find((a) => a.startsWith('--data-dir='))?.slice('--data-dir='.length);
  const expectedMatch = args.find((a) => a.startsWith('--expected-products='))?.match(/^--expected-products=([1-9]\d*)$/);
  const expectedProducts = expectedMatch ? Number(expectedMatch[1]) : undefined;
  const stripNieSeed = args.includes('--strip-nie-seed');
  const seed114IfMissing = args.includes('--seed-114-if-missing');
  const cleanFirestore = args.includes('--clean-firestore');
  const syncDataSnapshotFile = args.includes('--sync-data-snapshot-file');

  const dataDir = dirArg ? path.resolve(rootDir, dirArg) : path.resolve(process.env.AMS_DATA_DIR?.trim() || path.join(rootDir, 'data'));

  const summary = await purgeDirectoryNonPreserved({
    dataDir,
    actor: 'clean-slate-cli',
    expectedProducts,
    stripNieSeed,
    seed114IfMissing,
    syncDataSnapshotFile
  });

  let firestoreSummary: Awaited<ReturnType<typeof cleanFirestoreNonPreserved>> | null = null;
  if (cleanFirestore) {
    firestoreSummary = await cleanFirestoreNonPreserved(rootDir);
  }

  console.log(
    `CLEAN_SLATE_OK: deleted=${summary.deletedCount}, products=${summary.productCount}, ` +
    `kept=[${summary.keptKeys.join(',')}], rbacUsers=${summary.rbacUsers}, rbacRoles=${summary.rbacRoles}, ` +
    `customerAccounts=${summary.customerAccounts}, revision=${summary.revision}, epoch=${summary.cleanSlateEpoch}` +
    (firestoreSummary
      ? `, firestoreDeletedSync=${firestoreSummary.deletedSyncDocs}, firestoreDeletedOther=${firestoreSummary.deletedOtherDocs}, firestoreKeptSync=[${firestoreSummary.keptSyncDocs.join(',')}]`
      : '')
  );
}

const scriptFile = fileURLToPath(import.meta.url);
const isDirectExecution = Boolean(process.argv[1] && path.resolve(process.argv[1]) === path.resolve(scriptFile));
if (isDirectExecution) {
  main().catch((error: unknown) => {
    console.error('CLEAN_SLATE_GAGAL:', error instanceof Error ? error.message : 'Kesalahan tidak diketahui');
    process.exitCode = 1;
  });
}
