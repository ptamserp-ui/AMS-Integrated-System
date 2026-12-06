import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Check,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Filter,
  Handshake,
  LayoutGrid,
  List,
  Microscope,
  Minus,
  PackageCheck,
  Plus,
  ScanLine,
  Scissors,
  Search,
  Shield,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Stethoscope,
  ThermometerSnowflake,
  Trash2,
  X
} from 'lucide-react';
import { HalamanWebsite, KonfigurasiSitus, ProdukWebsite, VarianSkuProduk } from '../../../../types';
import {
  cocokKategoriProduk,
  ecommerceEfektif,
  fotoProdukSitus,
  hargaProdukEcommerce,
  punyaDataOperasionalLokal,
  selesaikanGambar,
  slugifyWebsite,
  TAUTAN_DAFTAR_HARGA_RUJUKAN,
  TAUTAN_KATALOG_PDF_RUJUKAN
} from '../../../../utils/websitePrimitives';
import { beratPengirimanItem, cocokPencarianProduk, hargaJualItem, hargaJualProduk, paginasiKatalog, terapkanReferensiHargaTerjemahan, terapkanVarianProduk } from '../../../../utils/productCatalogPrimitives';
import { formatRupiah } from '../../../../utils/payroll';
import { translateWebsiteUi, useWebsiteLanguage } from './WebsiteLanguage';
import { muatKatalogToko } from '../../../../services/commerceCatalog';
import { CommerceCartPanel, useCommerceCart } from './CommerceCartPanel';

export interface ItemRfqPublik {
  produkId: string;
  nama: string;
  tipeModel: string;
  kategori: string;
  nomorIzinEdar: string;
  produsen: string;
  satuan: string;
  jumlah: number;
  hargaTayang?: string;
  referensiHarga?: string;
  kodeSKU?: string;
  varianId?: string;
}

export interface PropsKatalogProduk {
  cfg: KonfigurasiSitus;
  cfgAsli?: KonfigurasiSitus;
  pratinjau?: boolean;
  ke: (halaman: HalamanWebsite, kategoriKey?: string) => void;
  /** Jumlah kartu produk maksimal (dibatasi di beranda, penuh di halaman Produk). */
  batasProduk?: number;
  /** Filter kategori aktif dari navigasi mega-menu, kartu solusi, atau parameter URL. */
  kategoriAktif?: string;
  /** Kata kunci awal dari parameter URL. */
  kataKunciAwal?: string;
  /** Sinkronkan perubahan kategori ke router situs publik. */
  onPilihKategori?: (kategori?: string) => void;
  /** Keranjang permintaan penawaran (RFQ) lintas halaman. */
  daftarRfq?: ItemRfqPublik[];
  onTambahRfq?: (produk: ProdukWebsite, jumlah?: number) => void;
  onUbahJumlahRfq?: (produkId: string, jumlah: number) => void;
  onHapusRfq?: (produkId: string) => void;
  onAjukanPenawaranLangsung?: (produk: ProdukWebsite, jumlah?: number) => void;
  cart?: ReturnType<typeof useCommerceCart>;
  onOpenCartDrawer?: (step?: 'cart' | 'checkout') => void;
}

type FilterKetersediaan = 'semua' | 'stok_tersedia' | 'nie_aktif' | 'harga_tercantum';
type UrutanProduk = 'unggulan' | 'stok_terbanyak' | 'nama_az' | 'merek_az' | 'harga_naik' | 'harga_turun';
type ModeTampilan = 'grid' | 'tabel';

const WADAH = 'mx-auto w-full max-w-[1440px] px-4 sm:px-6';
const PRODUK_PER_HALAMAN = 12;

