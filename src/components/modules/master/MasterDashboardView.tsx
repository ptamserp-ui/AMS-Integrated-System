import {
  AlertTriangle,
  ArrowRight,
  Barcode,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileCheck2,
  Globe,
  History,
  Layers,
  Package,
  ShieldAlert,
  Sparkles,
  Truck,
  Users,
  Warehouse
} from 'lucide-react';
import type {
  MasterAuditEntry,
  MasterSubmenuId
} from '../../../types/masterDatabase';
import type { DashboardMetricsSummary } from '../../../utils/masterDatabase';

interface MasterDashboardViewProps {
  metrics: DashboardMetricsSummary;
  recentLogs: MasterAuditEntry[];
  canWrite: boolean;
  onNavigateSubmenu: (submenu: MasterSubmenuId, presetFilter?: string) => void;
  onOpenWebsiteCms?: () => void;
  onLoadSampleData: () => void;
}

export default function MasterDashboardView({
  metrics,
  recentLogs,
  canWrite,
  onNavigateSubmenu,
  onOpenWebsiteCms,
  onLoadSampleData
}: MasterDashboardViewProps) {
  const kpiCards = [
    {
      label: 'Total Master Product',
      value: metrics.totalProducts,
      sub: `${metrics.websiteLiveProductsCount} tayang di Website`,
      icon: Package,
      accent: 'bg-blue-50 text-blue-700 border-blue-200',
      onClick: () => onNavigateSubmenu('product-master')
    },
    {
      label: 'Total Principal',
      value: metrics.totalPrincipals,
      sub: 'Manufacturer & pemilik NIE',
      icon: Layers,
      accent: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      onClick: () => onNavigateSubmenu('principal-master')
    },
    {
      label: 'Total Supplier',
      value: metrics.totalSuppliers,
      sub: 'Vendor ber-SDAK / CDAKB',
      icon: Truck,
      accent: 'bg-sky-50 text-sky-700 border-sky-200',
      onClick: () => onNavigateSubmenu('supplier-master')
    },
    {
      label: 'Total Customer',
      value: metrics.totalCustomers,
      sub: '11 kategori fasyankes & B2B',
      icon: Users,
      accent: 'bg-blue-50 text-blue-700 border-blue-200',
      onClick: () => onNavigateSubmenu('customer-master')
    },
    {
      label: 'Total Warehouse & Zone',
      value: metrics.totalWarehouses,
      sub: 'Cold chain, released & karantina',
      icon: Warehouse,
      accent: 'bg-slate-100 text-slate-700 border-slate-200',
      onClick: () => onNavigateSubmenu('warehouse-zone')
    },
    {
      label: 'Total Active Master',
      value: metrics.totalActiveMasters,
      sub: 'Siap digunakan transaksi ERP',
      icon: CheckCircle2,
      accent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      onClick: () => onNavigateSubmenu('product-master')
    },
    {
      label: 'Total Inactive / Archived',
      value: metrics.totalInactiveMasters,
      sub: 'Nonaktif dengan histori utuh',
      icon: Database,
      accent: 'bg-slate-100 text-slate-600 border-slate-200',
      onClick: () => onNavigateSubmenu('product-master', 'inactive')
    },
    {
      label: 'NIE Expiring / Expired',
      value: metrics.nieExpiringOrExpiredCount,
      sub: 'Registrasi AKL/AKD <= 180 hari',
      icon: ShieldAlert,
      accent:
        metrics.nieExpiringOrExpiredCount > 0
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200',
      onClick: () => onNavigateSubmenu('product-master', 'nie_alert')
    },
    {
      label: 'Product Without Barcode',
      value: metrics.productsWithoutBarcodeCount,
      sub: 'Perlu pelabelan GS1 / UDI',
      icon: Barcode,
      accent:
        metrics.productsWithoutBarcodeCount > 0
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200',
      onClick: () => onNavigateSubmenu('product-master', 'no_barcode')
    },
    {
      label: 'Product Without NIE',
      value: metrics.productsWithoutNieCount,
      sub: 'Produk wajib NIE belum terisi',
      icon: AlertTriangle,
      accent:
        metrics.productsWithoutNieCount > 0
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200',
      onClick: () => onNavigateSubmenu('product-master', 'no_nie')
    },
    {
      label: 'Incomplete Master Data',
      value: metrics.incompleteMasterCount,
      sub: 'Atribut pajak / izin / harga kosong',
      icon: Building2,
      accent:
        metrics.incompleteMasterCount > 0
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200',
      onClick: () => onNavigateSubmenu('product-master')
    },
    {
      label: 'Master Documents & Approval',
      value: metrics.totalDocuments,
      sub: `${metrics.pendingApprovalsCount} antrean Maker-Checker`,
      icon: FileCheck2,
      accent: 'bg-blue-50 text-blue-700 border-blue-200',
      onClick: () =>
        metrics.pendingApprovalsCount > 0
          ? onNavigateSubmenu('code-governance')
          : onNavigateSubmenu('master-documents')
    }
  ];

  const maxProdCat = Math.max(1, ...metrics.productByCategory.map((c) => c.count));
  const maxCustCat = Math.max(1, ...metrics.customerByCategory.map((c) => c.count));
  const maxTrend = Math.max(1, ...metrics.creationTrend.map((t) => t.count));
  const totalSupStatus = Math.max(1, metrics.supplierByStatus.reduce((acc, s) => acc + s.count, 0));

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl border border-blue-100 bg-gradient-to-r from-white via-blue-50/40 to-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-0.5 text-2xs font-bold uppercase tracking-wider text-white">
                Enterprise Master Data Governance
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-2xs font-semibold text-emerald-800">
                <Globe className="h-3 w-3" /> Sinkron 2-Arah CMS Website Aktif
              </span>
            </div>
            <h2 className="mt-2 text-xl sm:text-2xl font-bold text-slate-900">
              Master Database — Pusat Data Induk ERP Alkes
            </h2>
            <p className="mt-1 max-w-3xl text-xs sm:text-sm text-slate-600 leading-relaxed">
              Sumber kebenaran tunggal (Single Source of Truth) untuk Master Product, Principal/Supplier, Customer, Warehouse Zone, dan Master Documents sesuai standar CDAKB Permenkes RI 4/2014 &amp; ISO 13485:2016.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (
              <button
                type="button"
                onClick={onLoadSampleData}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer shadow-2xs"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Muat Sample Data Uji Coba
              </button>
            )}
            {onOpenWebsiteCms && (
              <button
                type="button"
                onClick={onOpenWebsiteCms}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Globe className="h-3.5 w-3.5 text-blue-600" />
                Katalog CMS Website
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateSubmenu('product-master')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer shadow-xs"
            >
              Kelola Master Product
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 12 KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="group flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-sm cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500">{card.label}</p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
                  {card.value.toLocaleString('id-ID')}
                </p>
                <p className="mt-1 truncate text-2xs text-slate-500">{card.sub}</p>
              </div>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${card.accent}`}>
                <Icon className="h-5 w-5" />
              </span>
            </button>
          );
        })}
      </div>

      {/* Charts Row 1: Product by Category & Customer by Category */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Product by Category</h3>
              <p className="text-2xs text-slate-500">Distribusi SKU induk berdasarkan grup kategori katalog &amp; alkes</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSubmenu('product-category')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
            >
              Master Kategori →
            </button>
          </div>
          <div className="space-y-3">
            {metrics.productByCategory.slice(0, 6).map((item) => {
              const widthPct = Math.max(6, Math.round((item.count / maxProdCat) * 100));
              const totalPct = metrics.totalProducts > 0 ? Math.round((item.count / metrics.totalProducts) * 100) : 0;
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">{item.label}</span>
                    <span className="font-mono text-slate-600">
                      {item.count} SKU ({totalPct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {metrics.productByCategory.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-400">Belum ada data kategori produk.</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Customer by Category</h3>
              <p className="text-2xs text-slate-500">Komposisi pelanggan fasyankes &amp; institusi distribusi alkes</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSubmenu('customer-master')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
            >
              Master Customer →
            </button>
          </div>
          <div className="space-y-3">
            {metrics.customerByCategory.slice(0, 6).map((item) => {
              const widthPct = Math.max(6, Math.round((item.count / maxCustCat) * 100));
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">{item.label}</span>
                    <span className="font-mono text-slate-600">{item.count} Pelanggan</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {metrics.customerByCategory.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                <p className="text-xs text-slate-500">
                  Belum ada data pelanggan di Customer Master. Tambahkan pelanggan baru atau klik <strong>Muat Sample Data Uji Coba</strong>.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Charts Row 2: Supplier by Status, Creation Trend, & Data Completeness Overview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Supplier by Status */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Supplier by Status</h3>
              <p className="text-2xs text-slate-500">Status kualifikasi mutu vendor</p>
            </div>
            <ClipboardCheck className="h-4 w-4 text-blue-600" />
          </div>
          <div className="my-3 flex h-4 w-full overflow-hidden rounded-full bg-slate-100">
            {metrics.supplierByStatus.map((s) => {
              const pct = Math.round((s.count / totalSupStatus) * 100);
              if (s.count <= 0) return null;
              const bg =
                s.tone === 'emerald'
                  ? 'bg-emerald-500'
                  : s.tone === 'amber'
                    ? 'bg-amber-500'
                    : 'bg-slate-400';
              return <div key={s.label} className={`${bg} h-full`} style={{ width: `${Math.max(pct, 6)}%` }} title={`${s.label}: ${s.count}`} />;
            })}
          </div>
          <div className="mt-4 space-y-2.5">
            {metrics.supplierByStatus.map((s) => {
              const dot =
                s.tone === 'emerald'
                  ? 'bg-emerald-500'
                  : s.tone === 'amber'
                    ? 'bg-amber-500'
                    : 'bg-slate-400';
              return (
                <div key={s.label} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span className="flex items-center gap-2 font-medium text-slate-700">
                    <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
                    {s.label}
                  </span>
                  <span className="font-bold text-slate-900">{s.count}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Master Data Creation Trend */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900">Master Data Creation Trend</h3>
            <p className="text-2xs text-slate-500">Pertumbuhan registrasi data induk 6 bulan terakhir</p>
          </div>
          <div className="mt-4 flex h-40 items-end justify-between gap-2 pt-4">
            {metrics.creationTrend.map((point) => {
              const heightPct = point.count > 0 ? Math.max(14, Math.round((point.count / maxTrend) * 100)) : 6;
              return (
                <div key={point.month} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-2xs font-bold text-blue-700">{point.count}</span>
                  <div className="w-full max-w-9 rounded-t-lg bg-blue-100 flex items-end overflow-hidden" style={{ height: '75%' }}>
                    <div
                      className="w-full rounded-t-lg bg-blue-600 transition-all"
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-2xs font-medium text-slate-500">{point.month}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Data Completeness Overview */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900">Data Completeness Overview</h3>
            <p className="text-2xs text-slate-500">Indeks kelengkapan atribut regulasi &amp; komersial</p>
          </div>
          <div className="space-y-3">
            {metrics.completenessOverview.map((item) => {
              const barColor =
                item.completePct >= 85
                  ? 'bg-emerald-500'
                  : item.completePct >= 50
                    ? 'bg-blue-600'
                    : 'bg-amber-500';
              return (
                <div key={item.domain} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{item.domain}</span>
                    <span className="font-bold text-slate-900">{item.completePct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${item.completePct}%` }} />
                  </div>
                  <p className="text-2xs text-slate-500">{item.detail}</p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Recent Master Data Changes */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-blue-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Recent Master Data Changes (Audit Trail)</h3>
              <p className="text-2xs text-slate-500">Log perubahan atribut, otorisasi Maker-Checker, dan sinkronisasi CMS Website</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSubmenu('code-governance')}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
          >
            Lihat Seluruh Audit Trail →
          </button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3.5 py-2.5 font-semibold">Waktu</th>
                <th className="px-3.5 py-2.5 font-semibold">Submenu Master</th>
                <th className="px-3.5 py-2.5 font-semibold">Kode &amp; Nama</th>
                <th className="px-3.5 py-2.5 font-semibold">Aksi</th>
                <th className="px-3.5 py-2.5 font-semibold">Pelaku &amp; Peran</th>
                <th className="px-3.5 py-2.5 font-semibold">Rincian Perubahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentLogs.slice(0, 8).map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80">
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-2xs text-slate-500">
                    {log.timestamp.slice(0, 16).replace('T', ' ')}
                  </td>
                  <td className="px-3.5 py-2.5 font-medium text-slate-700">{log.submenuLabel}</td>
                  <td className="px-3.5 py-2.5">
                    <span className="font-mono text-2xs font-bold text-blue-700">{log.recordCode}</span>
                    <span className="ml-1.5 text-slate-800">{log.recordName}</span>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-2xs font-bold text-blue-700">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-600">
                    <span className="font-medium text-slate-800">{log.actorName}</span>
                    <span className="block text-2xs text-slate-400">{log.actorRole}</span>
                  </td>
                  <td className="px-3.5 py-2.5 text-2xs text-slate-600">
                    {log.changes.length > 0
                      ? log.changes
                          .slice(0, 2)
                          .map((c) => `${c.label}: ${c.oldValue} → ${c.newValue}`)
                          .join(' · ')
                      : 'Tercatat'}
                  </td>
                </tr>
              ))}
              {recentLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-400">
                    Belum ada perubahan baru pada sesi ini. Setiap penambahan, penyuntingan, impor, dan persetujuan tercatat otomatis di sini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
