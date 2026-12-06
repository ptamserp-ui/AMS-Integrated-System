/**
 * DASHBOARD WEBSITE — CMS konten situs publik AMS.
 *
 * Semua isi halaman /web disunting di sini: identitas & SEO, navigasi, hero, setiap seksi
 * daftar, kontak, hingga footer. Draf tersimpan terpisah dari snapshot tayang, dan setiap
 * penyimpanan/sinkronisasi/penerbitan tercatat pada jejak audit dengan nilai lama & baru.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import DeveloperNotes from '../../common/DeveloperNotes';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  ExternalLink,
  Globe,
  History,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  Monitor,
  Palette,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Search,
  ShoppingBag,
  Smartphone,
  Tablet,
  Trash2,
  Truck,
  UploadCloud
} from 'lucide-react';
import {
  KonfigurasiSitus,
  PengaturanEcommerceWebsite,
  PesananEcommerceWebsite,
  ProdukWebsite,
  SeksiDaftar,
  UserRole
} from '../../../types';
import { authFetch, punyaIzin, type SesiLogin } from '../../../utils/autentikasi';
import { db } from '../../../services/pocketbase';
import { produkKatalogUntukWebsite } from '../../../utils/productCatalog';
import { selesaikanGambar } from '../../../utils/website';
import { adalahKonfigurasiSitus, ecommerceEfektif, hargaProdukEcommerce } from '../../../utils/websitePrimitives';
import { formatRupiah } from '../../../utils/payroll';
import { HEADER_IDENTITAS_SYNC } from '../../../utils/identitasSinkronisasi';
import { namaPengguna, peranPengguna } from '../../layout/Navbar';
import {
  BAGIAN_WEBSITE,
  OBJEK_WEBSITE,
  POLOS_WEBSITE,
  jumlahButir,
  type ItemLoose,
  type KunciDaftar,
  type KunciEditorSitus,
  type KunciObjek,
  type KunciPolos
} from './skema';
import { EditorObjek, EditorPolos, EditorSeksiDaftar, EditorTeksPolos } from './editor/sectionsEditor';
import { EditorTampilan, EditorTataLetak } from './editor/tampilanEditor';
import EcommerceDashboard from './EcommerceDashboard';
import { Badge, Panel, Stat, tombolPrimer, tombolSekunder, chipFilter, formatTanggal } from '../../ui';

interface PropsWebsite {
  currentRole: UserRole;
  sesi?: SesiLogin;
}

const GRUP_RAIL: { judul: string; kunci: KunciEditorSitus[] }[] = [
  {
    judul: 'E-Commerce & Penjualan',
    kunci: ['ecommerce']
  },
  {
    judul: 'Template & Tampilan',
    kunci: ['tampilan', 'tataLetak']
  },
  {
    judul: 'Identitas & Navigasi',
    kunci: ['identitas', 'header', 'menu', 'footerKolom', 'footerCatatan']
  },
  {
    judul: 'Konten Beranda',
    kunci: ['hero', 'slide', 'kepercayaan', 'solusi', 'konsultasi', 'statistik', 'merek', 'perjalanan', 'institusi', 'kegiatan', 'promo']
  },
  {
    judul: 'Katalog & Sumber Daya',
    kunci: ['produk', 'artikel', 'galeri', 'testimoni', 'faq', 'tentang', 'kantor', 'kontak', 'sosial']
  }
];

const LABEL_RAIL: Record<string, string> = (() => {
  const peta: Record<string, string> = {
    ecommerce: 'Pembayaran & Pengiriman',
    footerCatatan: 'Catatan Footer',
    tampilan: 'Template, Warna & Font',
    tataLetak: 'Susunan Seksi Beranda'
  };
  BAGIAN_WEBSITE.forEach((b) => (peta[b.kunci] = b.label));
  OBJEK_WEBSITE.forEach((b) => (peta[b.kunci] = b.label));
  POLOS_WEBSITE.forEach((b) => (peta[b.kunci] = b.label));
  return peta;
})();

const IKON_RAIL: Record<string, ComponentType<{ className?: string }>> = (() => {
  const peta: Record<string, ComponentType<{ className?: string }>> = {
    ecommerce: ShoppingBag,
    footerCatatan: Pencil,
    tampilan: Palette,
    tataLetak: LayoutGrid
  };
  BAGIAN_WEBSITE.forEach((b) => (peta[b.kunci] = b.ikon));
  OBJEK_WEBSITE.forEach((b) => (peta[b.kunci] = b.ikon));
  POLOS_WEBSITE.forEach((b) => (peta[b.kunci] = b.ikon));
  return peta;
})();

/** Hanya peran ini yang boleh mengubah status tayang situs publik. */
const PERAN_PENERBIT: UserRole[] = ['pjt', 'it_admin'];

const PERANGKAT = {
  desktop: { label: 'Desktop', lebar: 1440, ikon: Monitor },
  tablet: { label: 'Tablet', lebar: 834, ikon: Tablet },
  mobile: { label: 'Ponsel', lebar: 390, ikon: Smartphone }
} as const;

type Mode = 'sunting' | 'pratinjau' | 'pesanan' | 'jejak';

const tanpaMeta = (cfg: KonfigurasiSitus) => {
  const { lastModifiedAt: _m, lastModifiedBy: _b, lastPublishedAt: _p, isPublished: _i, ...isi } = cfg;
  return JSON.stringify(isi);
};

export function nilaiPembaruanDraf(dasar: string, aktif: string, terbaru: string):
  'sama' | 'abaikan' | 'terapkan' | 'konflik' {
  if (terbaru === aktif) return 'sama';
  if (terbaru === dasar) return 'abaikan';
  return aktif === dasar ? 'terapkan' : 'konflik';
}

function sinkronkanProdukKatalog(cfg: KonfigurasiSitus): KonfigurasiSitus {
  return {
    ...cfg,
    produk: {
      ...cfg.produk,
      item: produkKatalogUntukWebsite(db.getProdukKatalog(), cfg.produk.item)
    }
  };
}

function adalahProdukInputBaru(produk: ProdukWebsite): boolean {
  return !produk.sumberId?.startsWith('daftar-harga-ams-v6:');
}

function EditorHargaJual({
  label, harga, terverifikasi, bolehUbah, onGanti
}: {
  label: string;
  harga?: number;
  terverifikasi?: boolean;
  bolehUbah: boolean;
  onGanti: (harga: number | undefined, terverifikasi: boolean) => void;
}) {
  const [tidakValid, setTidakValid] = useState(false);
  return (
    <div className="space-y-1.5 rounded-lg border border-slate-200 p-3">
      <label className="block text-xs font-semibold text-slate-700">
        {label} · harga jual (Rp)
        <input type="number" min="1" step="1" max={Number.MAX_SAFE_INTEGER}
          value={harga ?? ''} disabled={!bolehUbah}
          onChange={(event) => {
            const raw = event.currentTarget.value;
            const nilai = event.currentTarget.valueAsNumber;
            const valid = raw === '' || (Number.isSafeInteger(nilai) && nilai > 0);
            setTidakValid(!valid);
            onGanti(valid && raw !== '' ? nilai : undefined, false);
          }}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
      </label>
      {tidakValid && <p role="alert" className="text-xs text-rose-700">Harga harus berupa bilangan bulat rupiah positif.</p>}
      <label className="flex items-center gap-2 text-xs text-slate-700">
        <input type="checkbox" checked={terverifikasi === true} disabled={!bolehUbah || !harga}
          onChange={(event) => onGanti(harga, event.currentTarget.checked)} />
        Harga telah diverifikasi
      </label>
    </div>
  );
}

