import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Package,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Truck,
  User
} from 'lucide-react';
import type { PesananEcommerceWebsite } from '../../../types';
import type { CustomerReview } from '../../../types/customerPortal';
import { authFetch } from '../../../utils/autentikasi';
import { formatRupiah } from '../../../utils/payroll';
import { cetakInvoicePesanan } from '../../../utils/commerceInvoice';
import { Badge, Modal, Stat, inputClass, labelClass, tombolPrimer, tombolSekunder, type Tone } from '../../ui';

type TabStatus = 'semua' | PesananEcommerceWebsite['status'];

const TAB_SHOPEE: Array<{ id: TabStatus; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'Menunggu Pembayaran', label: 'Belum Bayar' },
  { id: 'Menunggu Verifikasi Pembayaran', label: 'Perlu Verifikasi' },
  { id: 'Diproses', label: 'Perlu Dikirim' },
  { id: 'Dikirim', label: 'Dikirim' },
  { id: 'Selesai', label: 'Selesai' },
  { id: 'Dibatalkan', label: 'Dibatalkan' }
];

function toneStatusOrder(status: PesananEcommerceWebsite['status']): Tone {
  switch (status) {
    case 'Menunggu Pembayaran':
      return 'amber';
    case 'Menunggu Verifikasi Pembayaran':
      return 'blue';
    case 'Diproses':
      return 'blue';
    case 'Dikirim':
      return 'emerald';
    case 'Selesai':
      return 'emerald';
    case 'Dibatalkan':
      return 'rose';
  }
}

function toneStatusBayar(status?: PesananEcommerceWebsite['statusPembayaran']): Tone {
  switch (status) {
    case 'Terverifikasi':
      return 'emerald';
    case 'Menunggu Verifikasi':
      return 'blue';
    case 'Ditolak':
      return 'rose';
    default:
      return 'amber';
  }
}

