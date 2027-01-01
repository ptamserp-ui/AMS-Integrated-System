import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Users,
  Gavel,
  MapPinned,
  ShoppingCart,
  Megaphone,
  ChartColumn,
  Mail,
  BookOpen,
  Store,
  Database,
  Gift
} from 'lucide-react';
import { PelangganB2B, UserRole } from '../../../types';
import { punyaIzin, type SesiLogin } from '../../../utils/autentikasi';
import ErrorBoundary from '../../common/ErrorBoundary';

const CrmProspekModule = lazy(() => import('./sales/CrmProspekModule'));
const TenderKontrakModule = lazy(() => import('./sales/TenderKontrakModule'));
const SalesForceModule = lazy(() => import('./sales/SalesForceModule'));
const SalesOrderModule = lazy(() => import('./sales/SalesOrderModule'));
const KampanyeMarketingModule = lazy(() => import('./sales/KampanyeMarketingModule'));
const AnalitikSalesModule = lazy(() => import('./sales/AnalitikSalesModule'));
const ListmonkModule = lazy(() => import('./sales/ListmonkModule'));
const InternalCatalogModule = lazy(() => import('./sales/InternalCatalogModule'));
const PortalCustomerModule = lazy(() => import('./sales/PortalCustomerModule'));
const PromosiFocModule = lazy(() => import('./sales/PromosiFocModule'));

export type SalesTab = 'crm' | 'customer-database' | 'tender' | 'sfa' | 'order' | 'portal-customer' | 'kampanye' | 'promosi-foc' | 'listmonk' | 'analitik' | 'katalog-internal';

const TABS: { id: Exclude<SalesTab, 'customer-database'>; label: string; ikon: typeof Users }[] = [
  { id: 'analitik', label: 'Analitik & Dashboard (BI)', ikon: ChartColumn },
  { id: 'crm', label: 'CRM & Management Prospek', ikon: Users },
  { id: 'tender', label: 'Manajemen Tender & Kontrak (e-Katalog & LPSE)', ikon: Gavel },
  { id: 'sfa', label: 'Otomasi Sales Force (SFA)', ikon: MapPinned },
  { id: 'order', label: 'Manajemen Order & Penjualan', ikon: ShoppingCart },
  { id: 'portal-customer', label: 'Portal Customer', ikon: Store },
  { id: 'katalog-internal', label: 'e-Brochure (PDF)', ikon: BookOpen },
  { id: 'kampanye', label: 'Marketing, Promo & Campaign Management', ikon: Megaphone },
  { id: 'promosi-foc', label: 'Promosi FOC & Sales Kit', ikon: Gift },
  { id: 'listmonk', label: 'Newsletter & Mailing List (listmonk)', ikon: Mail }
];

export default function SalesModule({
  currentRole,
  sesi,
  initialTab = 'order',
  onTabChange,
  onBuatQuotationUntukPelanggan,
  onBukaMasterCustomer
}: {
  currentRole: UserRole;
  sesi: SesiLogin;
  initialTab?: SalesTab;
  onTabChange?: (tab: SalesTab) => void;
  onBuatQuotationUntukPelanggan?: (pelanggan: PelangganB2B) => void;
  onBukaMasterCustomer?: () => void;
}) {
  const [activeTab, setActiveTab] = useState<SalesTab>(
    initialTab === 'customer-database' ? 'crm' : initialTab
  );

  useEffect(() => {
    setActiveTab(initialTab === 'customer-database' ? 'crm' : initialTab);
  }, [initialTab]);

  const pilihTab = (tab: SalesTab) => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs no-print">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-emerald-100 text-emerald-800">
                Komersialisasi &amp; e-Katalog
              </span>
              <span className="text-xs text-slate-500">Etika Promosi Alkes Permenkes RI &amp; LKPP</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">
              Sales &amp; Marketing
            </h2>
          </div>
          {onBukaMasterCustomer && (
            <button
              type="button"
              onClick={onBukaMasterCustomer}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              Buka Master Customer (Master Database)
            </button>
          )}
        </div>
        <p className="text-xs text-slate-600 mt-1 max-w-3xl leading-relaxed">
          Distribusi alkes ke Rumah Sakit Pemerintah (LKPP), RS Swasta, dan Klinik dengan verifikasi etika promosi alkes oleh PJT (bebas dari klaim medis palsu) dan alokasi stok sistem FEFO sadar-kunci.
        </p>
        <p className="text-xs text-slate-500 mt-2 max-w-3xl leading-relaxed">
          Cetak biru divisi komersial: 10 kelompok kerja — Analitik BI, CRM &amp; Prospek, Tender &amp; Kontrak, Otomasi Sales Force,
          Manajemen Order, Portal Customer, Penyusun e-Brochure PDF, Kampanye &amp; Rebate, Promosi FOC &amp; Sales Kit, dan Newsletter &amp; Mailing List. Pengelolaan data induk pelanggan kini dipusatkan pada menu utama{' '}
          <strong className="text-slate-700">Master Database → Master Customer</strong>, dan penerbitan Quotation resmi terintegrasi pada{' '}
          <strong className="text-slate-700">Master Database → Master Documents</strong>.
        </p>
        <p className="text-xs text-amber-800 mt-2 max-w-3xl leading-relaxed">
          RA/PJT, QA dan PMS diarsipkan. Product Catalog dan Purchasing tersedia di menu Operations.
        </p>
      </div>

      <div className="flex items-center gap-1.5 border-b border-slate-200 text-xs overflow-x-auto no-print">
        {TABS.map((tab) => {
          const Ikon = tab.ikon;
          const aktif = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => pilihTab(tab.id)}
              className={`pb-3 px-3 font-semibold transition-colors border-b-2 flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                aktif ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Ikon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <ErrorBoundary resetKey={activeTab} label="sub-modul Sales">
        <Suspense
          fallback={
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-xs text-slate-500">
              Memuat sub-modul Sales…
            </div>
          }
        >
          {activeTab === 'crm' && (
            <CrmProspekModule onBuatQuotation={onBuatQuotationUntukPelanggan} />
          )}
          {activeTab === 'tender' && <TenderKontrakModule />}
          {activeTab === 'sfa' && <SalesForceModule />}
          {activeTab === 'order' && <SalesOrderModule />}
          {activeTab === 'portal-customer' && <PortalCustomerModule />}
          {activeTab === 'katalog-internal' && <InternalCatalogModule />}
          {activeTab === 'kampanye' && <KampanyeMarketingModule />}
          {activeTab === 'promosi-foc' && <PromosiFocModule bolehUbah={punyaIzin(sesi, 'sales-marketing', 'update')} />}
          {activeTab === 'listmonk' && <ListmonkModule currentRole={currentRole} />}
          {activeTab === 'analitik' && <AnalitikSalesModule bolehAjukanPO={punyaIzin(sesi, 'sales-marketing', 'create')} />}
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