function EditorBeratPengiriman({
  label, sku, berat, terverifikasi, bolehUbah, onGanti
}: {
  label: string;
  sku?: string;
  berat?: number;
  terverifikasi?: boolean;
  bolehUbah: boolean;
  onGanti: (berat: number | undefined, terverifikasi: boolean) => void;
}) {
  const [tidakValid, setTidakValid] = useState(false);
  return (
    <div className="space-y-1.5 rounded-lg border border-slate-200 p-3">
      <label className="block text-xs font-semibold text-slate-700">
        {label} · berat kemasan per unit (gram)
        <input type="number" min="1" step="1" max={Number.MAX_SAFE_INTEGER}
          value={berat ?? ''} disabled={!bolehUbah}
          onChange={(event) => {
            const raw = event.currentTarget.value;
            const nilai = event.currentTarget.valueAsNumber;
            const valid = raw === '' || (Number.isSafeInteger(nilai) && nilai > 0);
            setTidakValid(!valid);
            onGanti(valid && raw !== '' ? nilai : undefined, false);
          }}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
      </label>
      {tidakValid && <p role="alert" className="text-xs text-rose-700">Berat harus berupa bilangan bulat gram positif.</p>}
      <label className="flex items-center gap-2 text-xs text-slate-700">
        <input type="checkbox" checked={terverifikasi === true} disabled={!bolehUbah || !berat || !sku?.trim()}
          onChange={(event) => onGanti(berat, event.currentTarget.checked)} />
        Berat kemasan telah diverifikasi untuk SKU ini
      </label>
    </div>
  );
}

