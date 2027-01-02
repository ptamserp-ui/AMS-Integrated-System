import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  ChevronDown,
  ChevronRight,
  Database,
  FileCheck2,
  GitBranch,
  LayoutDashboard,
  Menu,
  Package,
  Search,
  Settings2,
  ShieldCheck,
  Truck,
  Users,
  Warehouse,
  X
} from 'lucide-react';
import { useDbTick } from '../../../hooks/useDbSync';
import { db } from '../../../services/pocketbase';
import type { DokumenInternal, PelangganB2B, ProdukKatalog, UserRole } from '../../../types';
import type {
  GenericMasterRecord,
  MasterAuditEntry,
  MasterCodeFormatRule,
  MasterGroupId,
  MasterProductErpOverlay,
  MasterSubmenuId
} from '../../../types/masterDatabase';
import { punyaIzin, type SesiLogin } from '../../../utils/autentikasi';
import { KUNCI_DOKUMEN_INTERNAL } from '../../../utils/dokumenInternal';
import {
  KUNCI_MASTER_AUDIT_LOGS,
  KUNCI_MASTER_CODE_RULES,
  KUNCI_MASTER_DB_COLLECTIONS,
  KUNCI_MASTER_PRODUCT_OVERLAY,
  buildUnifiedMasterProducts,
  computeMasterDashboardMetrics,
  getSubmenuDefinition,
  hydrateMasterCollections
} from '../../../utils/masterDatabase';
import {
  MASTER_GROUPS,
  MASTER_SUBMENU_DEFINITIONS,
  buildSampleTestingRecords
} from '../../../utils/masterDatabaseSchemas';
import { normalisasiProdukKatalog } from '../../../utils/productCatalog';
import { bangunProduk } from '../../../utils/website';
import { namaPengguna, peranPengguna } from '../../layout/Navbar';
import MasterDashboardView from './MasterDashboardView';
import MasterGenericSubmenuView from './MasterGenericSubmenuView';
import { MasterCodeAndAuditView, MasterSchemaAndErdView } from './MasterGovernanceViews';
import MasterProductView from './MasterProductView';

const DokumenInternalModule = lazy(() => import('../supporting/DokumenInternalModule'));

export interface MasterDatabaseModuleProps {
  currentRole: UserRole;
  sesi?: SesiLogin;
  initialSubmenu?: MasterSubmenuId;
  onSubmenuChange?: (submenu: MasterSubmenuId) => void;
  pelangganQuotationAwal?: PelangganB2B | null;
  onKonsumsiPelangganQuotation?: () => void;
  onOpenWebsiteCms?: () => void;
}

interface SidebarNavItem {
  id: MasterSubmenuId;
  groupId: MasterGroupId;
  label: string;
  numberLabel?: string;
}

const SIDEBAR_ITEMS: readonly SidebarNavItem[] = [
  { id: 'dashboard', groupId: 'overview', label: 'Master Database Dashboard' },
  ...MASTER_SUBMENU_DEFINITIONS.filter((d) => d.groupId === 'master-product').map((d) => ({
    id: d.id,
    groupId: d.groupId,
    label: d.label,
    numberLabel: d.numberLabel
  })),
  ...MASTER_SUBMENU_DEFINITIONS.filter((d) => d.groupId === 'master-supplier').map((d) => ({
    id: d.id,
    groupId: d.groupId,
    label: d.label,
    numberLabel: d.numberLabel
  })),
  ...MASTER_SUBMENU_DEFINITIONS.filter((d) => d.groupId === 'master-customer').map((d) => ({
    id: d.id,
    groupId: d.groupId,
    label: d.label,
    numberLabel: d.numberLabel
  })),
  { id: 'master-documents', groupId: 'master-documents', label: 'Master Documents (CDAKB & Quotation)', numberLabel: 'D.1' },
  { id: 'warehouse-zone', groupId: 'master-governance', label: 'Master Warehouse & Storage Zone', numberLabel: 'E.1' },
  { id: 'code-governance', groupId: 'master-governance', label: 'Code Format, Approval & Audit Trail', numberLabel: 'E.2' },
  { id: 'schema-erd', groupId: 'master-governance', label: 'Database Schema, ERD & REST API', numberLabel: 'E.3' }
];