function adalahUrlEksternal(tautan?: string): boolean {
  return Boolean(tautan && /^https?:\/\//i.test(tautan.trim()));
}

function adalahNieTerdaftar(nomor?: string): boolean {
  return Boolean(nomor && nomor.trim() !== '' && nomor.trim() !== '-');
}

function punyaHargaNominal(harga?: string): boolean {
  return Boolean(harga && /rp\s*[\d.]+/i.test(harga));
}

function ikonKategoriAlkes(kategori: string) {
  const k = kategori.toLowerCase();
  if (k.includes('lab') || k.includes('vitro') || k.includes('diagnostik')) {
    return <Microscope className="w-7 h-7 text-[var(--brand)]" />;
  }
  if (k.includes('instrument') || k.includes('bedah')) {
    return <Scissors className="w-7 h-7 text-[var(--brand)]" />;
  }
  if (k.includes('vaccine') || k.includes('cooler') || k.includes('cold')) {
    return <ThermometerSnowflake className="w-7 h-7 text-[var(--brand)]" />;
  }
  if (k.includes('protective') || k.includes('apd')) {
    return <Shield className="w-7 h-7 text-[var(--brand)]" />;
  }
  if (k.includes('x-ray') || k.includes('radiasi')) {
    return <ScanLine className="w-7 h-7 text-[var(--brand)]" />;
  }
  if (k.includes('vet')) {
    return <Stethoscope className="w-7 h-7 text-[var(--brand)]" />;
  }
  if (k.includes('disposable') || k.includes('steril')) {
    return <PackageCheck className="w-7 h-7 text-[var(--brand)]" />;
  }
  return <Activity className="w-7 h-7 text-[var(--brand)]" />;
}

/**
 * Perkaya daftar produk situs secara real-time dengan status stok gudang FEFO, recall, izin edar,
 * serta skema/kontrak harga terkini dari modul operasional, tanpa mengabaikan visibilitas CMS Website.
 */
function useProdukKatalogPublik(
  cfg: KonfigurasiSitus,
  cfgAsli: KonfigurasiSitus,
  bahasa: 'id' | 'en',
  pratinjau: boolean
): { produk: ProdukWebsite[]; galatToko: boolean; proyeksiToko: boolean } {
  const [produkOverride, setProdukOverride] = useState<ProdukWebsite[] | null>(null);
  const [produkToko, setProdukToko] = useState<ProdukWebsite[] | null>(null);
  const [galatToko, setGalatToko] = useState(false);

  useEffect(() => {
    if (pratinjau) return;
    const controller = new AbortController();
    setProdukToko(null);
    setGalatToko(false);
    void muatKatalogToko(cfgAsli, controller.signal).then((produk) => {
      if (!controller.signal.aborted) setProdukToko(produk);
    }).catch(() => {
      if (!controller.signal.aborted) setGalatToko(true);
    });
    return () => controller.abort();
  }, [cfgAsli, pratinjau]);

  useEffect(() => {
    let aktif = true;
    let lepas: (() => void) | undefined;

    const muatOperasional = async () => {
      const [{ db, KOLEKSI_OPERASIONAL_SITUS }, { selaraskanKontenOperasional }] = await Promise.all([
        import('../../../../services/pocketbase'),
        import('../../../../utils/website')
      ]);
      if (!aktif) return;
      const hitung = () => {
        const terselaraskan = selaraskanKontenOperasional(cfgAsli, db.getSumberOperasionalWebsite());
        setProdukOverride(
          terapkanReferensiHargaTerjemahan(terselaraskan.produk.item, cfg.produk.item, bahasa).filter(
            (produk) => produk.isActive
          )
        );
      };
      hitung();
      if (!lepas) {
        lepas = db.subscribeKoleksi(KOLEKSI_OPERASIONAL_SITUS, hitung);
      }
    };

    if (punyaDataOperasionalLokal()) {
      void muatOperasional();
    }
    const padaOperasional = () => {
      void muatOperasional();
    };
    window.addEventListener('ams:db-collection-updated', padaOperasional);
    return () => {
      aktif = false;
      lepas?.();
      window.removeEventListener('ams:db-collection-updated', padaOperasional);
    };
  }, [cfg, cfgAsli, bahasa]);

  return useMemo(() => ({
    produk: produkToko
      ? terapkanReferensiHargaTerjemahan(produkToko, cfg.produk.item, bahasa)
      : produkOverride ?? terapkanReferensiHargaTerjemahan(cfgAsli.produk.item, cfg.produk.item, bahasa).filter(
          (produk) => produk.isActive
        ),
    galatToko,
    proyeksiToko: produkToko !== null
  }), [cfg, cfgAsli, bahasa, produkOverride, produkToko, galatToko]);
}

function cariLogoMerek(cfg: KonfigurasiSitus, produsen: string): string | undefined {
  const target = produsen.trim().toLowerCase();
  if (!target) return undefined;
  const cocok = cfg.merek.item.find((m) => {
    const namaMerek = m.nama.trim().toLowerCase();
    return target === namaMerek || target.includes(namaMerek) || namaMerek.includes(target);
  });
  return selesaikanGambar(cocok?.imageUrl);
}

function VisualProduk({
  produk,
  cfg,
  kelasWadah = 'aspect-square'
}: {
  produk: ProdukWebsite;
  cfg: KonfigurasiSitus;
  kelasWadah?: string;
}) {
  const [gagalFoto, setGagalFoto] = useState(false);
  const [gagalLogo, setGagalLogo] = useState(false);
  const fotoUrl = selesaikanGambar(fotoProdukSitus(produk)[0]);
  const logoMerekUrl = useMemo(() => cariLogoMerek(cfg, produk.produsen), [cfg, produk.produsen]);

  if (fotoUrl && !gagalFoto) {
    return (
      <div className={`relative w-full ${kelasWadah} bg-white border-b border-slate-100 overflow-hidden`}>
        <img
          src={fotoUrl}
          alt={produk.nama}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setGagalFoto(true)}
          className="w-full h-full object-contain p-3"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${kelasWadah} bg-slate-50/90 border-b border-slate-100 px-5 py-4 flex flex-col justify-between overflow-hidden`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-2xs font-mono text-slate-400 uppercase tracking-wider truncate">
          {produk.kategoriRegulasi || produk.kategori}
        </span>
        {produk.kelasRisiko && produk.kelasRisiko !== '-' && (
          <span className="text-2xs font-mono font-semibold text-slate-500 shrink-0">
            {produk.kelasRisiko}
          </span>
        )}
      </div>

      <div className="my-auto flex flex-col items-center justify-center text-center py-2">
        {logoMerekUrl && !gagalLogo ? (
          <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-2.5 shadow-2xs">
            <img
              src={logoMerekUrl}
              alt={produk.produsen}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setGagalLogo(true)}
              className="h-9 w-auto max-w-[140px] object-contain"
            />
          </div>
        ) : (
          <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center shadow-2xs">
            {ikonKategoriAlkes(produk.kategori)}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-2xs text-slate-500">
        <span className="font-semibold text-slate-600 truncate">{produk.produsen}</span>
        {produk.tipeModel && produk.tipeModel !== 'Tipe sesuai katalog merek' && (
          <span className="font-mono text-slate-500 truncate max-w-[55%] text-right">
            {produk.tipeModel}
          </span>
        )}
      </div>
    </div>
  );
}

export function SeksiProdukPublik({
  cfg,
  cfgAsli = cfg,
  pratinjau = false,
  ke,
  batasProduk,
  kategoriAktif,
  kataKunciAwal = '',
  onPilihKategori,
  daftarRfq = [],
  onTambahRfq,
  onUbahJumlahRfq,
  onHapusRfq,
  onAjukanPenawaranLangsung,
  cart: cartProp,
  onOpenCartDrawer
}: PropsKatalogProduk) {
  const bahasa = useWebsiteLanguage();
  const t = (text: string) => translateWebsiteUi(text, bahasa);
  const ecommerceAktif = ecommerceEfektif(cfg).aktif;
  const { produk: semua, galatToko, proyeksiToko } = useProdukKatalogPublik(cfg, cfgAsli, bahasa, pratinjau);
  const [cartPernahTampil, setCartPernahTampil] = useState(false);
  const tampilkanCart = ecommerceAktif || proyeksiToko || galatToko || cartPernahTampil;
  const localCart = useCommerceCart(!cartProp && tampilkanCart);
  const cart = cartProp ?? localCart;
  useEffect(() => {
    if (proyeksiToko || galatToko) setCartPernahTampil(true);
  }, [proyeksiToko, galatToko]);
  const modeRingkas = typeof batasProduk === 'number';

  const kategoriTersedia = useMemo(() => {
    const grupUnik = Array.from(new Set(semua.flatMap((p) => [p.kategori, ...(p.peruntukan ?? [])]).filter(Boolean)));
    return grupUnik.map((label) => ({
      label,
      jumlah: semua.filter((p) => cocokKategoriProduk(p, label)).length
    }));
  }, [semua]);

  const resolusiKategoriAwal = (kunci?: string): string => {
    if (!kunci || kunci === 'Semua') return 'Semua';
    const cocokGrup = kategoriTersedia.find(
      (k) =>
        k.label.toLowerCase() === kunci.trim().toLowerCase() ||
        slugifyWebsite(k.label) === slugifyWebsite(kunci)
    );
    return cocokGrup ? cocokGrup.label : kunci;
  };

  const [kategori, setKategori] = useState<string>(() => resolusiKategoriAwal(kategoriAktif));
  const [kataKunci, setKataKunci] = useState(kataKunciAwal);
  const [merekFilter, setMerekFilter] = useState<string>('Semua');
  const [ketersediaanFilter, setKetersediaanFilter] = useState<FilterKetersediaan>('semua');
  const [urutan, setUrutan] = useState<UrutanProduk>('unggulan');
  const [hargaMinimum, setHargaMinimum] = useState('');
  const [hargaMaksimum, setHargaMaksimum] = useState('');
  const [modeTampilan, setModeTampilan] = useState<ModeTampilan>('grid');
  const [halaman, setHalaman] = useState(1);
  const [produkDetail, setProdukDetail] = useState<ProdukWebsite | null>(null);
  const [panelRfqTerbuka, setPanelRfqTerbuka] = useState(false);

  useEffect(() => {
    setKategori(resolusiKategoriAwal(kategoriAktif));
  }, [kategoriAktif, semua.length]);

  useEffect(() => {
    if (kataKunciAwal) setKataKunci(kataKunciAwal);
  }, [kataKunciAwal]);

  useEffect(() => {
    setHalaman(1);
  }, [kategori, kataKunci, merekFilter, ketersediaanFilter, urutan, hargaMinimum, hargaMaksimum]);

  const daftarMerek = useMemo(
    () => Array.from(new Set(semua.map((p) => p.produsen).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'id')),
    [semua]
  );

  const statistikKatalog = useMemo(() => {
    const siapKirim = semua.filter((p) => typeof p.stokTersedia === 'number' && p.stokTersedia > 0).length;
    const nieAktif = semua.filter((p) => adalahNieTerdaftar(p.nomorIzinEdar) && p.statusIzinEdar === 'Aktif').length;
    return {
      totalProduk: semua.length,
      totalGrup: kategoriTersedia.length,
      totalMerek: daftarMerek.length,
      siapKirim,
      nieAktif
    };
  }, [semua, kategoriTersedia.length, daftarMerek.length]);

  const pilihKategori = (baru: string) => {
    setKategori(baru);
    if (!modeRingkas && onPilihKategori) {
      onPilihKategori(baru === 'Semua' ? undefined : baru);
    }
  };

  const resetSemuaFilter = () => {
    setKategori('Semua');
    setKataKunci('');
    setMerekFilter('Semua');
    setKetersediaanFilter('semua');
    setUrutan('unggulan');
    setHargaMinimum('');
    setHargaMaksimum('');
    if (!modeRingkas && onPilihKategori) {
      onPilihKategori(undefined);
    }
  };

  const hasilFilter = useMemo(() => {
    const tersaring = semua.filter((p) => {
      if (kategori !== 'Semua' && !cocokKategoriProduk(p, kategori)) return false;
      if (!modeRingkas && merekFilter !== 'Semua' && p.produsen !== merekFilter) return false;

      if (!modeRingkas) {
        if (ketersediaanFilter === 'stok_tersedia' && !(typeof p.stokTersedia === 'number' && p.stokTersedia > 0)) {
          return false;
        }
        if (ketersediaanFilter === 'nie_aktif' && !(adalahNieTerdaftar(p.nomorIzinEdar) && p.statusIzinEdar === 'Aktif')) {
          return false;
        }
        if (ketersediaanFilter === 'harga_tercantum' && !punyaHargaNominal(p.hargaTayang)) {
          return false;
        }
        if (hargaMinimum || hargaMaksimum) {
          const min = hargaMinimum ? Number(hargaMinimum) : 0;
          const max = hargaMaksimum ? Number(hargaMaksimum) : Number.MAX_SAFE_INTEGER;
          if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 0 || max < min ||
              !hargaJualProduk(p).some((harga) => harga >= min && harga <= max)) return false;
        }
      }

      if (!cocokPencarianProduk(p, kataKunci)) return false;

      return true;
    });

    if (modeRingkas || urutan === 'unggulan') return tersaring;

    const salinan = [...tersaring];
    if (urutan === 'stok_terbanyak') {
      salinan.sort((a, b) => (b.stokTersedia ?? -1) - (a.stokTersedia ?? -1) || a.nama.localeCompare(b.nama, 'id'));
    } else if (urutan === 'nama_az') {
      salinan.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    } else if (urutan === 'merek_az') {
      salinan.sort((a, b) => a.produsen.localeCompare(b.produsen, 'id') || a.nama.localeCompare(b.nama, 'id'));
    } else if (urutan === 'harga_naik' || urutan === 'harga_turun') {
      salinan.sort((a, b) => {
        const hargaA = hargaJualProduk(a);
        const hargaB = hargaJualProduk(b);
        if (!hargaA.length || !hargaB.length) return Number(!hargaA.length) - Number(!hargaB.length);
        const beda = Math.min(...hargaA) - Math.min(...hargaB);
        return (urutan === 'harga_naik' ? beda : -beda) || a.nama.localeCompare(b.nama, 'id');
      });
    }
    return salinan;
  }, [semua, kategori, merekFilter, ketersediaanFilter, kataKunci, urutan, modeRingkas, hargaMinimum, hargaMaksimum]);

  const halamanKatalog = useMemo(
    () => paginasiKatalog(hasilFilter, halaman, PRODUK_PER_HALAMAN),
    [hasilFilter, halaman]
  );
  const daftarTampil = modeRingkas ? hasilFilter.slice(0, batasProduk) : halamanKatalog.items;

  const petaRfq = useMemo(
    () => new Map(daftarRfq.map((item) => [item.produkId, item])),
    [daftarRfq]
  );

  const totalUnitRfq = useMemo(
    () => daftarRfq.reduce((acc, item) => acc + item.jumlah, 0),
    [daftarRfq]
  );

  const adaFilterAktif =
    kategori !== 'Semua' ||
    kataKunci.trim() !== '' ||
    merekFilter !== 'Semua' ||
    ketersediaanFilter !== 'semua' ||
    hargaMinimum !== '' || hargaMaksimum !== '';
  const rentangHargaTidakValid = (hargaMinimum !== '' || hargaMaksimum !== '') &&
    (!Number.isSafeInteger(hargaMinimum ? Number(hargaMinimum) : 0) ||
      !Number.isSafeInteger(hargaMaksimum ? Number(hargaMaksimum) : Number.MAX_SAFE_INTEGER) ||
      Number(hargaMinimum || 0) < 0 ||
      Number(hargaMaksimum || Number.MAX_SAFE_INTEGER) < Number(hargaMinimum || 0));

  if (!cfg.produk.isActive || (semua.length === 0 && !tampilkanCart)) return null;

  const tanganiTambahRfq = (produk: ProdukWebsite, jumlah = 1) => {
    if (ecommerceAktif) {
      if ((produk.varianSku?.length ?? 0) > 1 && !produk.varianId) {
        setProdukDetail(produk);
        return;
      }
      const variantId = produk.varianId ?? produk.varianSku?.[0]?.id ?? '';
      cart.tambah(produk.id.split('::')[0], variantId, Math.max(1, jumlah));
      return;
    }
    if ((produk.varianSku?.length ?? 0) > 0 && !produk.varianId) {
      setProdukDetail(produk);
      return;
    }
    if (onTambahRfq) {
      onTambahRfq(produk, jumlah);
    } else {
      ke('kontak');
    }
  };

  const tanganiPenawaranLangsung = (produk: ProdukWebsite, jumlah = 1) => {
    if (ecommerceAktif) {
      if ((produk.varianSku?.length ?? 0) > 1 && !produk.varianId) {
        setProdukDetail(produk);
        return;
      }
      const variantId = produk.varianId ?? produk.varianSku?.[0]?.id ?? '';
      cart.tambah(produk.id.split('::')[0], variantId, Math.max(1, jumlah));
      onOpenCartDrawer?.('checkout');
      return;
    }
    if (onAjukanPenawaranLangsung) {
      onAjukanPenawaranLangsung(produk, jumlah);
    } else {
      if (onTambahRfq) onTambahRfq(produk, jumlah);
      ke('kontak');
    }
  };

  const jumlahDiKeranjang = (produkId: string) =>
    cart.items.filter((i) => i.productId === produkId).reduce((s, i) => s + i.quantity, 0);

  return (
    <section className="bg-slate-50 border-b border-slate-200" id="katalog-produk-publik">
      <div className={`${WADAH} py-12`}>
        {galatToko && (
          <p role="alert" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            {t('Katalog toko tidak tersedia. Katalog permintaan penawaran tetap ditampilkan; harga dan stok perlu dikonfirmasi.')}
          </p>
        )}
        {proyeksiToko && (
          <p className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
            {t('Stok katalog berasal dari publikasi CMS dan dapat berubah; konfirmasi kepada tim penjualan.')}
          </p>
        )}
        {tampilkanCart && <CommerceCartPanel products={semua} cart={cart} onOpenDrawer={() => onOpenCartDrawer?.('cart')} />}
        {/* Kepala Seksi */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-3xl">
            {cfg.produk.kepala.eyebrow && (
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--brand)]">
                {cfg.produk.kepala.eyebrow}
              </p>
            )}
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 leading-tight">
              {cfg.produk.kepala.judul}
            </h2>
            {cfg.produk.kepala.subjudul && (
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                {cfg.produk.kepala.subjudul}
              </p>
            )}
          </div>

          {modeRingkas ? (
            <button
              type="button"
              onClick={() => ke('produk', kategori === 'Semua' ? undefined : kategori)}
              className="inline-flex items-center gap-2 whitespace-nowrap px-4 py-2 rounded-full bg-white text-slate-800 hover:bg-slate-100 border border-slate-300 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
            >
              {t('Telusuri Seluruh Katalog')} ({semua.length})
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <a
                href={TAUTAN_KATALOG_PDF_RUJUKAN}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 rounded-full bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--brand)]" />
                {t('Unduh Katalog PDF')}
              </a>
              <a
                href={TAUTAN_DAFTAR_HARGA_RUJUKAN}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 rounded-full bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[var(--brand)]" />
                {t('Price List Resmi')}
              </a>
            </div>
          )}
        </div>

        {/* Ringkasan Katalog Penuh (Hanya pada Halaman Produk) */}
        {!modeRingkas && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
              <p className="text-2xs font-bold uppercase tracking-wider text-slate-500">{t('Total Alat Kesehatan')}</p>
              <p className="text-xl font-bold text-slate-900 mt-0.5 tabular-nums">{statistikKatalog.totalProduk}</p>
              <p className="text-2xs text-slate-500 mt-0.5">{t('Unit elektromedik, instrumen & BMHP')}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
              <p className="text-2xs font-bold uppercase tracking-wider text-slate-500">{t('Grup Katalog')}</p>
              <p className="text-xl font-bold text-[var(--brand)] mt-0.5 tabular-nums">{statistikKatalog.totalGrup}</p>
              <p className="text-2xs text-slate-500 mt-0.5">{t('Dari Disposable hingga X-Ray System')}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
              <p className="text-2xs font-bold uppercase tracking-wider text-slate-500">{t('Merek & Prinsipal')}</p>
              <p className="text-xl font-bold text-slate-900 mt-0.5 tabular-nums">{statistikKatalog.totalMerek}</p>
              <p className="text-2xs text-slate-500 mt-0.5">{t('Merek dagang sendiri & agen resmi')}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
              <p className="text-2xs font-bold uppercase tracking-wider text-slate-500">{t('Stok Siap Kirim (FEFO)')}</p>
              <p className="text-xl font-bold text-emerald-700 mt-0.5 tabular-nums">{statistikKatalog.siapKirim}</p>
              <p className="text-2xs text-slate-500 mt-0.5">{t('Tersedia di gudang distribusi CDAKB')}</p>
            </div>
          </div>
        )}

        {/* Panel Pencarian & Filter Katalog */}
        <div className={`mt-6 ${modeRingkas ? '' : 'bg-white border border-slate-200 rounded-2xl p-4 sm:p-5'}`}>
          {!modeRingkas && (
            <div className="grid lg:grid-cols-[1fr_auto] gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={kataKunci}
                  onChange={(e) => setKataKunci(e.target.value)}
                  placeholder={t('Cari nama alat kesehatan, SKU, tipe/model, merek, nomor izin edar, atau spesifikasi…')}
                  aria-label={t('Cari alat kesehatan')}
                  className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-[var(--brand)] focus:border-[var(--brand)] outline-none"
                />
                {kataKunci && (
                  <button
                    type="button"
                    onClick={() => setKataKunci('')}
                    aria-label={t('Bersihkan kata kunci')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-700">
                  <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <select
                    value={merekFilter}
                    onChange={(e) => setMerekFilter(e.target.value)}
                    aria-label={t('Filter merek atau prinsipal')}
                    className="bg-transparent font-semibold text-slate-800 outline-none cursor-pointer"
                  >
                    <option value="Semua">{t('Semua Merek')} ({daftarMerek.length})</option>
                    {daftarMerek.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-700">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <select
                    value={ketersediaanFilter}
                    onChange={(e) => setKetersediaanFilter(e.target.value as FilterKetersediaan)}
                    aria-label={t('Filter status ketersediaan')}
                    className="bg-transparent font-semibold text-slate-800 outline-none cursor-pointer"
                  >
                    <option value="semua">{t('Semua Status')}</option>
                    <option value="stok_tersedia">{t('Stok Gudang Tersedia')}</option>
                    <option value="nie_aktif">{t('NIE Kemenkes Aktif')}</option>
                    <option value="harga_tercantum">{t('Harga Katalog Tercantum')}</option>
                  </select>
                </label>

                <label className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-700">
                  <span className="text-slate-400">{t('Urut')}:</span>
                  <select
                    value={urutan}
                    onChange={(e) => setUrutan(e.target.value as UrutanProduk)}
                    aria-label={t('Urutkan produk')}
                    className="bg-transparent font-semibold text-slate-800 outline-none cursor-pointer"
                  >
                    <option value="unggulan">{t('Urutan Katalog')}</option>
                    <option value="stok_terbanyak">{t('Stok Siap Kirim')}</option>
                    <option value="nama_az">{t('Nama Produk (A–Z)')}</option>
                    <option value="merek_az">{t('Merek / Prinsipal')}</option>
                    <option value="harga_naik">{t('Harga jual terendah')}</option>
                    <option value="harga_turun">{t('Harga jual tertinggi')}</option>
                  </select>
                </label>

                <div
                  className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-50 p-0.5"
                  role="group"
                  aria-label={t('Mode tampilan katalog')}
                >
                  <button
                    type="button"
                    onClick={() => setModeTampilan('grid')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      modeTampilan === 'grid' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    {t('Kartu')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setModeTampilan('tabel')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      modeTampilan === 'tabel' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    {t('Tabel')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {!modeRingkas && (
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="text-xs font-semibold text-slate-700">
                {t('Harga jual minimum (Rp)')}
                <input type="number" min="0" step="1" value={hargaMinimum}
                  onChange={(event) => setHargaMinimum(event.currentTarget.value)}
                  className="mt-1 block w-40 rounded-lg border border-slate-300 px-2 py-1.5" />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                {t('Harga jual maksimum (Rp)')}
                <input type="number" min="0" step="1" value={hargaMaksimum}
                  onChange={(event) => setHargaMaksimum(event.currentTarget.value)}
                  className="mt-1 block w-40 rounded-lg border border-slate-300 px-2 py-1.5" />
              </label>
              <p className="text-xs text-slate-500">{t('Hanya harga jual yang diverifikasi; harga referensi tidak digunakan.')}</p>
              {rentangHargaTidakValid && (
                <p role="alert" className="text-xs text-rose-700">{t('Rentang harga harus berupa bilangan bulat yang valid.')}</p>
              )}
            </div>
          )}

          {/* Baris Grup Katalog */}
          <div className={`flex flex-wrap items-center gap-2 ${modeRingkas ? '' : 'mt-4 pt-3.5 border-t border-slate-100'}`}>
            <button
              type="button"
              onClick={() => pilihKategori('Semua')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                kategori === 'Semua'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {t('Semua Grup')}
              <span className={`tabular-nums text-2xs ${kategori === 'Semua' ? 'text-slate-300' : 'text-slate-400'}`}>
                ({semua.length})
              </span>
            </button>
            {kategoriTersedia.map((k) => {
              const aktif = cocokKategoriProduk({ kategori: k.label }, kategori) && kategori !== 'Semua';
              return (
                <button
                  key={k.label}
                  type="button"
                  onClick={() => pilihKategori(k.label)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    aktif
                      ? 'bg-[var(--brand)] text-white border-[var(--brand)]'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {k.label}
                  <span className={`tabular-nums text-2xs ${aktif ? 'text-white' : 'text-slate-400'}`}>
                    ({k.jumlah})
                  </span>
                </button>
              );
            })}
          </div>

          {!modeRingkas && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <p className="tabular-nums">
                {t('Menampilkan')} <strong className="text-slate-800">{hasilFilter.length ? halamanKatalog.awal + 1 : 0}–{halamanKatalog.awal + daftarTampil.length}</strong> {t('dari')}{' '}
                <strong className="text-slate-800">{hasilFilter.length}</strong> {t('hasil')}
                {kategori !== 'Semua' ? ` ${t('pada grup')} "${kategori}"` : ''}
              </p>
              {adaFilterAktif && (
                <button
                  type="button"
                  onClick={resetSemuaFilter}
                  className="text-xs font-semibold text-[var(--brand)] hover:text-[var(--brand)] cursor-pointer"
                >
                  {t('Atur ulang filter')}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Kondisi Kosong */}
        {daftarTampil.length === 0 ? (
          <div className="mt-6 bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <p className="text-sm font-bold text-slate-900">{t('Tidak ada produk yang cocok dengan pencarian Anda')}</p>
            <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto leading-relaxed">
              {t('Coba ubah kata kunci, pilih grup katalog lain, atau kirimkan spesifikasi kebutuhan instansi Anda secara langsung kepada tim penjualan REMEDI.')}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={resetSemuaFilter}
                className="px-4 py-2 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {t('Tampilkan Semua Produk')}
              </button>
              <button
                type="button"
                onClick={() => ke('kontak')}
                className="px-4 py-2 rounded-full bg-[var(--brand)] hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)] text-xs font-semibold text-white cursor-pointer"
              >
                {t('Konsultasikan Kebutuhan Khusus')}
              </button>
            </div>
          </div>
        ) : !modeRingkas && modeTampilan === 'tabel' ? (
          /* Mode Tabel Spesifikasi Pengadaan B2B */
          <div className="mt-6 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-2xs font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">{t('Alat Kesehatan & Model')}</th>
                    <th className="py-3 px-4">{t('Grup & Klasifikasi')}</th>
                    <th className="py-3 px-4">{t('Merek / Asal')}</th>
                    <th className="py-3 px-4">{t('Registrasi Kemenkes RI')}</th>
                    <th className="py-3 px-4">{t('Ketersediaan & Zona')}</th>
                    <th className="py-3 px-4">{t('Harga & Referensi')}</th>
                    <th className="py-3 px-4 text-right">{t('Aksi')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {daftarTampil.map((p) => {
                    const diRfq = petaRfq.get(p.id);
                    const nieAda = adalahNieTerdaftar(p.nomorIzinEdar);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 align-top max-w-[260px]">
                          <button
                            type="button"
                            onClick={() => setProdukDetail(p)}
                            className="text-left font-bold text-slate-900 hover:text-[var(--brand)] leading-snug cursor-pointer"
                          >
                            {p.nama}
                          </button>
                          <p className="text-2xs font-mono text-slate-500 mt-0.5">{p.tipeModel}</p>
                        </td>
                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          <p className="font-semibold text-[var(--brand)]">{p.kategori}</p>
                          <p className="text-2xs text-slate-500 mt-0.5">
                            {p.kategoriRegulasi ? `${p.kategoriRegulasi}` : t('Lini Katalog REMEDI')}
                            {p.kelasRisiko && p.kelasRisiko !== '-' ? ` · ${p.kelasRisiko}` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <p className="font-semibold text-slate-800">{p.produsen}</p>
                          <p className="text-2xs text-slate-500 mt-0.5">{p.negaraAsal}</p>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          {nieAda ? (
                            <>
                              <p className="font-mono text-2xs text-slate-800 whitespace-nowrap">{p.nomorIzinEdar}</p>
                              <p
                                className={`text-2xs font-semibold mt-0.5 ${
                                  p.statusIzinEdar === 'Aktif' ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                {p.statusIzinEdar}
                              </p>
                            </>
                          ) : (
                            <p className="text-2xs text-slate-500">{t('Verifikasi Register RA & PJT')}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top tabular-nums">
                          {p.statusIzinEdar === 'Perpanjangan' || p.statusIzinEdar === 'Kedaluwarsa' ? (
                            <p className="text-2xs font-semibold text-amber-700">{t('Menunggu rilis NIE')}</p>
                          ) : typeof p.stokTersedia === 'number' && p.stokTersedia > 0 ? (
                            <p className="font-semibold text-emerald-700 whitespace-nowrap">
                              {p.stokTersedia} {p.satuan || 'Unit'} {t('siap kirim')}
                            </p>
                          ) : (
                            <p className="text-slate-600">{t('Konfirmasi stok / PO')}</p>
                          )}
                          {p.zonaSuhu && <p className="text-2xs text-slate-500 mt-0.5">{p.zonaSuhu}</p>}
                        </td>
                        <td className="py-3.5 px-4 align-top tabular-nums">
                          {hargaJualProduk(p).length > 0 && (
                            <p className="mb-1 font-semibold text-slate-900">
                              {t('Harga jual mulai')} {formatRupiah(Math.min(...hargaJualProduk(p)))}
                            </p>
                          )}
                          <div className="grid min-w-[240px] grid-cols-2 gap-3">
                            <div>
                              <p className="text-2xs text-slate-500">{t('Harga tayang')}</p>
                              <p className="font-semibold text-slate-800">{p.hargaTayang || t('Sesuai Price List')}</p>
                            </div>
                            <div>
                              <p className="text-2xs text-slate-500">{t('Referensi')}</p>
                              <p className="text-slate-700">{p.referensiHarga || t('Hubungi tim penjualan untuk konfirmasi')}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setProdukDetail(p)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              {t('Detail')}
                            </button>
                            {ecommerceAktif ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => tanganiTambahRfq(p, 1)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                    jumlahDiKeranjang(p.id) > 0
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                                      : 'border border-[var(--brand)] text-[var(--brand)] bg-white hover:bg-[color-mix(in_srgb,var(--brand)_8%,white)]'
                                  }`}
                                >
                                  <ShoppingCart className="w-3.5 h-3.5" />
                                  {jumlahDiKeranjang(p.id) > 0 ? `+ Keranjang (${jumlahDiKeranjang(p.id)})` : '+ Keranjang'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => tanganiPenawaranLangsung(p, 1)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--brand)] text-white hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)] text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <ShoppingBag className="w-3.5 h-3.5" />
                                  {t('Beli')}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => tanganiTambahRfq(p, 1)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                  diRfq
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                                    : 'bg-[var(--brand)] text-white hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)]'
                                }`}
                              >
                                {diRfq ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" />
                                    RFQ ({diRfq.jumlah})
                                  </>
                                ) : (
                                  <>
                                    <Plus className="w-3.5 h-3.5" />
                                    RFQ
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Mode Grid Kartu Produk */
          <div className="situs-katalog__grid grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-6">
            {daftarTampil.map((p) => {
              const diRfq = petaRfq.get(p.id);
              const nieAda = adalahNieTerdaftar(p.nomorIzinEdar);
              return (
                <article
                  key={p.id}
                  className="situs-katalog__card group bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:border-[color-mix(in_srgb,var(--brand)_45%,white)] hover:shadow-sm transition-all"
                >
                  <button
                    type="button"
                    onClick={() => setProdukDetail(p)}
                    className="text-left block w-full cursor-pointer"
                    aria-label={`${t('Lihat spesifikasi')} ${p.nama}`}
                  >
                    <VisualProduk produk={p} cfg={cfg} />
                  </button>

                  <div className="p-5 flex-1 flex flex-col">
                    <p className="text-2xs font-bold uppercase tracking-wider text-[var(--brand)]">
                      {p.kategori}
                      {p.produsen ? ` · ${p.produsen}` : ''}
                      {p.kelasRisiko && p.kelasRisiko !== '-' ? (
                        <span className="text-slate-500"> · {p.kelasRisiko}</span>
                      ) : null}
                    </p>
                    {p.peruntukan && p.peruntukan.length > 0 && (
                      <p className="mt-1 text-2xs text-slate-500">{p.peruntukan.join(' · ')}</p>
                    )}

                    <button
                      type="button"
                      onClick={() => setProdukDetail(p)}
                      className="text-left mt-1.5 cursor-pointer"
                    >
                      <h3 className="text-base font-bold text-slate-900 group-hover:text-[var(--brand)] transition-colors leading-snug">
                        {p.nama}
                      </h3>
                    </button>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">{p.tipeModel}</p>

                    <p className="text-xs text-slate-600 mt-2.5 leading-relaxed line-clamp-2">
                      {p.spesifikasi}
                    </p>

                    <dl className="mt-auto pt-3.5 border-t border-slate-100 space-y-1.5 text-2xs text-slate-500">
                      <div className="flex items-baseline justify-between gap-2">
                        <dt className="shrink-0">{t('Registrasi')}</dt>
                        {nieAda ? (
                          <dd className="font-mono text-slate-800 text-right truncate">
                            {p.nomorIzinEdar}{' '}
                            <span
                              className={`font-sans font-semibold ${
                                p.statusIzinEdar === 'Aktif' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              ({p.statusIzinEdar})
                            </span>
                          </dd>
                        ) : (
                          <dd className="text-slate-600 text-right">{t('Verifikasi Register RA')}</dd>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between gap-2 tabular-nums">
                        <dt className="shrink-0">{t('Ketersediaan')}</dt>
                        {p.statusIzinEdar === 'Perpanjangan' || p.statusIzinEdar === 'Kedaluwarsa' ? (
                          <dd className="text-amber-700 font-semibold text-right">{t('Perpanjangan NIE berjalan')}</dd>
                        ) : typeof p.stokTersedia === 'number' && p.stokTersedia > 0 ? (
                          <dd className="text-emerald-700 font-semibold text-right">
                            {t('Siap kirim')} · {p.stokTersedia} {p.satuan || 'Unit'}
                          </dd>
                        ) : (
                          <dd className="text-slate-600 text-right">{t('Pemesanan B2B / Konfirmasi')}</dd>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3 tabular-nums">
                        {hargaJualProduk(p).length > 0 && (
                          <div className="col-span-2">
                            <dt className="text-2xs">{t('Harga jual mulai')}</dt>
                            <dd className="text-slate-900 font-bold">{formatRupiah(Math.min(...hargaJualProduk(p)))}</dd>
                          </div>
                        )}
                        <div>
                          <dt className="text-2xs">{t('Harga tayang')}</dt>
                          <dd className="text-slate-800 font-semibold">{p.hargaTayang || t('Sesuai Daftar Harga Resmi')}</dd>
                        </div>
                        <div>
                          <dt className="text-2xs">{t('Referensi')}</dt>
                          <dd className="text-slate-700">{p.referensiHarga || t('Hubungi tim penjualan untuk konfirmasi')}</dd>
                        </div>
                      </div>
                    </dl>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
                      {ecommerceAktif ? (
                        <>
                          <button
                            type="button"
                            onClick={() => tanganiTambahRfq(p, 1)}
                            className={`flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                              jumlahDiKeranjang(p.id) > 0
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                                : 'border border-[var(--brand)] bg-white text-[var(--brand)] hover:bg-[color-mix(in_srgb,var(--brand)_8%,white)]'
                            }`}
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            {jumlahDiKeranjang(p.id) > 0 ? `+ Keranjang (${jumlahDiKeranjang(p.id)})` : '+ Keranjang'}
                          </button>
                          <button
                            type="button"
                            onClick={() => tanganiPenawaranLangsung(p, 1)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-3 py-2 rounded-xl bg-[var(--brand)] hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)] text-white text-xs font-semibold transition-colors cursor-pointer border border-[var(--brand)]"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            {t('Beli Langsung')}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setProdukDetail(p)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                          >
                            {t('Spesifikasi')}
                          </button>
                          <button
                            type="button"
                            onClick={() => tanganiTambahRfq(p, 1)}
                            className={`flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                              diRfq
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                                : 'bg-[var(--brand)] text-white hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)] border border-[var(--brand)]'
                            }`}
                          >
                            {diRfq ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Di RFQ ({diRfq.jumlah})
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                {t('Tambah RFQ')}
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {!modeRingkas && halamanKatalog.jumlahHalaman > 1 && (
          <nav className="mt-6 flex items-center justify-center gap-3 text-xs" aria-label={t('Halaman katalog')}>
            <button type="button" onClick={() => setHalaman(halamanKatalog.halamanAktif - 1)}
              disabled={halamanKatalog.halamanAktif === 1}
              className="rounded-lg border border-slate-300 px-3 py-2 font-semibold disabled:opacity-50">
              {t('Sebelumnya')}
            </button>
            <span aria-live="polite">
              {t('Halaman')} {halamanKatalog.halamanAktif} {t('dari')} {halamanKatalog.jumlahHalaman}
            </span>
            <button type="button" onClick={() => setHalaman(halamanKatalog.halamanAktif + 1)}
              disabled={halamanKatalog.halamanAktif === halamanKatalog.jumlahHalaman}
              className="rounded-lg border border-slate-300 px-3 py-2 font-semibold disabled:opacity-50">
              {t('Berikutnya')}
            </button>
          </nav>
        )}

        {/* Baris Aksi Bawah pada Beranda */}
        {modeRingkas && semua.length > daftarTampil.length && (
          <div className="mt-8 bg-white border border-slate-200 rounded-2xl p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-900">
                {t('Butuh mencari tipe spesifikasi, merek prinsipal, atau status stok gudang lainnya?')}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {t('Buka halaman katalog penuh untuk memfilter')} {semua.length} {t('produk, melihat tabel spesifikasi pengadaan, dan menyusun daftar permintaan penawaran (RFQ).')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => ke('produk', kategori === 'Semua' ? undefined : kategori)}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap px-5 py-2.5 rounded-full bg-[var(--brand)] hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              {t('Buka Katalog Lengkap')}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Bar Ringkasan Keranjang Belanja (Shopee/Tokopedia Style) */}
        {ecommerceAktif && cart.items.length > 0 && (
          <div className="mt-6 sticky bottom-4 z-30">
            <div className="bg-slate-900 text-white rounded-2xl border border-slate-700 shadow-lg p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[var(--brand)] text-white flex items-center justify-center font-bold text-xs tabular-nums shrink-0">
                    {cart.totalUnit}
                  </span>
                  <div>
                    <p className="text-xs sm:text-sm font-bold text-white">
                      {t('Keranjang Belanja')} ·{' '}
                      <span className="tabular-nums text-[color-mix(in_srgb,var(--brand)_65%,white)]">
                        {cart.items.length} {t('produk')} ({cart.totalUnit} {t('unit')})
                      </span>
                    </p>
                    <p className="text-2xs text-slate-300">
                      {t('Lanjutkan ke checkout untuk memilih opsi pengiriman dan metode pembayaran (Transfer Bank / QRIS).')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => onOpenCartDrawer?.('cart')}
                    className="whitespace-nowrap px-3 py-2 rounded-full border border-slate-600 hover:bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    {t('Lihat Keranjang')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCartDrawer?.('checkout')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-2 rounded-full bg-[var(--brand)] hover:bg-[color-mix(in_srgb,var(--brand)_75%,black)] text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    {t('Checkout Sekarang')}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Bar Ringkasan Daftar Permintaan Penawaran (RFQ) — hanya jika e-commerce nonaktif */}
        {!ecommerceAktif && daftarRfq.length > 0 && (
          <div className="mt-6 sticky bottom-4 z-30">
            <div className="bg-slate-900 text-white rounded-2xl border border-slate-700 shadow-lg p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[var(--brand)] text-white flex items-center justify-center font-bold text-xs tabular-nums shrink-0">
                    {daftarRfq.length}
                  </span>
                  <div>
                    <p className="text-xs sm:text-sm font-bold text-white">
                      Daftar Permintaan Penawaran (RFQ) ·{' '}
                      <span className="tabular-nums text-[color-mix(in_srgb,var(--brand)_65%,white)]">{totalUnitRfq} item/unit</span>
                    </p>
                    <p className="text-2xs text-slate-300">
                      {t('Produk terpilih akan otomatis dimuat ke formulir penawaran resmi tim komersial & PJT.')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setPanelRfqTerbuka((b) => !b)}
                    className="whitespace-nowrap px-3 py-2 rounded-full border border-slate-600 hover:bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    {panelRfqTerbuka ? t('Tutup Rincian') : t('Rincian Item')}
                  </button>
                  <button
                    type="button"
                    onClick={() => ke('kontak')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-2 rounded-full bg-[var(--brand)] hover:bg-[color-mix(in_srgb,var(--brand)_75%,black)] text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    {t('Lanjut Ajukan Penawaran')}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {panelRfqTerbuka && (
                <div className="mt-3 pt-3 border-t border-slate-800 space-y-2 max-h-56 overflow-y-auto">
                  {daftarRfq.map((item) => (
                    <div
                      key={item.produkId}
                      className="flex flex-wrap items-center justify-between gap-2 bg-slate-800/80 rounded-xl px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-white truncate">{item.nama}</p>
                        <p className="text-2xs text-slate-400 font-mono truncate">
                          {item.tipeModel} · {item.produsen}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onUbahJumlahRfq && (
                          <div className="inline-flex items-center rounded-lg border border-slate-600 bg-slate-900">
                            <button
                              type="button"
                              onClick={() => onUbahJumlahRfq(item.produkId, Math.max(1, item.jumlah - 1))}
                              aria-label={t('Kurangi jumlah')}
                              className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2 text-xs font-bold tabular-nums text-white">
                              {item.jumlah} {item.satuan}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUbahJumlahRfq(item.produkId, item.jumlah + 1)}
                              aria-label={t('Tambah jumlah')}
                              className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                        {onHapusRfq && (
                          <button
                            type="button"
                            onClick={() => onHapusRfq(item.produkId)}
                            aria-label={`Hapus ${item.nama} dari daftar penawaran`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal Detail Spesifikasi & Kepatuhan Alat Kesehatan */}
      {produkDetail && (() => {
        const produkSegar = semua.find((p) => p.id === produkDetail.id) ?? produkDetail;
        return (
          <ModalDetailProduk
            produk={produkSegar}
            cfg={cfg}
            ecommerceAktif={ecommerceAktif}
            jumlahRfqSaatIni={petaRfq.get(produkSegar.id)?.jumlah}
            onTambahKeranjang={ecommerceAktif && cart.readable && !cart.busy
              ? (productId, variantId, jumlah) => {
                  cart.tambah(productId, variantId, jumlah);
                  setProdukDetail(null);
                }
              : undefined}
            onBeliLangsung={ecommerceAktif && cart.readable && !cart.busy
              ? (productId, variantId, jumlah) => {
                  cart.tambah(productId, variantId, jumlah);
                  setProdukDetail(null);
                  onOpenCartDrawer?.('checkout');
                }
              : undefined}
            onTutup={() => setProdukDetail(null)}
            onTambahRfq={(produk, jumlah) => {
              tanganiTambahRfq(produk, jumlah);
            }}
            onAjukanLangsung={(produk, jumlah) => {
              setProdukDetail(null);
              tanganiPenawaranLangsung(produk, jumlah);
            }}
          />
        );
      })()}
    </section>
  );
}

function ModalDetailProduk({
  produk,
  cfg,
  ecommerceAktif = true,
  jumlahRfqSaatIni,
  onTambahKeranjang,
  onBeliLangsung,
  onTutup,
  onTambahRfq,
  onAjukanLangsung
}: {
  produk: ProdukWebsite;
  cfg: KonfigurasiSitus;
  ecommerceAktif?: boolean;
  jumlahRfqSaatIni?: number;
  onTambahKeranjang?: (productId: string, variantId: string, jumlah: number) => void;
  onBeliLangsung?: (productId: string, variantId: string, jumlah: number) => void;
  onTutup: () => void;
  onTambahRfq: (produk: ProdukWebsite, jumlah: number) => void;
  onAjukanLangsung: (produk: ProdukWebsite, jumlah: number) => void;
}) {
  const bahasa = useWebsiteLanguage();
  const t = (text: string) => translateWebsiteUi(text, bahasa);
  const [jumlah, setJumlah] = useState<number>(jumlahRfqSaatIni ?? 1);
  const [ditambahkan, setDitambahkan] = useState(false);
  const [varianId, setVarianId] = useState(produk.varianSku?.[0]?.id ?? '');
  const varianAktif = produk.varianSku?.find((varian) => varian.id === varianId);
  const produkTerpilih = varianAktif ? terapkanVarianProduk(produk, varianAktif) : produk;
  const nieAda = adalahNieTerdaftar(produkTerpilih.nomorIzinEdar);

  useEffect(() => {
    const padaKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onTutup();
    };
    window.addEventListener('keydown', padaKey);
    return () => window.removeEventListener('keydown', padaKey);
  }, [onTutup]);

  const simpanKeDaftar = () => {
    onTambahRfq(produkTerpilih, Math.max(1, jumlah));
    setDitambahkan(true);
    window.setTimeout(() => setDitambahkan(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="judul-detail-produk"
      onClick={onTutup}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-2xs font-bold uppercase tracking-wider text-[var(--brand)]">
              {produk.kategori}
              {produk.kategoriRegulasi ? ` · ${produk.kategoriRegulasi}` : ''}
              {produk.kelasRisiko && produk.kelasRisiko !== '-' ? ` · ${produk.kelasRisiko}` : ''}
            </p>
            <h3 id="judul-detail-produk" className="text-lg font-bold text-slate-900 mt-0.5 leading-snug">
              {produk.nama}
            </h3>
            <p className="text-xs font-mono text-slate-500 mt-0.5">{t('Model / Tipe')}: {produk.tipeModel}</p>
          </div>
          <button
            type="button"
            onClick={onTutup}
            aria-label={t('Tutup detail produk')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Isi Modal */}
        <div className="p-5 sm:p-6 grid md:grid-cols-[0.9fr_1.1fr] gap-6">
          <div className="space-y-4">
            {produkTerpilih.kodeSKU && (
              <p className="text-2xs font-mono text-slate-600">SKU: {produkTerpilih.kodeSKU}</p>
            )}
            {produk.varianSku && produk.varianSku.length > 1 && (
              <label className="block text-xs font-semibold text-slate-700">
                Pilih varian / SKU
                <select value={varianId} onChange={(e) => setVarianId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
                  {produk.varianSku.map((varian: VarianSkuProduk) => (
                    <option key={varian.id} value={varian.id}>
                      {[varian.tipeModel, varian.kodeSKU].filter(Boolean).join(' · ') || `Varian ${varian.id}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <GaleriFotoProduk produk={produkTerpilih} cfg={cfg} />

            {/* Kotak Legalitas & Distribusi CDAKB */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-slate-800">
                <BadgeCheck className="w-4 h-4 text-[var(--brand)] shrink-0" />
                {t('Informasi Kepatuhan & Distribusi')}
              </div>
              <dl className="space-y-1.5 text-2xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">{t('Nomor Izin Edar')}</dt>
                  <dd className="font-mono font-semibold text-slate-800 text-right">
                    {nieAda ? produkTerpilih.nomorIzinEdar : t('Terdaftar pada Register RA')}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">{t('Status Registrasi')}</dt>
                  <dd
                    className={`font-semibold text-right ${
                      produkTerpilih.statusIzinEdar === 'Aktif'
                        ? 'text-emerald-700'
                        : produkTerpilih.statusIzinEdar === 'Verifikasi Register RA'
                          ? 'text-[var(--brand)]'
                          : 'text-amber-700'
                    }`}
                  >
                    {t(produkTerpilih.statusIzinEdar)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">{t('Produsen / Prinsipal')}</dt>
                  <dd className="text-slate-800 font-semibold text-right">{produkTerpilih.produsen}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">{t('Negara Asal')}</dt>
                  <dd className="text-slate-700 text-right">{produkTerpilih.negaraAsal}</dd>
                </div>
                {produkTerpilih.zonaSuhu && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">{t('Zona Penyimpanan')}</dt>
                    <dd className="text-slate-700 text-right">{produkTerpilih.zonaSuhu}</dd>
                  </div>
                )}
                {beratPengirimanItem(produkTerpilih) !== undefined && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">{t('Berat kemasan per unit')}</dt>
                    <dd className="font-semibold text-slate-800">{beratPengirimanItem(produkTerpilih)} g</dd>
                  </div>
                )}
                <div className="flex justify-between gap-2 tabular-nums">
                  <dt className="text-slate-500">{t('Stok Bebas Gudang')}</dt>
                  <dd className="font-semibold text-slate-800 text-right">
                    {produkTerpilih.statusIzinEdar === 'Perpanjangan' || produkTerpilih.statusIzinEdar === 'Kedaluwarsa'
                      ? t('Ditahan selama perpanjangan NIE')
                      : typeof produkTerpilih.stokTersedia === 'number' && produkTerpilih.stokTersedia > 0
                        ? `${produkTerpilih.stokTersedia} ${produkTerpilih.satuan || 'Unit'} (${t('Alokasi FEFO')})`
                        : t('Sesuai jadwal PO / Inden')}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Berkas Pendukung */}
            <div className="space-y-2">
              <p className="text-2xs font-bold uppercase tracking-wider text-slate-500">{t('Dokumen & Sumber Daya')}</p>
              <div className="flex flex-wrap gap-2">
                {adalahUrlEksternal(produkTerpilih.tautanBrosur) ? (
                  <a
                    href={produkTerpilih.tautanBrosur}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[var(--brand)]"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {t('Buka Katalog / Brosur')}
                  </a>
                ) : produkTerpilih.tautanBrosur ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-2xs text-slate-600">
                    <FileText className="w-3.5 h-3.5 text-[var(--brand)] shrink-0" />
                    {t('Brosur teknis dilampirkan bersama penawaran resmi')}
                  </span>
                ) : null}

                {adalahUrlEksternal(produkTerpilih.tautanVideo) && (
                  <a
                    href={produkTerpilih.tautanVideo}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    {t('Video Demonstrasi')}
                  </a>
                )}

                <a
                  href={TAUTAN_DAFTAR_HARGA_RUJUKAN}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {t('Daftar Harga REMEDI')}
                </a>
              </div>
            </div>
          </div>

          <div className="flex flex-col">
            <div className="bg-[color-mix(in_srgb,var(--brand)_10%,white)] border border-[color-mix(in_srgb,var(--brand)_35%,white)] rounded-xl px-4 py-3">
              {hargaJualItem(produkTerpilih) !== undefined && (
                <p className="mb-2 text-sm font-bold text-slate-900">
                  {t('Harga jual')}: {formatRupiah(hargaJualItem(produkTerpilih)!)}
                </p>
              )}
              <p className="text-2xs font-bold uppercase tracking-wider text-[var(--brand)]">{t('Referensi Harga & Pengadaan')}</p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-2xs font-semibold text-slate-600">{t('Harga tayang')}</p>
                  <p className="text-base font-bold text-slate-900 tabular-nums">
                    {produkTerpilih.hargaTayang || t('Sesuai Daftar Harga Resmi / Kontrak')}
                  </p>
                </div>
                <div>
                  <p className="text-2xs font-semibold text-slate-600">{t('Referensi')}</p>
                  <p className="text-xs font-medium text-slate-700">
                    {produkTerpilih.referensiHarga || t('Hubungi tim penjualan untuk konfirmasi')}
                  </p>
                </div>
              </div>
              <p className="text-2xs text-slate-600 mt-1">
                {t('Melayani pengadaan RS Pemerintah & Swasta melalui e-Katalog LKPP, LPSE, maupun Purchase Order B2B.')}
              </p>
            </div>

            <div className="mt-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('Spesifikasi Teknis')}</h4>
              <p className="text-xs sm:text-sm text-slate-700 mt-1.5 leading-relaxed">{produkTerpilih.spesifikasi}</p>
            </div>

            {produkTerpilih.poinJual && produkTerpilih.poinJual.length > 0 && (
              <div className="mt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('Keunggulan Utama')}</h4>
                <ul className="mt-2 space-y-1.5">
                  {produkTerpilih.poinJual.map((poin) => (
                    <li key={poin} className="text-xs text-slate-700 flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[var(--brand)] shrink-0 mt-0.5" />
                      <span>{poin}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {produkTerpilih.tanyaJawabTeknis && produkTerpilih.tanyaJawabTeknis.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-200">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('Tanya Jawab Teknis')}</h4>
                <div className="mt-2 space-y-2.5">
                  {produkTerpilih.tanyaJawabTeknis.map((tj) => (
                    <div key={tj.pertanyaan} className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <p className="text-xs font-semibold text-slate-800">{tj.pertanyaan}</p>
                      <p className="text-2xs text-slate-600 mt-1 leading-relaxed">{tj.jawaban}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Bar Permintaan Penawaran (RFQ) */}
            <div className="mt-auto pt-5 border-t border-slate-200">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <span>{t('Estimasi Kebutuhan:')}</span>
                  <span className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => setJumlah((j) => Math.max(1, j - 1))}
                      aria-label={t('Kurangi jumlah unit')}
                      className="p-2 text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={jumlah}
                      onChange={(e) => setJumlah(Math.max(1, Number(e.target.value) || 1))}
                      aria-label={t('Jumlah unit')}
                      className="w-14 text-center bg-transparent text-xs font-bold text-slate-900 tabular-nums outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setJumlah((j) => j + 1)}
                      aria-label={t('Tambah jumlah unit')}
                      className="p-2 text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </span>
                  <span className="text-slate-500">{produkTerpilih.satuan || 'Unit'}</span>
                </label>
              </div>

              <div className="mt-3 flex flex-wrap gap-2.5">
                {ecommerceAktif ? (
                  <>
                    {onTambahKeranjang && (
                      <button
                        type="button"
                        onClick={() => onTambahKeranjang(produk.id, varianId, Math.max(1, jumlah))}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2.5 rounded-full border border-[var(--brand)] text-[var(--brand)] hover:bg-[color-mix(in_srgb,var(--brand)_10%,white)] text-xs font-bold transition-colors cursor-pointer"
                      >
                        <ShoppingCart className="w-4 h-4" />
                        {t('Tambah ke Keranjang')}
                      </button>
                    )}
                    {onBeliLangsung && (
                      <button
                        type="button"
                        onClick={() => onBeliLangsung(produk.id, varianId, Math.max(1, jumlah))}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2.5 rounded-full bg-[var(--brand)] hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)] text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        {t('Beli Langsung')}
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={simpanKeDaftar}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2.5 rounded-full border border-[var(--brand)] text-[var(--brand)] hover:bg-[color-mix(in_srgb,var(--brand)_10%,white)] text-xs font-bold transition-colors cursor-pointer"
                    >
                      {ditambahkan ? (
                        <>
                          <Check className="w-4 h-4" />
                          {t('Tersimpan di Daftar RFQ')}
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4" />
                          {t('Masukkan ke Daftar RFQ')}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onAjukanLangsung(produkTerpilih, Math.max(1, jumlah))}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2.5 rounded-full bg-[var(--brand)] hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)] text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Handshake className="w-4 h-4" />
                      {t('Ajukan Penawaran Sekarang')}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function GaleriFotoProduk({ produk, cfg }: { produk: ProdukWebsite; cfg: KonfigurasiSitus }) {
  const bahasa = useWebsiteLanguage();
  const t = (text: string) => translateWebsiteUi(text, bahasa);
  const foto = fotoProdukSitus(produk)
    .map((rujukan, sumberIndex) => ({ url: selesaikanGambar(rujukan), sumberIndex }))
    .filter((item): item is { url: string; sumberIndex: number } => Boolean(item.url));
  const [indeks, setIndeks] = useState(0);
  const [fotoGagal, setFotoGagal] = useState<number[]>([]);
  const fotoTersedia = foto.filter((item) => !fotoGagal.includes(item.sumberIndex));
  const fotoAktif = fotoTersedia[indeks % Math.max(1, fotoTersedia.length)];

  useEffect(() => {
    setIndeks(0);
    setFotoGagal([]);
  }, [produk.id, foto.length]);

  if (!fotoAktif) {
    return (
      <div className="border border-slate-200 rounded-2xl overflow-hidden">
        <VisualProduk produk={produk} cfg={cfg} kelasWadah="aspect-square" />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative border border-slate-200 rounded-2xl overflow-hidden bg-white">
        <img
          src={fotoAktif.url}
          alt={`${produk.nama} — ${indeks + 1} dari ${fotoTersedia.length}`}
          loading="eager"
          className="w-full aspect-square object-contain p-3"
          onError={() => setFotoGagal((daftar) => [...new Set([...daftar, fotoAktif.sumberIndex])])}
        />
        {fotoTersedia.length > 1 && (
          <>
            <button
              type="button"
              aria-label={t('Foto sebelumnya')}
              onClick={() => setIndeks((i) => (i - 1 + fotoTersedia.length) % fotoTersedia.length)}
              className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-900/60 text-white hover:bg-slate-900/80 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label={t('Foto berikutnya')}
              onClick={() => setIndeks((i) => (i + 1) % fotoTersedia.length)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-900/60 text-white hover:bg-slate-900/80 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>
      {fotoTersedia.length > 1 && (
        <div className="grid grid-cols-5 gap-2">
          {fotoTersedia.map((item, index) => (
            <button
              key={item.sumberIndex}
              type="button"
              aria-label={`${t('Tampilkan foto')} ${index + 1}`}
              aria-current={index === indeks}
              onClick={() => setIndeks(index)}
              className={`aspect-square overflow-hidden rounded-lg border cursor-pointer ${
                index === indeks ? 'border-[var(--brand)] ring-1 ring-[var(--brand)]' : 'border-slate-200'
              }`}
            >
              <img
                src={item.url}
                alt=""
                onError={() => setFotoGagal((daftar) => [...new Set([...daftar, item.sumberIndex])])}
                className="w-full h-full object-contain p-1"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