function EditorPemilihProduk({
  seksi,
  bolehUbah,
  onGanti
}: {
  seksi: SeksiDaftar<ProdukWebsite>;
  bolehUbah: boolean;
  onGanti: (seksi: SeksiDaftar<ProdukWebsite>) => void;
}) {
  const [cari, setCari] = useState('');
  const [filterStatus, setFilterStatus] = useState<'semua' | 'baru' | 'publish' | 'draft'>('semua');
  const [previewId, setPreviewId] = useState(seksi.item[0]?.id ?? '');
  const [gagalPreviewFoto, setGagalPreviewFoto] = useState(false);

  const jumlahBaru = useMemo(
    () => seksi.item.filter(adalahProdukInputBaru).length,
    [seksi.item]
  );
  const terbit = useMemo(
    () => seksi.item.filter((produk) => produk.isActive).length,
    [seksi.item]
  );
  const itemTersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return seksi.item.filter((produk) => {
      if (filterStatus === 'baru' && !adalahProdukInputBaru(produk)) return false;
      if (filterStatus === 'publish' && !produk.isActive) return false;
      if (filterStatus === 'draft' && produk.isActive) return false;
      if (!q) return true;
      const skuTeks = (produk.varianSku ?? [])
        .map((v) => `${v.kodeSKU} ${v.tipeModel} ${v.nomorIzinEdar}`)
        .join(' ');
      return `${produk.nama} ${produk.tipeModel} ${produk.kategori} ${produk.produsen} ${produk.nomorIzinEdar} ${produk.kodeSKU ?? ''} ${skuTeks}`
        .toLowerCase()
        .includes(q);
    });
  }, [cari, filterStatus, seksi.item]);

  const produkPreview =
    itemTersaring.find((produk) => produk.id === previewId) ??
    seksi.item.find((produk) => produk.id === previewId) ??
    itemTersaring[0] ??
    seksi.item[0];
  const fotoUtama = produkPreview
    ? selesaikanGambar(produkPreview.imageUrls?.[0] ?? produkPreview.imageUrl)
    : undefined;

  useEffect(() => {
    setGagalPreviewFoto(false);
  }, [fotoUtama, produkPreview?.id]);

  useEffect(() => {
    if (seksi.item.some((produk) => produk.id === previewId)) return;
    setPreviewId(seksi.item[0]?.id ?? '');
  }, [previewId, seksi.item]);

  const terapkanStatusMassal = (aktifBaru: boolean) => {
    const ids = new Set(itemTersaring.map((p) => p.id));
    if (ids.size === 0) return;
    onGanti({
      ...seksi,
      item: seksi.item.map((item) => (ids.has(item.id) ? { ...item, isActive: aktifBaru } : item))
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-blue-950">Pilih produk untuk dipublikasikan</h3>
            <p className="mt-1 text-xs leading-relaxed text-blue-900">
              Produk dari Product Catalog di Operations yang sudah tersedia muncul di daftar ini.
              Centang produk yang ingin ditayangkan lalu klik <strong>Terbitkan</strong>.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={seksi.isActive}
              disabled={!bolehUbah}
              onChange={(e) => onGanti({ ...seksi, isActive: e.target.checked })}
              className="h-4 w-4 accent-slate-800"
            />
            Tampilkan seksi Katalog di situs
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-blue-200/70">
          <p className="text-xs font-semibold text-blue-950 tabular-nums">
            {terbit} dari {seksi.item.length} produk berstatus Publish
            {jumlahBaru > 0 && <span className="ml-2 text-blue-800">· {jumlahBaru} Input Baru / Custom</span>}
          </p>
          {bolehUbah && itemTersaring.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => terapkanStatusMassal(true)}
                className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-2xs font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
              >
                Publish Terfilter ({itemTersaring.length})
              </button>
              <button
                type="button"
                onClick={() => terapkanStatusMassal(false)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-2xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Jadikan Draft
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari nama produk, tipe/model, kode SKU, NIE, atau produsen…"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {([
            { id: 'semua', label: `Semua (${seksi.item.length})` },
            { id: 'baru', label: `Input Baru (${jumlahBaru})` },
            { id: 'publish', label: `Publish (${terbit})` },
            { id: 'draft', label: `Draft (${seksi.item.length - terbit})` }
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id)}
              className={`rounded-lg border px-2.5 py-1.5 text-2xs font-semibold transition-colors cursor-pointer ${
                filterStatus === tab.id
                  ? 'border-slate-800 bg-slate-800 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
        <div className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">
          {itemTersaring.map((produk) => {
            const inputBaru = adalahProdukInputBaru(produk);
            return (
              <div
                key={produk.id}
                className={`flex items-center gap-3 rounded-xl border bg-white p-3 ${
                  produkPreview?.id === produk.id ? 'border-blue-300 ring-1 ring-blue-100' : 'border-slate-200'
                }`}
              >
                <input
                  type="checkbox"
                  aria-label={`Publikasikan ${produk.nama || 'produk tanpa nama'}`}
                  checked={produk.isActive}
                  disabled={!bolehUbah}
                  onChange={(e) => onGanti({
                    ...seksi,
                    item: seksi.item.map((item) => item.id === produk.id ? { ...item, isActive: e.target.checked } : item)
                  })}
                  className="h-4 w-4 shrink-0 accent-slate-800 cursor-pointer"
                />
                <button
                  type="button"
                  aria-pressed={produkPreview?.id === produk.id}
                  onClick={() => setPreviewId(produk.id)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-slate-900">{produk.nama || '(tanpa nama)'}</span>
                    {inputBaru && (
                      <span className="shrink-0 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-3xs font-bold text-blue-700">
                        Input Baru
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-2xs text-slate-500">
                    {[
                      produk.tipeModel,
                      produk.kategori,
                      produk.produsen,
                      produk.hargaTayang || produk.varianSku?.[0]?.hargaTayang
                    ].filter(Boolean).join(' · ') || 'Belum ada keterangan'}
                  </span>
                  {produk.varianSku && produk.varianSku.length > 0 && (
                    <span className="mt-1 block truncate text-2xs text-slate-500">
                      {produk.varianSku.length} SKU ({produk.varianSku.map((v) => v.kodeSKU).filter(Boolean).slice(0, 3).join(', ')})
                      {(produk.nomorIzinEdar || produk.varianSku[0]?.nomorIzinEdar) ? ` · NIE ${produk.nomorIzinEdar || produk.varianSku[0]?.nomorIzinEdar}` : ''}
                    </span>
                  )}
                </button>
                <span className={`shrink-0 rounded-md px-2 py-1 text-2xs font-bold ${produk.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                  {produk.isActive ? 'Publish' : 'Draft'}
                </span>
              </div>
            );
          })}
          {itemTersaring.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              {seksi.item.length === 0
                ? 'Belum ada produk tersimpan di Product Catalog.'
                : 'Tidak ada produk yang cocok dengan pencarian atau filter ini.'}
            </p>
          )}
        </div>
        <aside className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900">Foto utama · 400 × 400</h4>
            <p className="mt-1 truncate text-xs text-slate-500">{produkPreview?.nama || 'Pilih produk untuk melihat foto'}</p>
          </div>
          <div className="mx-auto flex aspect-square w-full max-w-[400px] items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
            {fotoUtama && !gagalPreviewFoto
              ? (
                <img
                  src={fotoUtama}
                  alt={`Foto utama ${produkPreview?.nama ?? 'produk'}`}
                  loading="lazy"
                  onError={() => setGagalPreviewFoto(true)}
                  className="h-full w-full object-contain"
                />
              )
              : (
                <div className="flex flex-col items-center gap-2 px-4 text-center text-slate-400">
                  <ImageIcon className="h-10 w-10" />
                  <span className="text-xs">
                    {fotoUtama ? 'Foto tidak dapat dimuat dari server media.' : 'Foto utama belum ditambahkan di Product Catalog.'}
                  </span>
                </div>
              )}
          </div>
          {produkPreview && (
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-2xs">
              <div>
                <dt className="text-slate-400 font-semibold">Kode SKU Utama</dt>
                <dd className="text-slate-800 font-mono truncate">{produkPreview.kodeSKU || produkPreview.varianSku?.[0]?.kodeSKU || '-'}</dd>
              </div>
              <div>
                <dt className="text-slate-400 font-semibold">Harga Tayang</dt>
                <dd className="text-slate-800 font-semibold truncate">{produkPreview.hargaTayang || produkPreview.varianSku?.[0]?.hargaTayang || '-'}</dd>
              </div>
              <div>
                <dt className="text-slate-400 font-semibold">Nomor Izin Edar</dt>
                <dd className="text-slate-800 font-mono truncate">{produkPreview.nomorIzinEdar || produkPreview.varianSku?.[0]?.nomorIzinEdar || '-'}</dd>
              </div>
              <div>
                <dt className="text-slate-400 font-semibold">Kategori</dt>
                <dd className="text-slate-800 truncate">{produkPreview.kategori || '-'}</dd>
              </div>
            </dl>
          )}
          {produkPreview && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-xs text-slate-600">
                Harga jual diisi terpisah dari harga referensi. Periksa nilainya sebelum ditandai terverifikasi dan diterbitkan.
                Berat kemasan per unit juga harus diukur dan diverifikasi; berat pengiriman akhir dapat berbeda.
              </p>
              {(produkPreview.varianSku?.length ? produkPreview.varianSku : [null]).map((varian) => {
                const id = varian?.id;
                const target = varian ?? produkPreview;
                return (
                  <div key={`${produkPreview.id}:${id ?? 'produk'}`} className="space-y-2">
                    {!target.hargaJualIdr && hargaProdukEcommerce(target) !== undefined && bolehUbah && (
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = hargaProdukEcommerce(target);
                          if (!parsed) return;
                          onGanti({
                            ...seksi,
                            item: seksi.item.map((item) => item.id !== produkPreview.id ? item : id
                              ? {
                                  ...item,
                                  varianSku: item.varianSku?.map((row) => row.id === id
                                    ? { ...row, hargaJualIdr: parsed, hargaJualTerverifikasi: true }
                                    : row)
                                }
                              : { ...item, hargaJualIdr: parsed, hargaJualTerverifikasi: true })
                          });
                        }}
                        className="w-full rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-2xs font-bold text-blue-800 hover:bg-blue-100 cursor-pointer"
                      >
                        Salin &amp; Verifikasi Harga Tayang ({formatRupiah(hargaProdukEcommerce(target)!)})
                      </button>
                    )}
                    <EditorHargaJual
                      label={varian ? (varian.kodeSKU || varian.tipeModel || varian.id) : (produkPreview.kodeSKU || produkPreview.nama)}
                      harga={target.hargaJualIdr}
                      terverifikasi={target.hargaJualTerverifikasi}
                      bolehUbah={bolehUbah}
                      onGanti={(harga, terverifikasi) => onGanti({
                        ...seksi,
                        item: seksi.item.map((item) => item.id !== produkPreview.id ? item : id
                          ? {
                              ...item,
                              varianSku: item.varianSku?.map((row) => row.id === id
                                ? { ...row, hargaJualIdr: harga, hargaJualTerverifikasi: terverifikasi }
                                : row)
                            }
                          : { ...item, hargaJualIdr: harga, hargaJualTerverifikasi: terverifikasi })
                      })}
                    />
                    <EditorBeratPengiriman
                      label={varian ? (varian.kodeSKU || varian.tipeModel || varian.id) : (produkPreview.kodeSKU || produkPreview.nama)}
                      sku={target.kodeSKU}
                      berat={target.beratPengirimanGram}
                      terverifikasi={target.beratPengirimanTerverifikasi}
                      bolehUbah={bolehUbah}
                      onGanti={(berat, terverifikasi) => onGanti({
                        ...seksi,
                        item: seksi.item.map((item) => item.id !== produkPreview.id ? item : id
                          ? {
                              ...item,
                              varianSku: item.varianSku?.map((row) => row.id === id
                                ? { ...row, beratPengirimanGram: berat, beratPengirimanTerverifikasi: terverifikasi }
                                : row)
                            }
                          : { ...item, beratPengirimanGram: berat, beratPengirimanTerverifikasi: terverifikasi })
                      })}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function EditorEcommerce({
  nilai,
  bolehUbah,
  onGanti
}: {
  nilai: PengaturanEcommerceWebsite;
  bolehUbah: boolean;
  onGanti: (baru: PengaturanEcommerceWebsite) => void;
}) {
  const tambahRekening = () => {
    onGanti({
      ...nilai,
      rekeningBank: [
        ...nilai.rekeningBank,
        {
          id: `bank-${Date.now()}`,
          isActive: true,
          namaBank: 'Bank Baru',
          nomorRekening: '',
          atasNama: 'PT Anugrahmitra Selaras',
          catatan: ''
        }
      ]
    });
  };

  const tambahPengiriman = () => {
    onGanti({
      ...nilai,
      opsiPengiriman: [
        ...nilai.opsiPengiriman,
        {
          id: `ship-${Date.now()}`,
          isActive: true,
          nama: 'Kurir Baru',
          estimasi: '2–4 Hari Kerja',
          biayaIdr: 0,
          keterangan: ''
        }
      ]
    });
  };

  return (
    <div className="space-y-4">
      <Panel
        judul="Pengaturan Penjualan Langsung (E-Commerce)"
        keterangan="Aktifkan pembelian langsung, keranjang belanja, metode pembayaran Transfer Bank / QRIS, dan opsi pengiriman pada situs publik."
      >
        <div className="space-y-3 text-xs">
          <label className="flex items-center gap-2.5 font-semibold text-slate-900 cursor-pointer">
            <input
              type="checkbox"
              checked={nilai.aktif}
              disabled={!bolehUbah}
              onChange={(e) => onGanti({ ...nilai, aktif: e.target.checked })}
              className="h-4 w-4 accent-slate-800"
            />
            Aktifkan sistem penjualan langsung (Keranjang &amp; Checkout di Website)
          </label>
          <label className="flex items-center gap-2.5 font-semibold text-slate-900 cursor-pointer">
            <input
              type="checkbox"
              checked={nilai.izinkanPengirimanManual}
              disabled={!bolehUbah}
              onChange={(e) => onGanti({ ...nilai, izinkanPengirimanManual: e.target.checked })}
              className="h-4 w-4 accent-slate-800"
            />
            Izinkan pelanggan menginput opsi pengiriman manual saat checkout
          </label>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Catatan Checkout</label>
            <textarea
              rows={2}
              disabled={!bolehUbah}
              value={nilai.catatanCheckout ?? ''}
              onChange={(e) => onGanti({ ...nilai, catatanCheckout: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
        </div>
      </Panel>

      <Panel
        judul="Metode Pembayaran — Transfer Bank & QRIS"
        keterangan="Atur rekening bank tujuan transfer serta merchant dan gambar kode QRIS yang ditampilkan saat checkout."
      >
        <div className="space-y-5 text-xs">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-bold text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={nilai.transferBankAktif}
                  disabled={!bolehUbah}
                  onChange={(e) => onGanti({ ...nilai, transferBankAktif: e.target.checked })}
                  className="h-4 w-4 accent-slate-800"
                />
                <Building2 className="w-4 h-4 text-slate-700" />
                Aktifkan Transfer Bank
              </label>
              {bolehUbah && (
                <button
                  type="button"
                  onClick={tambahRekening}
                  className={`inline-flex items-center gap-1.5 ${tombolSekunder}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Rekening
                </button>
              )}
            </div>
            <div className="space-y-2.5">
              {nilai.rekeningBank.map((rek) => (
                <div key={rek.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rek.isActive}
                        disabled={!bolehUbah}
                        onChange={(e) =>
                          onGanti({
                            ...nilai,
                            rekeningBank: nilai.rekeningBank.map((r) =>
                              r.id === rek.id ? { ...r, isActive: e.target.checked } : r
                            )
                          })
                        }
                        className="accent-slate-800"
                      />
                      Aktif di checkout
                    </label>
                    {bolehUbah && (
                      <button
                        type="button"
                        onClick={() =>
                          onGanti({
                            ...nilai,
                            rekeningBank: nilai.rekeningBank.filter((r) => r.id !== rek.id)
                          })
                        }
                        className="inline-flex items-center gap-1 text-rose-700 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    )}
                  </div>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input
                      placeholder="Nama Bank (cth: BCA)"
                      disabled={!bolehUbah}
                      value={rek.namaBank}
                      onChange={(e) =>
                        onGanti({
                          ...nilai,
                          rekeningBank: nilai.rekeningBank.map((r) =>
                            r.id === rek.id ? { ...r, namaBank: e.target.value } : r
                          )
                        })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                    <input
                      placeholder="Nomor Rekening"
                      disabled={!bolehUbah}
                      value={rek.nomorRekening}
                      onChange={(e) =>
                        onGanti({
                          ...nilai,
                          rekeningBank: nilai.rekeningBank.map((r) =>
                            r.id === rek.id ? { ...r, nomorRekening: e.target.value } : r
                          )
                        })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                    />
                    <input
                      placeholder="Atas Nama"
                      disabled={!bolehUbah}
                      value={rek.atasNama}
                      onChange={(e) =>
                        onGanti({
                          ...nilai,
                          rekeningBank: nilai.rekeningBank.map((r) =>
                            r.id === rek.id ? { ...r, atasNama: e.target.value } : r
                          )
                        })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <input
                    placeholder="Catatan transfer (opsional)"
                    disabled={!bolehUbah}
                    value={rek.catatan ?? ''}
                    onChange={(e) =>
                      onGanti({
                        ...nilai,
                        rekeningBank: nilai.rekeningBank.map((r) =>
                          r.id === rek.id ? { ...r, catatan: e.target.value } : r
                        )
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-3">
            <label className="inline-flex items-center gap-2 font-bold text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={nilai.qrisAktif}
                disabled={!bolehUbah}
                onChange={(e) => onGanti({ ...nilai, qrisAktif: e.target.checked })}
                className="h-4 w-4 accent-slate-800"
              />
              <QrCode className="w-4 h-4 text-slate-700" />
              Aktifkan Pembayaran QRIS
            </label>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Merchant QRIS</label>
                <input
                  disabled={!bolehUbah}
                  value={nilai.qrisMerchantNama}
                  onChange={(e) => onGanti({ ...nilai, qrisMerchantNama: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">URL / ID Media Gambar QRIS</label>
                <input
                  disabled={!bolehUbah}
                  value={nilai.qrisImageUrl ?? ''}
                  placeholder="https://... atau /site/qris.png"
                  onChange={(e) => onGanti({ ...nilai, qrisImageUrl: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Catatan Pembayaran QRIS</label>
              <input
                disabled={!bolehUbah}
                value={nilai.qrisCatatan ?? ''}
                onChange={(e) => onGanti({ ...nilai, qrisCatatan: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              />
            </div>
          </div>
        </div>
      </Panel>

      <Panel
        judul="Opsi Pengiriman Preset"
        keterangan="Pelanggan dapat memilih opsi pengiriman di bawah ini atau menginput opsi pengiriman manual."
        aksi={
          bolehUbah ? (
            <button
              type="button"
              onClick={tambahPengiriman}
              className={`inline-flex items-center gap-1.5 ${tombolSekunder}`}
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Opsi Pengiriman
            </button>
          ) : undefined
        }
      >
        <div className="space-y-2.5 text-xs">
          {nilai.opsiPengiriman.map((opsi) => (
            <div key={opsi.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={opsi.isActive}
                    disabled={!bolehUbah}
                    onChange={(e) =>
                      onGanti({
                        ...nilai,
                        opsiPengiriman: nilai.opsiPengiriman.map((o) =>
                          o.id === opsi.id ? { ...o, isActive: e.target.checked } : o
                        )
                      })
                    }
                    className="accent-slate-800"
                  />
                  <Truck className="w-3.5 h-3.5 text-slate-600" />
                  Aktif di checkout
                </label>
                {bolehUbah && (
                  <button
                    type="button"
                    onClick={() =>
                      onGanti({
                        ...nilai,
                        opsiPengiriman: nilai.opsiPengiriman.filter((o) => o.id !== opsi.id)
                      })
                    }
                    className="inline-flex items-center gap-1 text-rose-700 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                )}
              </div>
              <div className="grid sm:grid-cols-3 gap-2">
                <input
                  placeholder="Nama layanan (cth: Kurir Reguler)"
                  disabled={!bolehUbah}
                  value={opsi.nama}
                  onChange={(e) =>
                    onGanti({
                      ...nilai,
                      opsiPengiriman: nilai.opsiPengiriman.map((o) =>
                        o.id === opsi.id ? { ...o, nama: e.target.value } : o
                      )
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <input
                  placeholder="Estimasi (cth: 2–4 Hari Kerja)"
                  disabled={!bolehUbah}
                  value={opsi.estimasi}
                  onChange={(e) =>
                    onGanti({
                      ...nilai,
                      opsiPengiriman: nilai.opsiPengiriman.map((o) =>
                        o.id === opsi.id ? { ...o, estimasi: e.target.value } : o
                      )
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <input
                  type="number"
                  min={0}
                  step={1000}
                  placeholder="Biaya Ongkir (Rp)"
                  disabled={!bolehUbah}
                  value={opsi.biayaIdr}
                  onChange={(e) => {
                    const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                    onGanti({
                      ...nilai,
                      opsiPengiriman: nilai.opsiPengiriman.map((o) =>
                        o.id === opsi.id ? { ...o, biayaIdr: val } : o
                      )
                    });
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 tabular-nums"
                />
              </div>
              <input
                placeholder="Keterangan layanan (opsional)"
                disabled={!bolehUbah}
                value={opsi.keterangan ?? ''}
                onChange={(e) =>
                  onGanti({
                    ...nilai,
                    opsiPengiriman: nilai.opsiPengiriman.map((o) =>
                      o.id === opsi.id ? { ...o, keterangan: e.target.value } : o
                    )
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function PanelPesananEcommerce({ bolehUbah }: { bolehUbah: boolean }) {
  const [orders, setOrders] = useState<PesananEcommerceWebsite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const muatPesanan = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authFetch('/api/store/orders', { cache: 'no-store' });
      const body = (await res.json().catch(() => null)) as { orders?: PesananEcommerceWebsite[]; pesan?: string } | null;
      if (!res.ok) throw new Error(body?.pesan || 'Gagal memuat daftar pesanan.');
      setOrders(Array.isArray(body?.orders) ? body.orders : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pesanan toko.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void muatPesanan();
  }, [muatPesanan]);

  const ubahStatus = async (orderId: string, status: PesananEcommerceWebsite['status']) => {
    try {
      const res = await authFetch(`/api/store/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; order?: PesananEcommerceWebsite; pesan?: string } | null;
      if (!res.ok || !body?.ok || !body.order) {
        throw new Error(body?.pesan || 'Status pesanan gagal diperbarui.');
      }
      setOrders((prev) => prev.map((o) => (o.id === orderId ? body.order! : o)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status.');
    }
  };

  return (
    <Panel
      judul="Pesanan Penjualan Langsung (Website E-Commerce)"
      keterangan="Pesanan yang masuk melalui keranjang & checkout situs publik (/web)."
      aksi={
        <button type="button" onClick={() => void muatPesanan()} className={tombolSekunder}>
          <RefreshCw className="w-3.5 h-3.5 inline mr-1" />
          Segarkan
        </button>
      }
    >
      {error && <p className="text-xs text-rose-700 mb-3">{error}</p>}
      {loading ? (
        <p className="text-xs text-slate-500">Memuat daftar pesanan…</p>
      ) : orders.length === 0 ? (
        <p className="text-xs text-slate-500">Belum ada pesanan penjualan langsung yang masuk dari website.</p>
      ) : (
        <div className="space-y-3">
          {orders.map((ord) => (
            <div key={ord.id} className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-slate-900">{ord.nomorPesanan}</span>
                  <span className="ml-2 text-2xs text-slate-500">{new Date(ord.createdAt).toLocaleString('id-ID')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={ord.status === 'Selesai' ? 'emerald' : ord.status === 'Dibatalkan' ? 'rose' : 'blue'}>
                    {ord.status}
                  </Badge>
                  {bolehUbah && (
                    <select
                      value={ord.status}
                      onChange={(e) => void ubahStatus(ord.id, e.target.value as PesananEcommerceWebsite['status'])}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-2xs font-semibold"
                    >
                      {(['Menunggu Pembayaran', 'Menunggu Verifikasi Pembayaran', 'Diproses', 'Dikirim', 'Selesai', 'Dibatalkan'] as const).map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-2 text-2xs text-slate-600">
                <div>
                  <strong>Pembeli:</strong> {ord.pembeli.nama} {ord.pembeli.instansi ? `(${ord.pembeli.instansi})` : ''} · {ord.pembeli.telepon}
                  <div className="text-slate-500">{ord.pembeli.alamat}, {ord.pembeli.kota}, {ord.pembeli.provinsi}</div>
                </div>
                <div>
                  <strong>Pembayaran:</strong> {ord.metodePembayaran === 'transfer_bank' ? 'Transfer Bank' : 'QRIS'}
                  {ord.referensiPembayaran ? ` (Ref: ${ord.referensiPembayaran})` : ''}
                  <div>
                    <strong>Pengiriman:</strong> {ord.pengiriman.namaOpsi} {ord.pengiriman.tipe === 'manual' ? '(Manual)' : ''} ·{' '}
                    <strong>Total: {formatRupiah(ord.totalIdr)}</strong>
                  </div>
                </div>
              </div>
              <div className="border-t border-slate-100 pt-2 text-2xs text-slate-700">
                {ord.items.map((it) => `${it.nama} (${it.quantity} ${it.satuan} × ${formatRupiah(it.hargaIdr)})`).join(' · ')}
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

export default function WebsiteModule({ currentRole, sesi }: PropsWebsite) {
  const [draf, setDraf] = useState<KonfigurasiSitus>(() => sinkronkanProdukKatalog(db.getWebsiteDraft()));
  const drafRef = useRef(draf);
  drafRef.current = draf;
  const [baseline, setBaseline] = useState<string>(() => tanpaMeta(sinkronkanProdukKatalog(db.getWebsiteDraft())));
  const baselineRef = useRef(baseline);
  baselineRef.current = baseline;
  const sedangSimpanLokalRef = useRef(false);
  const [drafRemoteTerbaru, setDrafRemoteTerbaru] = useState(false);
  const [terbit, setTerbit] = useState<KonfigurasiSitus | null>(() => db.getWebsiteTerbit());
  const [kunci, setKunci] = useState<KunciEditorSitus>('identitas');
  const [mode, setMode] = useState<Mode>('sunting');
  const [perangkat, setPerangkat] = useState<keyof typeof PERANGKAT>('desktop');
  const [pesan, setPesan] = useState<{ nada: 'ok' | 'waspada'; teks: string } | null>(null);
  const [sedangPublikasi, setSedangPublikasi] = useState(false);
  const publikasiDalamProses = useRef(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const iframeSiap = useRef(false);

  const pengguna = sesi?.namaLengkap || namaPengguna(currentRole);
  const peran = sesi?.namaPeran || peranPengguna(currentRole);
  const bolehTerbit = sesi
    ? punyaIzin(sesi, 'website', 'publish')
    : PERAN_PENERBIT.includes(currentRole);
  const bolehUbah = !sesi || (
    punyaIzin(sesi, 'website', 'create') ||
    punyaIzin(sesi, 'website', 'update') ||
    bolehTerbit
  );

  useEffect(() => {
    const berhentiTerbit = db.subscribe('website_published', () => setTerbit(db.getWebsiteTerbit()));
    const berhentiDraf = db.subscribe('website_draft', () => {
      if (sedangSimpanLokalRef.current) return;
      const terbaru = sinkronkanProdukKatalog(db.getWebsiteDraft());
      const metaBaru = tanpaMeta(terbaru);
      const curMeta = tanpaMeta(drafRef.current);
      const pembaruan = nilaiPembaruanDraf(baselineRef.current, curMeta, metaBaru);
      if (pembaruan === 'sama') {
        if (metaBaru !== baselineRef.current) {
          baselineRef.current = metaBaru;
          setBaseline(metaBaru);
        }
        setDrafRemoteTerbaru(false);
        return;
      }
      if (pembaruan === 'abaikan') {
        setDrafRemoteTerbaru(false);
        return;
      }
      if (pembaruan === 'terapkan') {
        baselineRef.current = metaBaru;
        drafRef.current = terbaru;
        setDraf(terbaru);
        setBaseline(metaBaru);
        setDrafRemoteTerbaru(false);
      } else {
        setDrafRemoteTerbaru(true);
      }
    });
    const berhentiKatalog = db.subscribe('product_catalog', () => {
      if (sedangSimpanLokalRef.current) return;
      const cur = drafRef.current;
      const curTanpaEditLokal = tanpaMeta(cur) === baselineRef.current;
      const next = sinkronkanProdukKatalog(cur);
      const nextMeta = tanpaMeta(next);
      drafRef.current = next;
      setDraf(next);
      if (curTanpaEditLokal) {
        baselineRef.current = nextMeta;
        setBaseline(nextMeta);
        setDrafRemoteTerbaru(false);
      }
    });
    return () => {
      berhentiTerbit();
      berhentiDraf();
      berhentiKatalog();
    };
  }, []);

  useEffect(() => {
    if (!pesan || pesan.nada === 'waspada') return;
    const t = setTimeout(() => setPesan(null), 6000);
    return () => clearTimeout(t);
  }, [pesan]);

  const belumTersimpan = tanpaMeta(draf) !== baseline;
  const belumTerbit = terbit ? tanpaMeta(draf) !== tanpaMeta(terbit) : true;

  const tandaiTersimpan = useCallback((cfg: KonfigurasiSitus) => {
    const meta = tanpaMeta(cfg);
    drafRef.current = cfg;
    baselineRef.current = meta;
    setDraf(cfg);
    setBaseline(meta);
    setDrafRemoteTerbaru(false);
  }, []);

  const simpan = () => {
    if (!bolehUbah || drafRemoteTerbaru) return;
    sedangSimpanLokalRef.current = true;
    try {
      const hasil = db.simpanWebsiteDraft(draf, pengguna, peran);
      tandaiTersimpan(hasil);
      setPesan({
        nada: 'ok',
        teks: 'Draf tersimpan di perangkat. Periksa status sinkronisasi untuk memastikan perubahan diterima server.'
      });
    } catch (error) {
      setPesan({ nada: 'waspada', teks: error instanceof Error ? error.message : 'Draf gagal disimpan.' });
    } finally {
      sedangSimpanLokalRef.current = false;
    }
  };

  const sinkron = () => {
    if (!bolehUbah || drafRemoteTerbaru) return;
    if (belumTersimpan && !window.confirm('Sinkronisasi dapat mengganti butir dari data aplikasi yang tidak dikunci. Lanjutkan dengan draf yang sedang disunting?')) return;
    sedangSimpanLokalRef.current = true;
    try {
      const { baru } = db.sinkronkanWebsiteDraft(pengguna, peran, drafRef.current);
      const diselaraskan = sinkronkanProdukKatalog(baru);
      tandaiTersimpan(diselaraskan);
      const jumlah = BAGIAN_WEBSITE.filter((b) => b.dinamis).reduce((acc, b) => acc + jumlahButir(diselaraskan, b.kunci), 0);
      setPesan({
        nada: 'ok',
        teks: `${jumlah} butir konten dibangun ulang dan draf disimpan di perangkat. Periksa status sinkronisasi server.`
      });
    } catch (error) {
      setPesan({ nada: 'waspada', teks: error instanceof Error ? error.message : 'Sinkronisasi draf gagal.' });
    } finally {
      sedangSimpanLokalRef.current = false;
    }
  };

  const kirimSnapshot = async (snapshot: KonfigurasiSitus, identitas: string): Promise<
    | { ok: true; config: KonfigurasiSitus; version: number; peringatan?: string }
    | { ok: false; pesan: string }
  > => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const jawaban = await authFetch('/api/website/published', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Sync-Client-Id': db.getClientId(),
          [HEADER_IDENTITAS_SYNC]: encodeURIComponent(identitas)
        },
        body: JSON.stringify({ config: snapshot }),
        signal: controller.signal
      });
      const data = (await jawaban.json().catch(() => null)) as {
        pesan?: unknown;
        config?: unknown;
        version?: unknown;
        peringatan?: unknown;
      } | null;
      if (!jawaban.ok) {
        return { ok: false, pesan: typeof data?.pesan === 'string' ? data.pesan : `Server menolak publikasi (HTTP ${jawaban.status}).` };
      }
      if (!adalahKonfigurasiSitus(data?.config) || typeof data?.version !== 'number') {
        return { ok: false, pesan: 'Server mungkin sudah menerima perubahan, tetapi konfirmasinya tidak lengkap. Muat ulang dan periksa situs sebelum mencoba lagi.' };
      }
      return {
        ok: true,
        config: data.config,
        version: data.version,
        ...(typeof data.peringatan === 'string' ? { peringatan: data.peringatan } : {})
      };
    } catch {
      return { ok: false, pesan: 'Status publikasi belum dapat dipastikan. Periksa koneksi dan situs sebelum mencoba lagi.' };
    } finally {
      window.clearTimeout(timer);
    }
  };

  const ubahTayang = async (aksi: 'terbit' | 'tahan') => {
    if (publikasiDalamProses.current || !bolehTerbit || (aksi === 'terbit' && drafRemoteTerbaru)) return;
    const identitas = db.identitasSyncSiap();
    if (!identitas || db.getConnectionStatus().pendingKeys.includes('website_published')) {
      setPesan({ nada: 'waspada', teks: 'Publikasi ditunda: verifikasi sinkronisasi akun atau selesaikan antrean publikasi lama bersama administrator.' });
      return;
    }
    publikasiDalamProses.current = true;
    setSedangPublikasi(true);
    try {
      let snapshot: KonfigurasiSitus;
      if (aksi === 'terbit') {
        sedangSimpanLokalRef.current = true;
        try {
          const tersimpan = db.simpanWebsiteDraft(drafRef.current, pengguna, peran);
          tandaiTersimpan(tersimpan);
          snapshot = { ...tersimpan, isPublished: true, lastPublishedAt: Date.now() };
        } finally {
          sedangSimpanLokalRef.current = false;
        }
      } else {
        const terkini = db.getWebsiteTerbit();
        if (!terkini) throw new Error('Tidak ada snapshot tayang untuk ditahan.');
        snapshot = { ...terkini, isPublished: false, lastPublishedAt: undefined };
      }
      const hasil = await kirimSnapshot(snapshot, identitas);
      if (!hasil.ok) {
        setPesan({ nada: 'waspada', teks: hasil.pesan });
        return;
      }
      if (db.identitasSyncSiap() !== identitas) {
        setTerbit(db.getWebsiteTerbit());
        setPesan({ nada: 'waspada', teks: 'Server menerima perubahan, tetapi sesi berubah. Muat ulang dan periksa status situs bersama administrator.' });
        return;
      }
      sedangSimpanLokalRef.current = true;
      try {
        db.catatWebsiteTerbit(hasil.config, pengguna, peran, hasil.version);
        setTerbit(db.getWebsiteTerbit());
        const drafTerkini = {
          ...drafRef.current,
          isPublished: hasil.config.isPublished,
          lastPublishedAt: hasil.config.lastPublishedAt
        };
        drafRef.current = drafTerkini;
        setDraf(drafTerkini);
      } catch (error) {
        setTerbit(db.getWebsiteTerbit());
        setPesan({
          nada: 'waspada',
          teks: `Server menerima perubahan, tetapi cache perangkat belum diperbarui: ${error instanceof Error ? error.message : 'kesalahan penyimpanan.'}`
        });
        return;
      } finally {
        sedangSimpanLokalRef.current = false;
      }
      setPesan({
        nada: hasil.peringatan ? 'waspada' : 'ok',
        teks: hasil.peringatan || (aksi === 'terbit'
          ? 'Snapshot tayang diterima server. Periksa status sinkronisasi draf dan audit.'
          : 'Penahanan situs diterima server.')
      });
    } catch (error) {
      setPesan({ nada: 'waspada', teks: error instanceof Error ? error.message : 'Perubahan status situs gagal diproses.' });
    } finally {
      publikasiDalamProses.current = false;
      setSedangPublikasi(false);
    }
  };

  const unduhBerkas = (konfigurasi: KonfigurasiSitus, nama: string) => {
    const isi = JSON.stringify(konfigurasi, null, 2);
    const tautan = document.createElement('a');
    tautan.href = URL.createObjectURL(new Blob([isi], { type: 'application/json' }));
    tautan.download = nama;
    tautan.click();
    setTimeout(() => URL.revokeObjectURL(tautan.href), 0);
  };

  const unduh = () => {
    unduhBerkas(terbit ?? draf, 'website-published.json');
    setPesan({ nada: 'ok', teks: 'website-published.json diunduh. Letakkan di folder public/ atau unggah lewat panel Storage situs.' });
  };

  /** Kirim draf ke iframe pratinjau setiap kali konten atau kesiapan iframe berubah. */
  useEffect(() => {
    if (mode !== 'pratinjau') {
      iframeSiap.current = false;
      return;
    }
    if (!iframeSiap.current) return;
    const t = setTimeout(() => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'ams-website-pratinjau', konfigurasi: draf }, window.location.origin);
    }, 250);
    return () => clearTimeout(t);
  }, [draf, mode]);

  useEffect(() => {
    const terima = (e: MessageEvent) => {
      if (e.source !== iframeRef.current?.contentWindow) return;
      if ((e.data as { type?: string })?.type !== 'ams-website-pratinjau-siap') return;
      iframeSiap.current = true;
      iframeRef.current?.contentWindow?.postMessage({ type: 'ams-website-pratinjau', konfigurasi: draf }, window.location.origin);
    };
    window.addEventListener('message', terima);
    return () => window.removeEventListener('message', terima);
  }, [draf]);

  const jejak = useMemo(
    () => db.getAuditTrail().filter((l) => l.modul?.startsWith('Website')).slice(0, 12),
    // baseline/terbit ikut memicu pembaruan daftar jejak
    [baseline, terbit, mode]
  );

  const nilaiSeksi = (k: KunciEditorSitus) => (draf as unknown as Record<string, unknown>)[k];
  const gantiSeksi = (k: KunciEditorSitus, nilai: unknown) => {
    if (bolehUbah) setDraf({ ...draf, [k]: nilai } as KonfigurasiSitus);
  };

  const seksiAktif = useMemo(
    () => BAGIAN_WEBSITE.filter((b) => (nilaiSeksi(b.kunci) as SeksiDaftar<ItemLoose>)?.isActive).length,
    [draf]
  );

  const statusTayang = !terbit
    ? { label: 'Belum pernah tayang', nada: 'slate' as const }
    : terbit.isPublished
      ? { label: 'Tayang', nada: 'emerald' as const }
      : { label: 'Ditahan', nada: 'amber' as const };

  const kunciRail = GRUP_RAIL.flatMap((g) => g.kunci);
  const totalButir = kunciRail.reduce((acc, k) => acc + jumlahButir(draf, k), 0);

  /** Dipanggil sebagai fungsi (bukan komponen) agar state kartu item tidak hilang saat mengetik. */
  const renderEditor = () => {
    if (kunci === 'ecommerce') {
      return (
        <EditorEcommerce
          nilai={ecommerceEfektif(draf)}
          bolehUbah={bolehUbah}
          onGanti={(baru) => gantiSeksi('ecommerce', baru)}
        />
      );
    }
    if (kunci === 'tampilan') {
      return <EditorTampilan cfg={draf} onGanti={(t) => { if (bolehUbah) setDraf({ ...draf, tampilan: t }); }} />;
    }
    if (kunci === 'tataLetak') {
      return <EditorTataLetak cfg={draf} onGanti={(t) => { if (bolehUbah) setDraf({ ...draf, tampilan: t }); }} />;
    }
    const bagian = BAGIAN_WEBSITE.find((b) => b.kunci === kunci);
    if (bagian) {
      if (bagian.kunci === 'produk') {
        return (
          <EditorPemilihProduk
            seksi={nilaiSeksi('produk') as SeksiDaftar<ProdukWebsite>}
            bolehUbah={bolehUbah}
            onGanti={(baru) => gantiSeksi('produk', baru)}
          />
        );
      }
      return (
        <EditorSeksiDaftar
          def={bagian}
          seksi={nilaiSeksi(bagian.kunci) as SeksiDaftar<ItemLoose>}
          onGanti={(baru) => gantiSeksi(bagian.kunci as KunciDaftar, baru)}
        />
      );
    }
    const objek = OBJEK_WEBSITE.find((b) => b.kunci === kunci);
    if (objek) {
      return (
        <EditorObjek
          def={objek}
          objek={nilaiSeksi(objek.kunci) as Record<string, unknown>}
          onGanti={(baru) => gantiSeksi(objek.kunci as KunciObjek, baru)}
        />
      );
    }
    const polos = POLOS_WEBSITE.find((b) => b.kunci === kunci);
    if (polos) {
      return (
        <EditorPolos
          def={polos}
          daftar={(nilaiSeksi(polos.kunci) as Record<string, unknown>[]) ?? []}
          onGanti={(baru) => gantiSeksi(polos.kunci as KunciPolos, baru)}
        />
      );
    }
    return (
      <EditorTeksPolos
        judul="Catatan Footer"
        petunjuk="Baris hak cipta dan keterangan legal di bagian paling bawah situs."
        nilai={String(nilaiSeksi('footerCatatan') ?? '')}
        onGanti={(v) => gantiSeksi('footerCatatan', v)}
      />
    );
  };

  return (
    <div className="space-y-6">
      <DeveloperNotes
        items={[
          'Draf tersimpan di perangkat dan masuk antrean sinkronisasi; periksa status untuk memastikan server menerimanya.',
          'Live Preview memakai draf aktif. Publikasi menunggu konfirmasi server; pembaruan realtime bergantung pada koneksi.',
          'Data Product Catalog di Operations dapat dipilih untuk Website.'
        ]}
      />
      {/* ================= STATUS KONTEN ================= */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 flex flex-col xl:flex-row xl:items-center gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5 text-emerald-700" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">Konten Situs Publik (Website CMS)</h2>
                <Badge tone={statusTayang.nada}>{statusTayang.label}</Badge>
                {belumTerbit && <Badge tone="blue">perubahan belum terbit</Badge>}
                {belumTersimpan && <Badge tone="amber">draf belum disimpan</Badge>}
              </div>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                {OBJEK_WEBSITE.length + BAGIAN_WEBSITE.length + POLOS_WEBSITE.length} kelompok konten · {seksiAktif} dari{' '}
                {BAGIAN_WEBSITE.length} seksi daftar tampil · terakhir disunting{' '}
                {new Date(draf.lastModifiedAt).toLocaleString('id-ID')} oleh {draf.lastModifiedBy ?? pengguna}
                {terbit?.lastPublishedAt ? ` · terbit ${new Date(terbit.lastPublishedAt).toLocaleString('id-ID')}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:ml-auto">
            <button
              type="button"
              onClick={simpan}
              disabled={!bolehUbah || !belumTersimpan || drafRemoteTerbaru || sedangPublikasi}
              className={`inline-flex items-center gap-1.5 ${tombolPrimer} disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <Save className="w-3.5 h-3.5" />
              Simpan Draf
            </button>
            <button
              type="button"
              onClick={sinkron}
              disabled={!bolehUbah || drafRemoteTerbaru || sedangPublikasi}
              className={`inline-flex items-center gap-1.5 ${tombolSekunder} disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sinkron dari Data Aplikasi
            </button>
            {terbit?.isPublished && belumTerbit && (
              <button
                type="button"
                onClick={() => void ubahTayang('terbit')}
                disabled={!bolehTerbit || drafRemoteTerbaru || sedangPublikasi}
                title={bolehTerbit ? undefined : 'Peran Anda tidak memiliki izin menerbitkan situs'}
                className={`inline-flex items-center gap-1.5 ${tombolPrimer} disabled:opacity-40 disabled:cursor-not-allowed`}
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Terbitkan
              </button>
            )}
            {terbit?.isPublished ? (
              <button
                type="button"
                onClick={() => void ubahTayang('tahan')}
                disabled={!bolehTerbit || sedangPublikasi}
                title={bolehTerbit ? undefined : 'Peran Anda tidak memiliki izin menahan tayang situs'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Tahan Situs
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void ubahTayang('terbit')}
                disabled={!bolehTerbit || drafRemoteTerbaru || sedangPublikasi}
                title={bolehTerbit ? undefined : 'Peran Anda tidak memiliki izin menerbitkan situs'}
                className={`inline-flex items-center gap-1.5 ${tombolPrimer} disabled:opacity-40 disabled:cursor-not-allowed`}
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Terbitkan
              </button>
            )}
            <button
              type="button"
              onClick={unduh}
              className={`inline-flex items-center gap-1.5 ${tombolSekunder}`}
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Snapshot JSON
            </button>
            <a
              href="/web/"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 ${tombolSekunder}`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Halaman /web
            </a>
          </div>
        </div>

        {!bolehTerbit && (
          <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <p className="text-xs text-slate-600">
              {bolehUbah
                ? `Peran ${peran} dapat menyunting draf, tetapi tidak memiliki izin menerbitkan situs.`
                : `Peran ${peran} hanya dapat melihat konten website. Hubungi administrator jika membutuhkan izin menyunting.`}
            </p>
          </div>
        )}

        {drafRemoteTerbaru && (
          <div className="px-5 py-2.5 border-t bg-blue-50 border-blue-100 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-blue-900">
              Draf website diperbarui oleh pengguna lain saat Anda memiliki suntingan lokal. Unduh draf lokal sebelum memuat versi terbaru; simpan dan terbitkan ditunda untuk mencegah penimpaan.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => unduhBerkas(drafRef.current, 'website-draf-lokal.json')}
                className="px-3 py-1 rounded-lg border border-blue-500 bg-white text-blue-700 text-xs font-semibold cursor-pointer"
              >
                Unduh Draf Lokal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm('Suntingan lokal yang belum disimpan akan diganti. Pastikan draf lokal sudah diunduh. Lanjutkan?')) return;
                  if (db.hasPendingWebsiteDraft()) {
                    setPesan({
                      nada: 'waspada',
                      teks: 'Draf masih dalam antrean sinkronisasi. Unduh draf lokal dan hubungi administrator; versi server belum dapat dimuat dengan aman.'
                    });
                    return;
                  }
                  tandaiTersimpan(sinkronkanProdukKatalog(db.getWebsiteDraft()));
                }}
                className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Muat Versi Terbaru
              </button>
            </div>
          </div>
        )}

        {pesan && (
          <div
            role={pesan.nada === 'waspada' ? 'alert' : 'status'}
            className={`px-5 py-2.5 border-t flex items-start gap-2 ${
              pesan.nada === 'ok' ? 'bg-emerald-50 border-emerald-100' : 'bg-amber-50 border-amber-100'
            }`}
          >
            {pesan.nada === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            )}
            <p className={`text-xs leading-relaxed ${pesan.nada === 'ok' ? 'text-emerald-900' : 'text-amber-900'}`}>{pesan.teks}</p>
          </div>
        )}
      </section>

      {/* ================= CAPAIAN KONTEN ================= */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Kelompok Konten" value={kunciRail.length} hint="Identitas, navigasi, seksi beranda, katalog, dan footer." />
        <Stat
          label="Seksi Daftar Tampil"
          value={`${seksiAktif} / ${BAGIAN_WEBSITE.length}`}
          tone="emerald"
          hint="Seksi yang dilihat pengunjung pada halaman beranda."
        />
        <Stat label="Butir Konten" value={totalButir} tone="blue" hint="Kartu konten hasil sinkronisasi register izin edar, sertifikat, pelanggan, kampanye, dan stok." />
        <Stat
          label="Terbit Terakhir"
          value={terbit?.lastPublishedAt ? formatTanggal(new Date(terbit.lastPublishedAt).toISOString()) : '-'}
          hint={`Status tayang: ${statusTayang.label}.`}
        />
      </div>

      {/* ================= RAIL + PANE ================= */}
      <div className="grid xl:grid-cols-[260px_1fr] gap-4 items-start">
        <nav className="bg-white border border-slate-200 rounded-2xl shadow-xs p-3 xl:sticky xl:top-4 max-h-[calc(100vh-6rem)] overflow-y-auto">
          {GRUP_RAIL.map((grup) => (
            <div key={grup.judul} className="mb-3 last:mb-0">
              <p className="text-2xs font-bold uppercase tracking-wider text-slate-400 px-2 py-1">{grup.judul}</p>
              <div className="space-y-0.5">
                {grup.kunci.map((k) => {
                  const Ikon = IKON_RAIL[k];
                  const aktif = kunci === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setKunci(k);
                        setMode('sunting');
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                        aktif ? 'bg-slate-700 text-white' : 'text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {Ikon && <Ikon className={`w-3.5 h-3.5 shrink-0 ${aktif ? 'text-white' : 'text-slate-500'}`} />}
                      <span className="text-xs font-semibold truncate flex-1">{LABEL_RAIL[k]}</span>
                      <span
                        className={`text-2xs font-mono shrink-0 ${aktif ? 'text-slate-200' : 'text-slate-400'}`}
                      >
                        {jumlahButir(draf, k)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {([
              { id: 'sunting', label: 'Editor', ikon: Pencil },
              { id: 'pratinjau', label: 'Live Preview', ikon: Eye },
              { id: 'pesanan', label: 'Modul E-Commerce', ikon: ShoppingBag },
              { id: 'jejak', label: 'trails', ikon: History }
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMode(t.id)}
                className={`inline-flex items-center gap-1.5 ${chipFilter(mode === t.id)}`}
              >
                <t.ikon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            ))}

            {mode === 'pratinjau' && (
              <div className="ml-auto flex items-center gap-1 bg-white border border-slate-300 rounded-xl p-1">
                {(Object.keys(PERANGKAT) as (keyof typeof PERANGKAT)[]).map((p) => {
                  const Ikon = PERANGKAT[p].ikon;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPerangkat(p)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        perangkat === p ? 'bg-slate-700 text-white' : 'text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <Ikon className="w-3.5 h-3.5" />
                      {PERANGKAT[p].label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {mode === 'sunting' && (
            <fieldset disabled={!bolehUbah} className="min-w-0 space-y-3">
              {renderEditor()}
              {belumTersimpan && (
                <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
                  Ada suntingan yang belum disimpan. Simpan draf untuk mencatatnya pada jejak audit, lalu Terbitkan untuk
                  menayangkannya di /web.
                </p>
              )}
            </fieldset>
          )}

          {mode === 'pratinjau' && (
            <div className="bg-slate-100 border border-slate-200 rounded-2xl p-3 overflow-x-auto">
              <iframe
                ref={iframeRef}
                title="Pratinjau situs publik"
                src="/web/?pratinjau=1"
                onLoad={() => {
                  iframeSiap.current = true;
                  iframeRef.current?.contentWindow?.postMessage(
                    { type: 'ams-website-pratinjau', konfigurasi: draf },
                    window.location.origin
                  );
                }}
                className="bg-white border border-slate-200 rounded-xl h-[70vh] mx-auto"
                style={{ width: perangkat === 'desktop' ? '100%' : `${PERANGKAT[perangkat].lebar}px`, minWidth: '320px' }}
              />
              <p className="text-2xs text-slate-500 mt-2">
                Pratinjau memakai draf yang belum disimpan. Konten yang dilihat pengunjung adalah snapshot hasil Terbitkan.
              </p>
            </div>
          )}

          {mode === 'pesanan' && (
            <EcommerceDashboard
              bolehUbah={bolehUbah}
              onBukaPengaturan={() => {
                setKunci('ecommerce');
                setMode('sunting');
              }}
            />
          )}

          {mode === 'jejak' && (
            <Panel
              judul="Jejak Audit Konten Situs"
              keterangan="Penyimpanan draf, sinkronisasi data, penerbitan, dan penahanan tercatat dengan pengguna, peran, nilai lama, dan nilai baru sesuai CDAKB Permenkes 4/2014 & ISO 13485:2016 klausul 4.2.4."
              aksi={<Badge tone={jejak.length ? 'emerald' : 'slate'}>{jejak.length} entri terakhir</Badge>}
            >
              {jejak.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Belum ada aktivitas konten situs pada perangkat ini. Simpan draf untuk membuat entri pertama.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 -mx-2">
                  {jejak.map((log) => (
                    <div key={log.id} className="px-5 py-3">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-xs font-bold text-slate-900">{log.aktivitas}</span>
                        <span className="text-2xs font-mono text-slate-500">{log.waktu}</span>
                        <span className="ml-auto text-2xs font-mono text-slate-500">{log.nomorReferensi}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {log.pengguna} · {log.peran} · {log.statusIntegritas}
                      </p>
                      {log.perubahan && log.perubahan.length > 0 && (
                        <div className="mt-2 rounded-lg border border-slate-200 overflow-hidden">
                          <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] bg-slate-50 text-2xs font-bold uppercase tracking-wider text-slate-500">
                            <span className="px-2 py-1.5">Kolom</span>
                            <span className="px-2 py-1.5">Nilai Lama</span>
                            <span className="px-2 py-1.5">Nilai Baru</span>
                          </div>
                          {log.perubahan.slice(0, 8).map((p, i) => (
                            <div key={`${p.kolom}-${i}`} className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] text-xs border-t border-slate-100">
                              <span className="px-2 py-1.5 font-mono text-slate-700 break-all">{p.kolom}</span>
                              <span className="px-2 py-1.5 text-rose-700 break-all">{p.nilaiLama}</span>
                              <span className="px-2 py-1.5 text-emerald-800 break-all">{p.nilaiBaru}</span>
                            </div>
                          ))}
                          {log.perubahan.length > 8 && (
                            <p className="px-2 py-1.5 text-2xs text-slate-500 border-t border-slate-100">
                              +{log.perubahan.length - 8} perubahan lain pada entri ini
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