const GROUP_ICONS: Record<MasterGroupId, typeof Database> = {
  overview: LayoutDashboard,
  'master-product': Package,
  'master-supplier': Truck,
  'master-customer': Users,
  'master-documents': FileCheck2,
  'master-governance': Settings2
};

export default function MasterDatabaseModule({
  currentRole,
  sesi,
  initialSubmenu = 'dashboard',
  onSubmenuChange,
  pelangganQuotationAwal,
  onKonsumsiPelangganQuotation,
  onOpenWebsiteCms
}: MasterDatabaseModuleProps) {
  const tick = useDbTick([
    'product_catalog',
    'website_draft',
    'website_published',
    'izin_edar',
    'pemasok',
    'sales_pelanggan',
    'gudang_unit',
    'penjualan',
    'purchase_order',
    'stok_gudang',
    'gudang_penerimaan',
    KUNCI_DOKUMEN_INTERNAL,
    KUNCI_MASTER_PRODUCT_OVERLAY,
    KUNCI_MASTER_DB_COLLECTIONS,
    KUNCI_MASTER_CODE_RULES,
    KUNCI_MASTER_AUDIT_LOGS
  ]);

  const [activeSubmenu, setActiveSubmenu] = useState<MasterSubmenuId>(
    pelangganQuotationAwal ? 'master-documents' : initialSubmenu
  );
  const [presetProductFilter, setPresetProductFilter] = useState<string | undefined>(undefined);
  const [expandedGroups, setExpandedGroups] = useState<Record<MasterGroupId, boolean>>({
    overview: true,
    'master-product': true,
    'master-supplier': false,
    'master-customer': false,
    'master-documents': true,
    'master-governance': false
  });
  const [menuQuery, setMenuQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    if (pelangganQuotationAwal) {
      setActiveSubmenu('master-documents');
      setExpandedGroups((prev) => ({ ...prev, 'master-documents': true }));
    }
  }, [pelangganQuotationAwal]);

  useEffect(() => {
    setActiveSubmenu(initialSubmenu);
    const hit = SIDEBAR_ITEMS.find((i) => i.id === initialSubmenu);
    if (hit) {
      setExpandedGroups((prev) => ({ ...prev, [hit.groupId]: true }));
    }
  }, [initialSubmenu]);

  const actorName = sesi?.namaLengkap || sesi?.namaPengguna || namaPengguna(currentRole);
  const actorRole = sesi?.namaPeran || peranPengguna(currentRole);

  const isDev = Boolean(sesi?.isHiddenDeveloper || currentRole === 'developer_it_support');
  const canCreate = Boolean(
    isDev ||
      punyaIzin(sesi, 'master-database', 'create') ||
      punyaIzin(sesi, 'product-catalog', 'create') ||
      (!sesi && ['pjt', 'sales_manager', 'it_admin', 'purchasing', 'kepala_gudang'].includes(currentRole))
  );
  const canUpdate = Boolean(
    isDev ||
      punyaIzin(sesi, 'master-database', 'update') ||
      punyaIzin(sesi, 'product-catalog', 'update') ||
      (!sesi && ['pjt', 'sales_manager', 'it_admin', 'purchasing', 'kepala_gudang'].includes(currentRole))
  );
  const canDelete = Boolean(
    isDev ||
      punyaIzin(sesi, 'master-database', 'delete') ||
      (!sesi && ['pjt', 'it_admin'].includes(currentRole))
  );
  const canApprove = Boolean(
    isDev ||
      punyaIzin(sesi, 'master-database', 'approve') ||
      (!sesi && ['pjt', 'qa_manager', 'sales_manager', 'management'].includes(currentRole))
  );
  const canExport = Boolean(
    isDev ||
      punyaIzin(sesi, 'master-database', 'export') ||
      punyaIzin(sesi, 'product-catalog', 'export') ||
      !sesi
  );
  const canManageWebsite = Boolean(
    isDev || punyaIzin(sesi, 'website', 'update') || punyaIzin(sesi, 'website', 'create')
  );

  const snapshot = useMemo(() => {
    void tick;
    const katalog = db.getProdukKatalog();
    const overlays = db.getMasterProductOverlays();
    const storedCollections = db.getMasterDbCollections();
    const pemasok = db.getPemasok();
    const pelanggan = db.getPelangganB2B();
    const gudang = db.getGudangFisik();
    const izinEdar = db.getIzinEdar();
    const websiteDraft = db.getWebsiteDraft();
    const websitePublished = db.getWebsiteTerbit();
    const penjualan = db.getPenjualan();
    const purchaseOrders = db.getPurchaseOrder();
    const stokGudang = db.getStokGudang();
    const penerimaan = db.getTerimaBarang();
    const dokumenInternal = db.getSettingJson<DokumenInternal[]>(KUNCI_DOKUMEN_INTERNAL) ?? [];

    const collections = hydrateMasterCollections({
      storedCollections,
      katalog,
      pemasok,
      pelanggan,
      gudang
    });

    const products = buildUnifiedMasterProducts({
      katalog,
      overlays,
      websiteDraft,
      websitePublished,
      izinEdar,
      penjualan,
      purchaseOrders,
      stokGudang,
      penerimaan,
      dokumenInternal
    });

    const codeRules = db.getMasterCodeRules();
    const auditLogs = db.getMasterAuditLogs();
    const metrics = computeMasterDashboardMetrics({
      products,
      collections,
      documentsCount: dokumenInternal.length
    });

    return {
      katalog,
      overlays,
      collections,
      products,
      codeRules,
      auditLogs,
      metrics
    };
  }, [tick]);

  const recordAudit = (entry: Omit<MasterAuditEntry, 'id' | 'timestamp'>) => {
    const full: MasterAuditEntry = {
      ...entry,
      id: `maud-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString()
    };
    db.appendMasterAuditLog(full);
    db.logAudit(
      `Master Database — ${entry.submenuLabel}`,
      `${entry.action}: ${entry.recordCode} — ${entry.recordName}`,
      entry.recordCode,
      entry.actorName,
      entry.actorRole,
      entry.changes.map((c) => ({ kolom: c.label, nilaiLama: c.oldValue, nilaiBaru: c.newValue }))
    );
  };

  const navigateTo = (id: MasterSubmenuId, presetFilter?: string) => {
    setActiveSubmenu(id);
    setPresetProductFilter(presetFilter);
    setMobileMenuOpen(false);
    const hit = SIDEBAR_ITEMS.find((i) => i.id === id);
    if (hit) {
      setExpandedGroups((prev) => ({ ...prev, [hit.groupId]: true }));
    }
    onSubmenuChange?.(id);
  };

  const handleCommitCatalogAndOverlays = ({
    nextKatalog,
    nextOverlays,
    audit,
    nextSequenceAfter,
    toggleCmsDraftVisibility
  }: {
    nextKatalog: ProdukKatalog[];
    nextOverlays: Record<string, MasterProductErpOverlay>;
    audit: Omit<MasterAuditEntry, 'id' | 'timestamp'>;
    nextSequenceAfter?: number;
    toggleCmsDraftVisibility?: { productId: string; visible: boolean };
  }) => {
    db.simpanProdukKatalog(nextKatalog);
    db.saveMasterProductOverlays(nextOverlays);

    if (toggleCmsDraftVisibility && canManageWebsite) {
      const currentDraft = db.getWebsiteDraft();
      const targetItem = currentDraft.produk.item.find((p) => p.id === toggleCmsDraftVisibility.productId);
      if (targetItem && targetItem.isActive !== toggleCmsDraftVisibility.visible) {
        db.setSettingJson('website_draft', {
          ...currentDraft,
          lastModifiedAt: Date.now(),
          lastModifiedBy: actorName,
          produk: {
            ...currentDraft.produk,
            item: currentDraft.produk.item.map((p) =>
              p.id === toggleCmsDraftVisibility.productId
                ? { ...p, isActive: toggleCmsDraftVisibility.visible }
                : p
            )
          }
        });
      }
    }

    if (nextSequenceAfter !== undefined) {
      const prevRule = snapshot.codeRules['product-master'];
      if (prevRule) {
        db.saveMasterCodeRules({
          ...snapshot.codeRules,
          'product-master': { ...prevRule, nextSequence: Math.max(prevRule.nextSequence, nextSequenceAfter) }
        });
      }
    }

    recordAudit(audit);
  };

  const handleImportFromNieRegistry = (): { added: number; message: string } => {
    const sumber = db.getSumberKontenWebsite();
    const produkRegister = bangunProduk(sumber);
    const existingKeys = new Set(
      snapshot.katalog.flatMap((p) => [p.sumberId, (p.nomorIzinEdar || '').trim().toUpperCase()])
    );
    const tambahan = produkRegister
      .filter((p) => !existingKeys.has(p.sumberId) && !existingKeys.has((p.nomorIzinEdar || '').trim().toUpperCase()))
      .map(normalisasiProdukKatalog);

    if (tambahan.length === 0) {
      return { added: 0, message: 'Seluruh produk dari Register Izin Edar sudah terdaftar di Master Product.' };
    }
    db.simpanProdukKatalog([...tambahan, ...snapshot.katalog]);
    recordAudit({
      submenuId: 'product-master',
      submenuLabel: 'Product Master',
      recordId: 'NIE-SYNC',
      recordCode: `${tambahan.length} SKU`,
      recordName: 'Impor dari Register Izin Edar RA',
      action: 'SYNC_CMS',
      actorName,
      actorRole,
      changes: [{ field: 'nie_sync', label: 'Sinkron Register NIE', oldValue: String(snapshot.katalog.length), newValue: String(snapshot.katalog.length + tambahan.length) }]
    });
    return {
      added: tambahan.length,
      message: `${tambahan.length} produk dari Register Izin Edar berhasil dimuat ke Master Product & diselaraskan ke CMS Website.`
    };
  };

  const handleSaveSubmenuRecords = (
    submenuId: MasterSubmenuId,
    nextRecords: GenericMasterRecord[],
    audit: Omit<MasterAuditEntry, 'id' | 'timestamp'>,
    nextSequenceAfter?: number
  ) => {
    const nextCollections = {
      ...snapshot.collections,
      [submenuId]: nextRecords
    };
    db.saveMasterDbCollections(nextCollections);

    if (nextSequenceAfter !== undefined) {
      const prevRule = snapshot.codeRules[submenuId];
      if (prevRule) {
        db.saveMasterCodeRules({
          ...snapshot.codeRules,
          [submenuId]: { ...prevRule, nextSequence: Math.max(prevRule.nextSequence, nextSequenceAfter) }
        });
      }
    }
    recordAudit(audit);
  };

  const handleQuickApprove = (submenuId: MasterSubmenuId, recordId: string, approved: boolean) => {
    const now = new Date().toISOString();
    const statusLabel = approved ? 'Approved' : 'Rejected';
    if (submenuId === 'product-master') {
      const prod = snapshot.products.find((p) => p.id === recordId);
      if (!prod) return;
      const prev = snapshot.overlays[recordId];
      if (!prev) return;
      db.saveMasterProductOverlays({
        ...snapshot.overlays,
        [recordId]: {
          ...prev,
          approvalStatus: statusLabel,
          approvedBy: actorName,
          approvedAt: now,
          productStatus: approved ? prev.productStatus : 'Inactive'
        }
      });
      recordAudit({
        submenuId: 'product-master',
        submenuLabel: 'Product Master',
        recordId,
        recordCode: prod.skuCode,
        recordName: prod.productName,
        action: approved ? 'APPROVE' : 'REJECT',
        actorName,
        actorRole,
        changes: [{ field: 'approvalStatus', label: 'Maker-Checker', oldValue: 'Pending Approval', newValue: statusLabel }]
      });
      return;
    }

    const list = snapshot.collections[submenuId] ?? [];
    const target = list.find((r) => r.id === recordId);
    if (!target) return;
    if (approved && target.migrationNeedsReview) {
      window.alert('Lengkapi dan simpan data migrasi melalui Edit di Customer Master sebelum persetujuan.');
      return;
    }
    const def = getSubmenuDefinition(submenuId);
    handleSaveSubmenuRecords(
      submenuId,
      list.map((r) =>
        r.id === recordId
          ? {
              ...r,
              approvalStatus: statusLabel,
              approvedBy: actorName,
              approvedAt: now,
              status: approved ? r.status : 'Inactive'
            }
          : r
      ),
      {
        submenuId,
        submenuLabel: def?.label || submenuId,
        recordId,
        recordCode: target.code,
        recordName: target.name,
        action: approved ? 'APPROVE' : 'REJECT',
        actorName,
        actorRole,
        changes: [{ field: 'approvalStatus', label: 'Maker-Checker', oldValue: 'Pending Approval', newValue: statusLabel }]
      }
    );
  };

  const handleLoadSampleData = () => {
    const samples = buildSampleTestingRecords(actorName);
    const merged: Record<string, GenericMasterRecord[]> = { ...snapshot.collections };
    let totalAdded = 0;
    for (const [subId, sampleRows] of Object.entries(samples)) {
      const existing = merged[subId] ?? [];
      const takenCodes = new Set(existing.map((r) => r.code.trim().toLowerCase()));
      const additions = sampleRows.filter((s) => !takenCodes.has(s.code.trim().toLowerCase()));
      if (additions.length > 0) {
        merged[subId] = [...additions, ...existing];
        totalAdded += additions.length;
      }
    }
    db.saveMasterDbCollections(merged);
    recordAudit({
      submenuId: 'dashboard',
      submenuLabel: 'Master Database Sample Seed',
      recordId: 'SAMPLE-SEED',
      recordCode: `${totalAdded} records`,
      recordName: 'Muat Sample Data Uji Coba Alkes',
      action: 'IMPORT',
      actorName,
      actorRole,
      changes: [{ field: 'sample', label: 'Sample Testing Data', oldValue: '0', newValue: `+${totalAdded} master records` }]
    });
  };

  const filteredSidebarItems = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    if (!q) return SIDEBAR_ITEMS;
    return SIDEBAR_ITEMS.filter((item) => item.label.toLowerCase().includes(q) || (item.numberLabel || '').toLowerCase().includes(q));
  }, [menuQuery]);

  const activeDef = getSubmenuDefinition(activeSubmenu);
  const totalAlerts =
    snapshot.metrics.nieExpiringOrExpiredCount +
    snapshot.metrics.pendingApprovalsCount +
    (snapshot.metrics.productsWithoutNieCount > 0 ? 1 : 0);

  const renderSidebarContent = () => (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          value={menuQuery}
          onChange={(e) => setMenuQuery(e.target.value)}
          placeholder="Cari menu master..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-blue-500 focus:bg-white"
        />
      </div>

      <nav aria-label="Menu Master Database" className="space-y-1.5">
        {MASTER_GROUPS.map((group) => {
          const items = filteredSidebarItems.filter((i) => i.groupId === group.id);
          if (items.length === 0) return null;
          const GroupIcon = GROUP_ICONS[group.id];
          const isOpen = menuQuery.trim().length > 0 || expandedGroups[group.id];
          return (
            <div key={group.id} className="rounded-xl border border-slate-100 bg-slate-50/50 overflow-hidden">
              <button
                type="button"
                onClick={() => setExpandedGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-bold text-slate-800 hover:bg-slate-100/80 cursor-pointer"
              >
                <span className="flex items-center gap-2 truncate">
                  <GroupIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                  <span className="truncate">{group.label}</span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  {group.badge && (
                    <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-2xs font-bold text-blue-700">
                      {group.badge}
                    </span>
                  )}
                  {isOpen ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
                </span>
              </button>

              {isOpen && (
                <div className="space-y-0.5 px-1.5 pb-1.5">
                  {items.map((item) => {
                    const isActive = activeSubmenu === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateTo(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                          isActive
                            ? 'bg-blue-600 font-bold text-white shadow-2xs'
                            : 'font-medium text-slate-600 hover:bg-blue-50 hover:text-blue-800'
                        }`}
                      >
                        <span className="truncate">
                          {item.numberLabel && (
                            <span className={`mr-1.5 font-mono text-2xs ${isActive ? 'text-blue-100' : 'text-slate-400'}`}>
                              {item.numberLabel}
                            </span>
                          )}
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top Enterprise Context & Notification Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs no-print">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="inline-flex lg:hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
          >
            <Menu className="h-4 w-4 text-blue-600" /> Menu Master
          </button>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-2xs">
              <Database className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold text-slate-900">MASTER DATABASE</h1>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-semibold text-slate-600">
                  <Building2 className="h-3 w-3 text-blue-600" /> PT Anugrahmitra Selaras · Multi-Branch
                </span>
              </div>
              <p className="text-2xs text-slate-500">
                Master Product · Principal/Supplier · Customer · Warehouse · Master Documents
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Jump Buttons */}
          <div className="hidden xl:flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs">
            {(
              [
                ['dashboard', 'Dashboard'],
                ['product-master', `Products (${snapshot.metrics.totalProducts})`],
                ['supplier-master', `Suppliers (${snapshot.metrics.totalSuppliers})`],
                ['customer-master', `Customers (${snapshot.metrics.totalCustomers})`],
                ['master-documents', 'Master Documents']
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => navigateTo(id)}
                className={`rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer ${
                  activeSubmenu === id ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* Notification Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifikasi Master Database"
              className="relative inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Bell className="h-4 w-4 text-blue-600" />
              {totalAlerts > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.2 text-2xs font-bold text-white">
                  {totalAlerts}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 z-30 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-lg text-xs space-y-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="font-bold text-slate-900">Notifikasi Kepatuhan Master Data</span>
                  <button type="button" onClick={() => setNotifOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    navigateTo('product-master', 'nie_alert');
                  }}
                  className="w-full rounded-xl bg-slate-50 p-2.5 text-left hover:bg-blue-50 cursor-pointer"
                >
                  <p className="font-semibold text-slate-800">NIE Akan Habis / Kedaluwarsa</p>
                  <p className="text-2xs text-slate-500">{snapshot.metrics.nieExpiringOrExpiredCount} produk perlu perhatian perpanjangan RBA.</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    navigateTo('product-master', 'no_nie');
                  }}
                  className="w-full rounded-xl bg-slate-50 p-2.5 text-left hover:bg-blue-50 cursor-pointer"
                >
                  <p className="font-semibold text-slate-800">Produk Wajib NIE Belum Lengkap</p>
                  <p className="text-2xs text-slate-500">{snapshot.metrics.productsWithoutNieCount} SKU rujukan memerlukan pengisian nomor AKL/AKD.</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    navigateTo('code-governance');
                  }}
                  className="w-full rounded-xl bg-slate-50 p-2.5 text-left hover:bg-blue-50 cursor-pointer"
                >
                  <p className="font-semibold text-slate-800">Antrean Maker-Checker Approval</p>
                  <p className="text-2xs text-slate-500">{snapshot.metrics.pendingApprovalsCount} pengajuan master menunggu persetujuan.</p>
                </button>
              </div>
            )}
          </div>

          <span className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-2xs font-bold text-blue-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            {canApprove ? 'Maker & Checker' : canUpdate ? 'Maker Access' : 'Read-Only'}
          </span>
        </div>
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-80 max-w-[85vw] overflow-y-auto bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="text-sm font-bold text-slate-900">Struktur Master Database</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="rounded-lg p-1 text-slate-500 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main 2-Column Enterprise Layout (Left Sidebar + Right Workspace) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[270px_minmax(0,1fr)] items-start">
        <aside className="hidden lg:block sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs no-print">
          {renderSidebarContent()}
        </aside>

        <div className="min-w-0">
          {activeSubmenu === 'dashboard' && (
            <MasterDashboardView
              metrics={snapshot.metrics}
              recentLogs={snapshot.auditLogs}
              canWrite={canCreate || canUpdate}
              onNavigateSubmenu={navigateTo}
              onOpenWebsiteCms={canManageWebsite ? onOpenWebsiteCms : undefined}
              onLoadSampleData={handleLoadSampleData}
            />
          )}

          {activeSubmenu === 'product-master' && (
            <MasterProductView
              products={snapshot.products}
              katalog={snapshot.katalog}
              overlays={snapshot.overlays}
              collections={snapshot.collections}
              codeRule={snapshot.codeRules['product-master']}
              auditLogs={snapshot.auditLogs}
              presetFilter={presetProductFilter}
              actorName={actorName}
              actorRole={actorRole}
              canCreate={canCreate}
              canUpdate={canUpdate}
              canDelete={canDelete}
              canApprove={canApprove}
              canExport={canExport}
              canManageWebsite={canManageWebsite}
              onCommitCatalogAndOverlays={handleCommitCatalogAndOverlays}
              onImportFromNieRegistry={handleImportFromNieRegistry}
              onOpenWebsiteCms={canManageWebsite ? onOpenWebsiteCms : undefined}
            />
          )}

          {activeSubmenu === 'master-documents' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-blue-200 bg-blue-50/60 px-4 py-3 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2 no-print">
                <span>
                  <strong>D.1 Master Documents:</strong> Pengelolaan terpusat seluruh Dokumen Internal Terkendali CDAKB (Quotation, Material Request, Delivery Order, PR, PO Umum, NCR, CAPA).
                </span>
                <span className="font-mono text-2xs font-bold text-blue-700">master_db.mst_controlled_documents</span>
              </div>
              <Suspense
                fallback={
                  <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                    Memuat Master Documents…
                  </div>
                }
              >
                <DokumenInternalModule
                  currentRole={currentRole}
                  sesi={sesi}
                  pelangganQuotationAwal={pelangganQuotationAwal}
                  onKonsumsiPelangganQuotation={onKonsumsiPelangganQuotation}
                />
              </Suspense>
            </div>
          )}

          {activeSubmenu === 'code-governance' && (
            <MasterCodeAndAuditView
              codeRules={snapshot.codeRules}
              auditLogs={snapshot.auditLogs}
              products={snapshot.products}
              collections={snapshot.collections}
              canConfigure={canApprove || isDev}
              canApprove={canApprove}
              onSaveCodeRules={(nextRules) => {
                db.saveMasterCodeRules(nextRules);
                recordAudit({
                  submenuId: 'code-governance',
                  submenuLabel: 'Code Format & Governance',
                  recordId: 'CODE-RULES',
                  recordCode: 'CONFIG',
                  recordName: 'Pembaruan Format Kode Otomatis & Kebijakan Approval',
                  action: 'UPDATE',
                  actorName,
                  actorRole,
                  changes: [{ field: 'codeRules', label: 'Code Format Rules', oldValue: 'Previous', newValue: 'Updated' }]
                });
              }}
              onQuickApproveRecord={handleQuickApprove}
            />
          )}

          {activeSubmenu === 'schema-erd' && <MasterSchemaAndErdView />}

          {activeSubmenu !== 'dashboard' &&
            activeSubmenu !== 'product-master' &&
            activeSubmenu !== 'master-documents' &&
            activeSubmenu !== 'code-governance' &&
            activeSubmenu !== 'schema-erd' &&
            activeDef && (
              <MasterGenericSubmenuView
                key={activeDef.id}
                definition={activeDef}
                records={snapshot.collections[activeDef.id] ?? []}
                allCollections={snapshot.collections}
                allProducts={snapshot.products}
                codeRule={snapshot.codeRules[activeDef.id]}
                auditLogs={snapshot.auditLogs}
                actorName={actorName}
                actorRole={actorRole}
                canCreate={canCreate}
                canUpdate={canUpdate}
                canDelete={canDelete}
                canApprove={canApprove}
                canExport={canExport}
                onSaveRecords={(nextRecords, audit, nextSeq) =>
                  handleSaveSubmenuRecords(activeDef.id, nextRecords, audit, nextSeq)
                }
              />
            )}
        </div>
      </div>
    </div>
  );
}
