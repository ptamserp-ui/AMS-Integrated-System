import { useEffect, useMemo, useState } from 'react';
import { db } from '../../../services/pocketbase';
import { useDbTick } from '../../../hooks/useDbSync';
import { PemasokAlkes, PurchaseOrderAlkes } from '../../../types';
import { punyaIzin, type SesiLogin } from '../../../utils/autentikasi';
import PengajuanPOModal from './PengajuanPOModal';
import { 
  ShoppingCart, 
  Plus, 
  Search, 
  CheckCircle2, 
  Building2, 
  Globe, 
  FileCheck, 
  Clock,
  DollarSign
} from 'lucide-react';

export default function ProcurementModule({ sesi, initialTab = 'pemasok', onTabChange }: {
  sesi: SesiLogin;
  initialTab?: 'pemasok' | 'po';
  onTabChange?: (tab: 'pemasok' | 'po') => void;
}) {
  const dbTick = useDbTick(['pemasok', 'purchase_order']);
  const [activeTab, setActiveTab] = useState<'pemasok' | 'po'>(initialTab);
  useEffect(() => setActiveTab(initialTab), [initialTab]);
  const pilihTab = (tab: 'pemasok' | 'po') => { setActiveTab(tab); onTabChange?.(tab); };
  const pemasokList = useMemo<PemasokAlkes[]>(() => {
    void dbTick;
    return db.getPemasok();
  }, [dbTick]);
  const poList = useMemo<PurchaseOrderAlkes[]>(() => {
    void dbTick;
    return db.getPurchaseOrder();
  }, [dbTick]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editSupplierId, setEditSupplierId] = useState<string | null>(null);
  const [isPoModalOpen, setIsPoModalOpen] = useState(false);
  const [poNotice, setPoNotice] = useState<string | null>(null);
  const [statusSending, setStatusSending] = useState(false);
  const bolehBuat = punyaIzin(sesi, 'purchasing-procurement', 'create');
  const bolehKelolaPemasok = bolehBuat && punyaIzin(sesi, 'purchasing-procurement', 'update');
  const bolehApprove = punyaIzin(sesi, 'purchasing-procurement', 'approve');

  // New Supplier Form
  const [supplierForm, setSupplierForm] = useState<Partial<PemasokAlkes>>({
    namaPemasok: '',
    kategori: 'Pabrikan Dalam Negeri',
    nomorIzinPenyalur: 'SDAK-',
    negara: 'Indonesia',
    statusAuditMutu: 'Perlu Re-evaluasi',
    skorEvaluasi: 0,
    tanggalEvaluasiTerakhir: new Date().toISOString().split('T')[0],
    kontak: ''
  });

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierForm.namaPemasok) return;
    if (!db.identitasSyncSiap()) {
      setPoNotice('Sinkronisasi sesi belum siap. Periksa koneksi sebelum mengelola pemasok.');
      return;
    }

    const newItem: PemasokAlkes = {
      id: editSupplierId ?? `SPL-${crypto.randomUUID()}`,
      namaPemasok: supplierForm.namaPemasok || '',
      kategori: supplierForm.kategori as PemasokAlkes['kategori'],
      nomorIzinPenyalur: supplierForm.nomorIzinPenyalur || '-',
      negara: supplierForm.negara || 'Indonesia',
      statusAuditMutu: supplierForm.statusAuditMutu as PemasokAlkes['statusAuditMutu'],
      skorEvaluasi: Number(supplierForm.skorEvaluasi ?? 0),
      tanggalEvaluasiTerakhir: supplierForm.tanggalEvaluasiTerakhir || new Date().toISOString().split('T')[0],
      kontak: supplierForm.kontak || '-'
    };

    try {
      if (editSupplierId) db.savePemasok(pemasokList.map((item) => item.id === editSupplierId ? { ...item, ...newItem } : item));
      else db.addPemasok(newItem);
      setPoNotice('Pemasok disimpan di perangkat dan menunggu sinkronisasi; pastikan tersimpan di server sebelum mengajukan PO.');
      setIsModalOpen(false);
    } catch (error) {
      setPoNotice(error instanceof Error ? error.message : 'Pemasok tidak dapat disimpan di perangkat.');
    }
  };

  const ubahStatus = async (po: PurchaseOrderAlkes, status: PurchaseOrderAlkes['status']) => {
    setStatusSending(true);
    setPoNotice(null);
    try {
      const saved = await db.ubahStatusPurchaseOrder(po, status);
      setPoNotice(`${saved.nomorPO}: status ${saved.status} tersimpan di server.`);
    } catch (error) {
      setPoNotice(error instanceof Error ? error.message : 'Status PO gagal diperbarui.');
    } finally {
      setStatusSending(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Title */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
              Rantai Pasok Legal
            </span>
            <span className="text-xs text-slate-500">Klausul 7.4 ISO 13485:2016 (Pengendalian Pemasok)</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-1">
            Purchasing & Procurement Alkes
          </h2>
          <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
            Menjamin seluruh bahan baku dan alkes impor berasal dari produsen legal dengan sertifikasi ISO 13485 / CPAKB serta evaluasi mutu pemasok yang ketat sesuai regulasi Kemenkes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'pemasok' && bolehKelolaPemasok && (
            <button
              type="button"
              onClick={() => {
                setEditSupplierId(null);
                setSupplierForm({
                  namaPemasok: '', kategori: 'Pabrikan Dalam Negeri', nomorIzinPenyalur: 'SDAK-',
                  negara: 'Indonesia', statusAuditMutu: 'Perlu Re-evaluasi', skorEvaluasi: 0,
                  tanggalEvaluasiTerakhir: new Date().toISOString().split('T')[0], kontak: ''
                });
                setPoNotice(null);
                setIsModalOpen(true);
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Kualifikasi Pemasok Baru
            </button>
          )}
          {activeTab === 'po' && bolehBuat && (
            <button
              type="button"
              onClick={() => setIsPoModalOpen(true)}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Buat Purchase Order Resmi
            </button>
          )}
        </div>
      </div>

      {poNotice && <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">{poNotice}</div>}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 text-xs">
        <button
          type="button"
          onClick={() => pilihTab('pemasok')}
          className={`pb-3 px-3 font-semibold transition-colors border-b-2 flex items-center gap-2 cursor-pointer ${
            activeTab === 'pemasok'
              ? 'border-blue-600 text-blue-700 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Daftar Pemasok Terkualifikasi ({pemasokList.length})
        </button>

        <button
          type="button"
          onClick={() => pilihTab('po')}
          className={`pb-3 px-3 font-semibold transition-colors border-b-2 flex items-center gap-2 cursor-pointer ${
            activeTab === 'po'
              ? 'border-blue-600 text-blue-700 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShoppingCart className="w-4 h-4" />
          Purchase Order Resmi ({poList.length})
        </button>
      </div>

      {/* Content 1: Pemasok List */}
      {activeTab === 'pemasok' && (
        pemasokList.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
            Belum ada pemasok terkualifikasi. Klik <strong>Kualifikasi Pemasok Baru</strong> untuk menambahkan data.
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {pemasokList.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-2xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {p.kategori}
                  </span>
                  <span className="text-2xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                    {p.statusAuditMutu}
                  </span>
                </div>

                <h4 className="font-bold text-slate-900 text-sm mb-1">{p.namaPemasok}</h4>
                <div className="text-xs text-slate-500 flex items-center gap-1 mb-3">
                  <Globe className="w-3.5 h-3.5" />
                  <span>Negara: {p.negara}</span>
                </div>

                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 space-y-1.5 text-xs text-slate-700">
                  <div>
                    <span className="text-2xs text-slate-500 block">Izin Penyalur / SDAK / LOA:</span>
                    <span className="font-mono font-medium text-xs text-blue-800">{p.nomorIzinPenyalur}</span>
                  </div>
                  <div>
                    <span className="text-2xs text-slate-500 block">Kontak Resmi:</span>
                    <span className="text-xs font-mono text-slate-600">{p.kontak}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <div>
                  <span className="text-2xs text-slate-500 block">Skor Evaluasi:</span>
                  <span className="font-extrabold text-blue-700 text-sm">{p.skorEvaluasi}/100</span>
                </div>
                {bolehKelolaPemasok && <button type="button" className="mt-3 text-xs text-blue-700 underline"
                  onClick={() => { setEditSupplierId(p.id); setSupplierForm(p); setPoNotice(null); setIsModalOpen(true); }}>Ubah pemasok</button>}
                <div className="text-right text-2xs text-slate-500">
                  Audit: {p.tanggalEvaluasiTerakhir}
                </div>
              </div>
            </div>
          ))}
        </div>
        )
      )}

      {/* Content 2: Purchase Order Table */}
      {activeTab === 'po' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <th className="py-3 px-4">Nomor PO</th>
                <th className="py-3 px-4">Pemasok Resmi</th>
                <th className="py-3 px-4">Tanggal PO</th>
                <th className="py-3 px-4">Estimasi Tiba</th>
                <th className="py-3 px-4">Total Nilai Transaksi</th>
                <th className="py-3 px-4">Status & Persetujuan Purchasing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {poList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                    Belum ada Purchase Order terdaftar.
                  </td>
                </tr>
              ) : poList.map((po) => (
                <tr key={po.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono font-bold text-blue-800">{po.nomorPO}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{po.namaPemasok}</td>
                  <td className="py-3 px-4 font-mono text-slate-700">{po.tanggalPO}</td>
                  <td className="py-3 px-4 font-mono text-slate-700">{po.estimasiTiba}</td>
                  <td className="py-3 px-4 font-bold text-slate-900">
                    Rp {po.totalNilai.toLocaleString('id-ID')}
                  </td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded text-2xs font-bold ${
                      po.status === 'Tiba di Gudang'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-blue-100 text-blue-800 border border-blue-300'
                    }`}>
                      {po.status}
                    </span>
                    <div className="text-2xs text-slate-500 mt-1">{po.catatanPJT}</div>
                    {bolehApprove && po.status !== 'Tiba di Gudang' && (
                      <button type="button" disabled={statusSending} className="mt-2 text-blue-700 underline disabled:opacity-50"
                        onClick={() => void ubahStatus(po, po.status === 'Diajukan' ? 'Disetujui Purchasing' : po.status === 'Disetujui PJT' || po.status === 'Disetujui Purchasing' ? 'Dalam Pengiriman' : 'Tiba di Gudang')}>
                        {po.status === 'Diajukan' ? 'Setujui PO' : po.status === 'Disetujui PJT' || po.status === 'Disetujui Purchasing' ? 'Tandai dalam pengiriman' : 'Tandai tiba di gudang'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Add Supplier */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg p-6 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="font-bold text-base text-slate-900 mb-1">
              Kualifikasi Pemasok Alkes (ISO 13485)
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Pemasok alkes wajib memiliki legalitas izin edar atau sertifikasi manufaktur resmi.
            </p>

            <form onSubmit={handleSaveSupplier} className="space-y-3 text-xs">
              {poNotice && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800">{poNotice}</div>}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Perusahaan Pemasok / Prinsipal</label>
                <input
                  type="text"
                  required
                  value={supplierForm.namaPemasok}
                  onChange={(e) => setSupplierForm({ ...supplierForm, namaPemasok: e.target.value })}
                  placeholder="Contoh: Shenzhen Mindray Bio-Medical Co., Ltd."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kategori Pemasok</label>
                  <select
                    value={supplierForm.kategori}
                    onChange={(e) => setSupplierForm({ ...supplierForm, kategori: e.target.value as PemasokAlkes['kategori'] })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Prinsipal Luar Negeri">Prinsipal Luar Negeri</option>
                    <option value="Pabrikan Dalam Negeri">Pabrikan Dalam Negeri</option>
                    <option value="Distributor Tunggal">Distributor Tunggal</option>
                    <option value="Bahan Baku Steril">Bahan Baku Steril</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Negara Asal</label>
                  <input
                    type="text"
                    value={supplierForm.negara}
                    onChange={(e) => setSupplierForm({ ...supplierForm, negara: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nomor Izin Penyalur / SDAK / LOA</label>
                <input
                  type="text"
                  required
                  value={supplierForm.nomorIzinPenyalur}
                  onChange={(e) => setSupplierForm({ ...supplierForm, nomorIzinPenyalur: e.target.value })}
                  placeholder="Nomor izin resmi..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status evaluasi pemasok</label>
                <select value={supplierForm.statusAuditMutu} onChange={(e) => setSupplierForm({ ...supplierForm, statusAuditMutu: e.target.value as PemasokAlkes['statusAuditMutu'] })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="Perlu Re-evaluasi">Perlu Re-evaluasi</option>
                  <option value="Terkualifikasi">Terkualifikasi</option>
                  <option value="Ditangguhkan">Ditangguhkan</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Skor Evaluasi (0 - 100)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={supplierForm.skorEvaluasi}
                    onChange={(e) => setSupplierForm({ ...supplierForm, skorEvaluasi: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email / Kontak</label>
                  <input
                    type="text"
                    value={supplierForm.kontak}
                    onChange={(e) => setSupplierForm({ ...supplierForm, kontak: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold cursor-pointer shadow-xs transition-colors"
                >
                  Simpan Pemasok
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isPoModalOpen && (
        <PengajuanPOModal sumber="purchasing" onClose={() => setIsPoModalOpen(false)} onSaved={(po) => {
          setIsPoModalOpen(false);
          setPoNotice(`Pengajuan ${po.nomorPO} tersimpan di server dengan status ${po.status}.`);
        }} />
      )}

    </div>
  );
}