export default function EcommerceDashboard({
  bolehUbah,
  onBukaPengaturan
}: {
  bolehUbah: boolean;
  onBukaPengaturan?: () => void;
}) {
  const [orders, setOrders] = useState<PesananEcommerceWebsite[]>([]);
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [subModul, setSubModul] = useState<'transaksi' | 'ulasan'>('transaksi');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sukses, setSukses] = useState('');

  const [tabAktif, setTabAktif] = useState<TabStatus>('semua');
  const [cari, setCari] = useState('');
  const [filterMetode, setFilterMetode] = useState<'semua' | 'transfer_bank' | 'qris'>('semua');
  const [filterPengiriman, setFilterPengiriman] = useState<'semua' | 'preset' | 'manual'>('semua');

  const [detailOrder, setDetailOrder] = useState<PesananEcommerceWebsite | null>(null);
  const [editStatus, setEditStatus] = useState<PesananEcommerceWebsite['status']>('Menunggu Pembayaran');
  const [editStatusBayar, setEditStatusBayar] = useState<NonNullable<PesananEcommerceWebsite['statusPembayaran']>>('Belum Dibayar');
  const [editReferensi, setEditReferensi] = useState('');
  const [editNamaKurir, setEditNamaKurir] = useState('');
  const [editEstimasi, setEditEstimasi] = useState('');
  const [editResi, setEditResi] = useState('');
  const [editOngkir, setEditOngkir] = useState(0);
  const [editCatatanKirim, setEditCatatanKirim] = useState('');
  const [editCatatanAdmin, setEditCatatanAdmin] = useState('');
  const [saving, setSaving] = useState(false);

  const muatPesanan = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [resOrders, resReviews] = await Promise.all([
        authFetch('/api/store/orders', { cache: 'no-store' }),
        authFetch('/api/store/reviews', { cache: 'no-store' })
      ]);
      const body = (await resOrders.json().catch(() => null)) as { orders?: PesananEcommerceWebsite[]; pesan?: string } | null;
      if (!resOrders.ok) throw new Error(body?.pesan || 'Gagal memuat transaksi e-commerce.');
      setOrders(Array.isArray(body?.orders) ? body.orders : []);
      if (resReviews.ok) {
        const revBody = (await resReviews.json().catch(() => null)) as { reviews?: CustomerReview[] } | null;
        setReviews(Array.isArray(revBody?.reviews) ? revBody.reviews : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data e-commerce.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void muatPesanan();
  }, [muatPesanan]);

  const bukaDetail = (ord: PesananEcommerceWebsite) => {
    setDetailOrder(ord);
    setEditStatus(ord.status);
    setEditStatusBayar(ord.statusPembayaran ?? 'Belum Dibayar');
    setEditReferensi(ord.referensiPembayaran ?? '');
    setEditNamaKurir(ord.pengiriman.namaOpsi);
    setEditEstimasi(ord.pengiriman.estimasi ?? '');
    setEditResi(ord.pengiriman.nomorResi ?? '');
    setEditOngkir(ord.biayaPengirimanIdr);
    setEditCatatanKirim(ord.pengiriman.catatan ?? '');
    setEditCatatanAdmin(ord.catatanAdmin ?? '');
    setError('');
  };

  const simpanPerubahan = async (
    orderId: string,
    payload: Record<string, unknown>,
    pesanSukses: string
  ) => {
    setSaving(true);
    setError('');
    setSukses('');
    try {
      const res = await authFetch(`/api/store/orders/${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; order?: PesananEcommerceWebsite; pesan?: string } | null;
      if (!res.ok || !body?.ok || !body.order) {
        throw new Error(body?.pesan || 'Gagal menyimpan pembaruan transaksi.');
      }
      setOrders((prev) => prev.map((o) => (o.id === orderId ? body.order! : o)));
      if (detailOrder?.id === orderId) {
        setDetailOrder(body.order);
      }
      setSukses(pesanSukses);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pembaruan.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const simpanDetailModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailOrder || !bolehUbah || saving) return;
    const ok = await simpanPerubahan(
      detailOrder.id,
      {
        status: editStatus,
        statusPembayaran: editStatusBayar,
        referensiPembayaran: editReferensi.trim(),
        catatanAdmin: editCatatanAdmin.trim(),
        pengiriman: {
          namaOpsi: editNamaKurir.trim() || detailOrder.pengiriman.namaOpsi,
          estimasi: editEstimasi.trim(),
          nomorResi: editResi.trim(),
          biayaIdr: Math.max(0, Math.floor(Number(editOngkir) || 0)),
          catatan: editCatatanKirim.trim()
        }
      },
      `Transaksi ${detailOrder.nomorPesanan} berhasil diperbarui.`
    );
    if (ok) setDetailOrder(null);
  };

  const statistik = useMemo(() => {
    const aktif = orders.filter((o) => o.status !== 'Dibatalkan');
    const omzet = aktif.reduce((sum, o) => sum + o.totalIdr, 0);
    const perluVerifikasi = orders.filter((o) => o.status === 'Menunggu Verifikasi Pembayaran').length;
    const perluDikirim = orders.filter((o) => o.status === 'Diproses').length;
    const dikirim = orders.filter((o) => o.status === 'Dikirim').length;
    const selesai = orders.filter((o) => o.status === 'Selesai').length;
    return { total: orders.length, omzet, perluVerifikasi, perluDikirim, dikirim, selesai };
  }, [orders]);

  const jumlahPerTab = useMemo(() => {
    const counts: Record<TabStatus, number> = {
      semua: orders.length,
      'Menunggu Pembayaran': 0,
      'Menunggu Verifikasi Pembayaran': 0,
      Diproses: 0,
      Dikirim: 0,
      Selesai: 0,
      Dibatalkan: 0
    };
    orders.forEach((o) => {
      counts[o.status] = (counts[o.status] ?? 0) + 1;
    });
    return counts;
  }, [orders]);

  const ordersTersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return orders.filter((o) => {
      if (tabAktif !== 'semua' && o.status !== tabAktif) return false;
      if (filterMetode !== 'semua' && o.metodePembayaran !== filterMetode) return false;
      if (filterPengiriman !== 'semua' && o.pengiriman.tipe !== filterPengiriman) return false;
      if (!q) return true;
      const hay = [
        o.nomorPesanan,
        o.pembeli.nama,
        o.pembeli.instansi,
        o.pembeli.email,
        o.pembeli.telepon,
        o.pengiriman.namaOpsi,
        o.pengiriman.nomorResi,
        o.referensiPembayaran,
        ...o.items.map((i) => `${i.nama} ${i.sku}`)
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [orders, tabAktif, filterMetode, filterPengiriman, cari]);

  const eksporCsv = () => {
    const header = [
      'Nomor Pesanan', 'Tanggal', 'Status Pesanan', 'Status Pembayaran', 'Metode Bayar',
      'Referensi Bayar', 'Pembeli', 'Instansi', 'Telepon', 'Kota', 'Kurir', 'Tipe Pengiriman',
      'No Resi', 'Subtotal (IDR)', 'Ongkir (IDR)', 'Total (IDR)', 'Item Produk'
    ];
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = ordersTersaring.map((o) => [
      o.nomorPesanan,
      o.createdAt,
      o.status,
      o.statusPembayaran ?? 'Belum Dibayar',
      o.metodePembayaran === 'transfer_bank' ? 'Transfer Bank' : 'QRIS',
      o.referensiPembayaran ?? '',
      o.pembeli.nama,
      o.pembeli.instansi ?? '',
      o.pembeli.telepon,
      `${o.pembeli.kota}, ${o.pembeli.provinsi}`,
      o.pengiriman.namaOpsi,
      o.pengiriman.tipe,
      o.pengiriman.nomorResi ?? '',
      o.subtotalIdr,
      o.biayaPengirimanIdr,
      o.totalIdr,
      o.items.map((i) => `${i.nama} (${i.quantity} ${i.satuan})`).join('; ')
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(escape).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `transaksi-ecommerce-ams-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  };

  return (
    <div className="space-y-5">
      {/* Header Toko Ala Shopee Seller Center */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-2xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-slate-900">Modul E-Commerce &amp; Manajemen Transaksi</h3>
              <Badge tone="emerald">Toko Website Aktif</Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Pusat kendali penjualan langsung situs publik (/web): pantau pesanan masuk, verifikasi Transfer Bank &amp; QRIS, konfirmasi ongkos kirim manual, dan input resi pengiriman.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="/akun"
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1.5 ${tombolSekunder}`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Dashboard Pelanggan (/akun)
          </a>
          {onBukaPengaturan && (
            <button type="button" onClick={onBukaPengaturan} className={`inline-flex items-center gap-1.5 ${tombolSekunder}`}>
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Pengaturan Pembayaran &amp; Kurir
            </button>
          )}
          <button type="button" onClick={eksporCsv} disabled={ordersTersaring.length === 0} className={`inline-flex items-center gap-1.5 ${tombolSekunder} disabled:opacity-40`}>
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>
          <button type="button" onClick={() => void muatPesanan()} className={`inline-flex items-center gap-1.5 ${tombolPrimer}`}>
            <RefreshCw className="w-3.5 h-3.5" />
            Segarkan
          </button>
        </div>
      </div>

      {/* Sub-Navigasi Modul E-Commerce */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubModul('transaksi')}
          className={`rounded-xl px-4 py-2 text-xs font-bold border transition-colors cursor-pointer ${
            subModul === 'transaksi'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Transaksi &amp; Pengiriman ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setSubModul('ulasan')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold border transition-colors cursor-pointer ${
            subModul === 'ulasan'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Star className="w-3.5 h-3.5" />
          Ulasan &amp; Rating Pelanggan ({reviews.length})
        </button>
      </div>

      {/* KPI Ringkas Toko */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat
          label="Total Omzet Aktif"
          value={formatRupiah(statistik.omzet)}
          tone="emerald"
          hint={`Dari ${statistik.total} transaksi tercatat (kecuali dibatalkan)`}
        />
        <Stat
          label="Perlu Verifikasi Bayar"
          value={statistik.perluVerifikasi}
          tone={statistik.perluVerifikasi > 0 ? 'amber' : 'slate'}
          hint="Menunggu konfirmasi Transfer Bank / QRIS"
        />
        <Stat
          label="Perlu Dikirim (Diproses)"
          value={statistik.perluDikirim}
          tone={statistik.perluDikirim > 0 ? 'blue' : 'slate'}
          hint="Siap dikemas dan diinput nomor resi"
        />
        <Stat
          label="Dikirim &amp; Selesai"
          value={`${statistik.dikirim} / ${statistik.selesai}`}
          tone="emerald"
          hint="Dalam perjalanan / transaksi tuntas"
        />
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-2xs font-bold underline cursor-pointer">Tutup</button>
        </div>
      )}
      {sukses && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-center justify-between gap-2">
          <span>{sukses}</span>
          <button type="button" onClick={() => setSukses('')} className="text-2xs font-bold underline cursor-pointer">Tutup</button>
        </div>
      )}

      {/* Panel Daftar Transaksi ala Shopee Seller Center */}
      {subModul === 'ulasan' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h4 className="text-sm font-bold text-slate-900">Ulasan &amp; Rating Produk dari Pelanggan</h4>
          {reviews.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Belum ada ulasan produk dari pelanggan.</p>
          ) : (
            <div className="space-y-2.5">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{rev.produkNama}</span>
                    <span className="text-amber-500 font-bold">{'★'.repeat(rev.rating)}{'☆'.repeat(5 - rev.rating)}</span>
                  </div>
                  <p className="text-slate-700">{rev.komentar}</p>
                  <p className="text-2xs text-slate-400">
                    {rev.customerNama} · {new Date(rev.updatedAt).toLocaleString('id-ID')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {/* Strip Tab Status */}
        <div className="flex items-center gap-1 border-b border-slate-200 px-4 pt-2 overflow-x-auto bg-slate-50/60">
          {TAB_SHOPEE.map((tab) => {
            const aktif = tabAktif === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTabAktif(tab.id)}
                className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                  aktif
                    ? 'border-orange-500 text-orange-600 font-bold bg-white rounded-t-lg'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-3xs font-mono tabular-nums ${
                  aktif ? 'bg-orange-100 text-orange-700' : 'bg-slate-200/80 text-slate-600'
                }`}>
                  {jumlahPerTab[tab.id] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Bar Pencarian & Filter */}
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari nomor pesanan, nama pembeli, instansi, produk, SKU, atau nomor resi…"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-slate-500 outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={filterMetode}
              onChange={(e) => setFilterMetode(e.target.value as typeof filterMetode)}
              aria-label="Filter metode pembayaran"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <option value="semua">Semua Pembayaran</option>
              <option value="transfer_bank">Transfer Bank</option>
              <option value="qris">QRIS</option>
            </select>
            <select
              value={filterPengiriman}
              onChange={(e) => setFilterPengiriman(e.target.value as typeof filterPengiriman)}
              aria-label="Filter tipe pengiriman"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <option value="semua">Semua Pengiriman</option>
              <option value="preset">Kurir Preset</option>
              <option value="manual">Pengiriman Manual</option>
            </select>
          </div>
        </div>

        {/* Daftar Kartu Transaksi */}
        <div className="p-4 space-y-3 bg-slate-50/40">
          {loading ? (
            <p className="py-10 text-center text-xs text-slate-500">Memuat seluruh transaksi e-commerce…</p>
          ) : ordersTersaring.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center">
              <Package className="w-9 h-9 text-slate-300 mx-auto" />
              <p className="mt-2 text-sm font-bold text-slate-800">Tidak ada transaksi ditemukan</p>
              <p className="mt-1 text-xs text-slate-500">
                {orders.length === 0
                  ? 'Pesanan yang dibuat pembeli melalui keranjang & checkout situs publik akan tersimpan di sini.'
                  : 'Ubah kata kunci pencarian atau pilih tab status lain.'}
              </p>
            </div>
          ) : (
            ordersTersaring.map((ord) => (
              <div key={ord.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs hover:border-slate-300 transition-colors">
                {/* Bar Atas Kartu Pesanan (Ala Shopee) */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                      <User className="w-3.5 h-3.5 text-slate-500" />
                      {ord.pembeli.nama}
                      {ord.pembeli.instansi ? <span className="text-slate-500 font-medium">({ord.pembeli.instansi})</span> : null}
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="font-mono font-bold text-slate-800">{ord.nomorPesanan}</span>
                    <span className="text-2xs text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(ord.createdAt).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={ord.metodePembayaran === 'qris' ? 'blue' : 'slate'}>
                      {ord.metodePembayaran === 'transfer_bank' ? 'Transfer Bank' : 'QRIS'}
                    </Badge>
                    <Badge tone={toneStatusBayar(ord.statusPembayaran)}>
                      Bayar: {ord.statusPembayaran ?? 'Belum Dibayar'}
                    </Badge>
                    <Badge tone={toneStatusOrder(ord.status)}>{ord.status}</Badge>
                  </div>
                </div>

                {/* Isi Produk + Info Pengiriman + Total */}
                <div className="p-4 grid lg:grid-cols-[1.4fr_1fr_auto] gap-4 items-start text-xs">
                  <div className="space-y-2">
                    {ord.items.map((it) => (
                      <div key={`${ord.id}-${it.productId}-${it.variantId}`} className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{it.nama}</p>
                          <p className="text-2xs text-slate-500 font-mono">
                            SKU: {it.sku} · {it.quantity} {it.satuan} × {formatRupiah(it.hargaIdr)}
                          </p>
                        </div>
                        <span className="font-semibold text-slate-800 tabular-nums shrink-0">
                          {formatRupiah(it.lineTotalIdr)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 space-y-1 text-2xs text-slate-600">
                    <p className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-slate-500" />
                      {ord.pengiriman.namaOpsi}
                      {ord.pengiriman.tipe === 'manual' && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-3xs font-bold text-amber-800">Manual</span>
                      )}
                    </p>
                    <p>{ord.pembeli.kota}, {ord.pembeli.provinsi}</p>
                    {ord.pengiriman.nomorResi && (
                      <p className="font-mono text-slate-800">Resi: <strong>{ord.pengiriman.nomorResi}</strong></p>
                    )}
                    {ord.referensiPembayaran && (
                      <p className="font-mono text-slate-700">Ref Bayar: {ord.referensiPembayaran}</p>
                    )}
                  </div>

                  <div className="flex flex-col items-end justify-between gap-2 text-right">
                    <div>
                      <p className="text-2xs text-slate-500">Total Pesanan</p>
                      <p className="text-base font-bold text-orange-600 tabular-nums">{formatRupiah(ord.totalIdr)}</p>
                      <p className="text-3xs text-slate-400 tabular-nums">
                        Ongkir: {ord.biayaPengirimanIdr === 0 ? 'Rp 0' : formatRupiah(ord.biayaPengirimanIdr)}
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {bolehUbah && ord.status === 'Menunggu Verifikasi Pembayaran' && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void simpanPerubahan(
                              ord.id,
                              { status: 'Diproses', statusPembayaran: 'Terverifikasi', catatanRiwayat: 'Pembayaran diverifikasi oleh admin.' },
                              `Pembayaran ${ord.nomorPesanan} dikonfirmasi; pesanan siap dikirim.`
                            )
                          }
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-2xs font-bold text-white cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
                          Konfirmasi Bayar
                        </button>
                      )}
                      {bolehUbah && ord.status === 'Dikirim' && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void simpanPerubahan(
                              ord.id,
                              { status: 'Selesai', catatanRiwayat: 'Pesanan ditandai selesai oleh admin.' },
                              `Pesanan ${ord.nomorPesanan} ditandai selesai.`
                            )
                          }
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-2xs font-bold text-white cursor-pointer"
                        >
                          Tandai Selesai
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => cetakInvoicePesanan(ord)}
                        className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-2xs font-bold text-slate-700 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Invoice
                      </button>
                      <button
                        type="button"
                        onClick={() => bukaDetail(ord)}
                        className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-2xs font-bold text-slate-700 cursor-pointer"
                      >
                        Atur / Detail Transaksi
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      )}

      {/* Modal Detail & Pengaturan Transaksi */}
      {detailOrder && (
        <Modal
          judul={`Detail Transaksi — ${detailOrder.nomorPesanan}`}
          keterangan={`Dibuat pada ${new Date(detailOrder.createdAt).toLocaleString('id-ID')} · Metode: ${detailOrder.metodePembayaran === 'transfer_bank' ? 'Transfer Bank' : 'QRIS'}`}
          onClose={() => setDetailOrder(null)}
        >
          <form onSubmit={simpanDetailModal} className="space-y-4 text-xs">
            {/* Status Transaksi & Pembayaran */}
            <div className="grid sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div>
                <label className={labelClass}>Status Pesanan</label>
                <select
                  disabled={!bolehUbah}
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as PesananEcommerceWebsite['status'])}
                  className={inputClass}
                >
                  {(['Menunggu Pembayaran', 'Menunggu Verifikasi Pembayaran', 'Diproses', 'Dikirim', 'Selesai', 'Dibatalkan'] as const).map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Status Pembayaran</label>
                <select
                  disabled={!bolehUbah}
                  value={editStatusBayar}
                  onChange={(e) => setEditStatusBayar(e.target.value as NonNullable<PesananEcommerceWebsite['statusPembayaran']>)}
                  className={inputClass}
                >
                  {(['Belum Dibayar', 'Menunggu Verifikasi', 'Terverifikasi', 'Ditolak'] as const).map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>
                  {detailOrder.metodePembayaran === 'transfer_bank' ? (
                    <span className="inline-flex items-center gap-1"><Building2 className="w-3.5 h-3.5" /> Nomor Referensi / Bukti Transfer</span>
                  ) : (
                    <span className="inline-flex items-center gap-1"><QrCode className="w-3.5 h-3.5" /> Nomor Referensi / ID Transaksi QRIS</span>
                  )}
                </label>
                <input
                  disabled={!bolehUbah}
                  value={editReferensi}
                  onChange={(e) => setEditReferensi(e.target.value)}
                  placeholder="Catat kode referensi atau nomor bukti pembayaran"
                  className={`${inputClass} font-mono`}
                />
                {detailOrder.rekeningTujuan && (
                  <p className="text-2xs text-slate-500 mt-1">
                    Rekening tujuan: {detailOrder.rekeningTujuan.namaBank} ({detailOrder.rekeningTujuan.nomorRekening} a.n. {detailOrder.rekeningTujuan.atasNama})
                  </p>
                )}
              </div>
            </div>

            {/* Pengaturan Pengiriman & Resi */}
            <div className="rounded-xl border border-slate-200 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-slate-600" />
                  Pengaturan Pengiriman ({detailOrder.pengiriman.tipe === 'manual' ? 'Input Manual Pembeli' : 'Preset Kurir'})
                </h4>
                <Badge tone={detailOrder.pengiriman.tipe === 'manual' ? 'amber' : 'slate'}>
                  {detailOrder.pengiriman.tipe === 'manual' ? 'Manual' : 'Preset'}
                </Badge>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Nama Kurir / Layanan</label>
                  <input
                    disabled={!bolehUbah}
                    required
                    value={editNamaKurir}
                    onChange={(e) => setEditNamaKurir(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Nomor Resi / Pelacakan</label>
                  <input
                    disabled={!bolehUbah}
                    value={editResi}
                    onChange={(e) => setEditResi(e.target.value)}
                    placeholder="Masukkan nomor resi pengiriman"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Ongkos Kirim (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    disabled={!bolehUbah}
                    value={editOngkir}
                    onChange={(e) => setEditOngkir(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Estimasi Pengiriman</label>
                  <input
                    disabled={!bolehUbah}
                    value={editEstimasi}
                    onChange={(e) => setEditEstimasi(e.target.value)}
                    placeholder="Mis. 2–3 Hari Kerja"
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>Catatan Pengiriman</label>
                <input
                  disabled={!bolehUbah}
                  value={editCatatanKirim}
                  onChange={(e) => setEditCatatanKirim(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            {/* Data Pembeli & Rincian Produk */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-1 text-2xs text-slate-700">
                <p className="font-bold text-slate-900 text-xs mb-1">Data Pembeli &amp; Alamat</p>
                <p><strong>{detailOrder.pembeli.nama}</strong> {detailOrder.pembeli.instansi ? `(${detailOrder.pembeli.instansi})` : ''}</p>
                <p>{detailOrder.pembeli.telepon} · {detailOrder.pembeli.email}</p>
                <p>{detailOrder.pembeli.alamat}</p>
                <p>{detailOrder.pembeli.kota}, {detailOrder.pembeli.provinsi} {detailOrder.pembeli.kodePos ?? ''}</p>
                {detailOrder.pembeli.catatan && <p className="text-slate-500 italic">Catatan pembeli: {detailOrder.pembeli.catatan}</p>}
              </div>
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5 text-2xs text-slate-700">
                <p className="font-bold text-slate-900 text-xs mb-1 flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5" /> Rincian Nominal
                </p>
                <div className="flex justify-between">
                  <span>Subtotal ({detailOrder.items.length} produk)</span>
                  <span className="tabular-nums font-semibold">{formatRupiah(detailOrder.subtotalIdr)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Ongkos Kirim</span>
                  <span className="tabular-nums font-semibold">{formatRupiah(Math.max(0, Math.floor(Number(editOngkir) || 0)))}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5 text-xs font-bold text-slate-900">
                  <span>Total Pembayaran</span>
                  <span className="tabular-nums text-orange-600">
                    {formatRupiah(detailOrder.subtotalIdr + Math.max(0, Math.floor(Number(editOngkir) || 0)))}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <label className={labelClass}>Catatan Internal Admin</label>
              <textarea
                rows={2}
                disabled={!bolehUbah}
                value={editCatatanAdmin}
                onChange={(e) => setEditCatatanAdmin(e.target.value)}
                placeholder="Catatan internal verifikasi pembayaran / pengiriman"
                className={inputClass}
              />
            </div>

            {detailOrder.riwayat && detailOrder.riwayat.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                <p className="text-2xs font-bold uppercase tracking-wider text-slate-500">Riwayat Perubahan Transaksi</p>
                <div className="max-h-32 overflow-y-auto space-y-1 text-2xs">
                  {detailOrder.riwayat.map((r, i) => (
                    <div key={`${r.waktu}-${i}`} className="flex items-start justify-between gap-2 border-b border-slate-200/70 pb-1 last:border-0">
                      <div>
                        <span className="font-bold text-slate-800">{r.status}</span> · <span className="text-slate-600">{r.aktor}</span>
                        {r.catatan && <p className="text-slate-500">{r.catatan}</p>}
                      </div>
                      <span className="font-mono text-slate-400 shrink-0">{new Date(r.waktu).toLocaleString('id-ID')}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
              <a
                href="/web/?halaman=produk"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-2xs font-semibold text-slate-500 hover:text-slate-800"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Lihat Katalog Situs
              </a>
              <div className="flex gap-2">
                <button type="button" onClick={() => setDetailOrder(null)} className={tombolSekunder}>
                  Tutup
                </button>
                {bolehUbah && (
                  <button type="submit" disabled={saving} className={tombolPrimer}>
                    {saving ? 'Menyimpan…' : 'Simpan Perubahan Transaksi'}
                  </button>
                )}
              </div>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
