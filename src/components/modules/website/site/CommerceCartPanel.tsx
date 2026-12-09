import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Minus,
  PackageSearch,
  Plus,
  Printer,
  QrCode,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Trash2,
  Truck,
  X
} from 'lucide-react';
import type {
  KonfigurasiSitus,
  MetodePembayaranEcommerce,
  PesananEcommerceWebsite,
  ProdukWebsite
} from '../../../../types';
import { formatRupiah } from '../../../../utils/payroll';
import { ecommerceEfektif, hargaProdukEcommerce, selesaikanGambar } from '../../../../utils/websitePrimitives';
import { terapkanVarianProduk } from '../../../../utils/productCatalogPrimitives';
import { cetakInvoicePesanan } from '../../../../utils/commerceInvoice';
import {
  bacaKeranjangToko,
  CommerceCartChangedError,
  CommerceCartDataError,
  COMMERCE_CART_STORAGE_KEY,
  kirimCheckoutToko,
  konfirmasiPembayaranToko,
  lacakPesananToko,
  simpanKeranjangToko,
  validasiKeranjangToko,
  validasiKuponToko,
  type CommerceCartItem,
  type CommerceQuote,
  type RingkasanKuponToko
} from '../../../../services/commerceCart';
import { customerApi } from '../../../../services/customerPortal';
import type { CustomerAccount, CustomerAddress } from '../../../../types/customerPortal';
import { translateWebsiteUi, useWebsiteLanguage } from './WebsiteLanguage';

export function useCommerceCart(enabled: boolean) {
  const [items, setItems] = useState<CommerceCartItem[]>([]);
  const [quote, setQuote] = useState<CommerceQuote | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [readable, setReadable] = useState(false);
  const busyRef = useRef(false);
  const versionRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const version = versionRef.current;
    setBusy(false);
    setQuote(null);
    setError('');
    try {
      const saved = bacaKeranjangToko();
      setItems(saved);
      setReadable(true);
      if (saved.length) {
        setBusy(true);
        busyRef.current = true;
        void validasiKeranjangToko(saved).then((value) => {
          if (active && version === versionRef.current) setQuote(value);
        }).catch(() => {
          // Biarkan checkout tetap menggunakan kalkulasi katalog terbit jika proyeksi stok belum terisi
        }).finally(() => {
          if (active) { setBusy(false); busyRef.current = false; }
        });
      }
    } catch {
      setReadable(false);
      setError('Keranjang pada perangkat tidak dapat dibaca. Kosongkan hanya jika data lama tidak diperlukan.');
    }
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== COMMERCE_CART_STORAGE_KEY && event.key !== null)) return;
      versionRef.current += 1;
      setQuote(null);
      try {
        setItems(bacaKeranjangToko());
        setReadable(true);
        setError('Keranjang berubah di tab lain. Perbarui subtotal sebelum melanjutkan.');
      } catch {
        setReadable(false);
        setError('Keranjang pada perangkat tidak dapat dibaca. Kosongkan hanya jika data lama tidak diperlukan.');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      versionRef.current += 1;
      busyRef.current = false;
      window.removeEventListener('storage', onStorage);
    };
  }, [enabled]);

  const ubah = async (next: CommerceCartItem[], _allowRemoval = false) => {
    if (!readable || busyRef.current) return;
    busyRef.current = true;
    const version = versionRef.current;
    setBusy(true);
    setQuote(null);
    setError('');
    let result: CommerceQuote | null = null;
    try {
      if (next.length > 0) {
        result = await validasiKeranjangToko(next);
      }
    } catch {
      // Tetap izinkan perubahan keranjang lokal; checkout server melakukan validasi final
    }
    try {
      if (version !== versionRef.current) {
        throw new CommerceCartChangedError();
      }
      simpanKeranjangToko(next, items);
      setItems(next);
      setQuote(result);
    } catch (failure) {
      if (failure instanceof CommerceCartChangedError) {
        try {
          setItems(bacaKeranjangToko());
          setReadable(true);
          setError(failure.message);
        } catch {
          setReadable(false);
          setError('Keranjang pada perangkat tidak dapat dibaca. Kosongkan hanya jika data lama tidak diperlukan.');
        }
      } else {
        setError('Keranjang tidak dapat disimpan di perangkat; perubahan dibatalkan.');
      }
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  };

  const tambah = (productId: string, variantId: string, quantity: number) => {
    const index = items.findIndex((item) => item.productId === productId && item.variantId === variantId);
    const next = index < 0
      ? [...items, { productId, variantId, quantity }]
      : items.map((item, i) => i === index ? { ...item, quantity: item.quantity + quantity } : item);
    void ubah(next);
  };

  const kosongkan = () => {
    try {
      simpanKeranjangToko([]);
      setItems([]);
      setQuote(null);
      setReadable(true);
      setError('');
    } catch {
      setError('Keranjang tidak dapat dikosongkan di perangkat.');
    }
  };

  const refresh = async () => {
    if (!readable || busyRef.current || !items.length) return;
    busyRef.current = true;
    const version = versionRef.current;
    setBusy(true);
    setQuote(null);
    setError('');
    try {
      const result = await validasiKeranjangToko(items);
      if (version === versionRef.current) setQuote(result);
    } catch {
      // Abaikan jika stok gudang belum diisi
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  };

  const kosongkanRusak = () => {
    try {
      const current = bacaKeranjangToko();
      setItems(current);
      setReadable(true);
      setQuote(null);
      setError('Keranjang sudah dapat dibaca. Periksa kembali sebelum melanjutkan.');
      return;
    } catch (failure) {
      if (!(failure instanceof CommerceCartDataError)) {
        setError('Penyimpanan perangkat tidak tersedia; keranjang tidak diubah.');
        return;
      }
    }
    try {
      simpanKeranjangToko([]);
      setItems([]);
      setQuote(null);
      setReadable(true);
      setError('');
    } catch {
      setError('Keranjang tidak dapat disimpan di perangkat.');
    }
  };

  const totalUnit = useMemo(
    () => items.reduce((acc, item) => acc + item.quantity, 0),
    [items]
  );

  return { items, quote, error, busy, readable, totalUnit, tambah, ubah, kosongkan, refresh, kosongkanRusak };
}

function buatUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function CommerceCartDrawer({
  open,
  initialStep = 'cart',
  pratinjau = false,
  cfg,
  products,
  cart,
  onClose
}: {
  open: boolean;
  initialStep?: 'cart' | 'checkout';
  pratinjau?: boolean;
  cfg: KonfigurasiSitus;
  products: ProdukWebsite[];
  cart: ReturnType<typeof useCommerceCart>;
  onClose: () => void;
}) {
  const bahasa = useWebsiteLanguage();
  const t = (text: string) => translateWebsiteUi(text, bahasa);
  const ec = useMemo(() => ecommerceEfektif(cfg), [cfg]);
  const rekeningAktif = useMemo(() => ec.rekeningBank.filter((r) => r.isActive), [ec.rekeningBank]);
  const pengirimanAktif = useMemo(() => ec.opsiPengiriman.filter((o) => o.isActive), [ec.opsiPengiriman]);

  const [step, setStep] = useState<'cart' | 'checkout' | 'success'>(initialStep);
  const [metodePembayaran, setMetodePembayaran] = useState<MetodePembayaranEcommerce>(
    ec.transferBankAktif ? 'transfer_bank' : 'qris'
  );
  const [rekeningId, setRekeningId] = useState<string>(rekeningAktif[0]?.id ?? '');
  const [referensiPembayaran, setReferensiPembayaran] = useState('');

  const [tipePengiriman, setTipePengiriman] = useState<'preset' | 'manual'>(
    pengirimanAktif.length > 0 ? 'preset' : 'manual'
  );
  const [opsiPengirimanId, setOpsiPengirimanId] = useState<string>(pengirimanAktif[0]?.id ?? '');
  const [namaOpsiManual, setNamaOpsiManual] = useState('');
  const [estimasiManual, setEstimasiManual] = useState('');
  const [catatanPengiriman, setCatatanPengiriman] = useState('');

  const [pembeli, setPembeli] = useState({
    nama: '',
    instansi: '',
    telepon: '',
    email: '',
    alamat: '',
    kota: '',
    provinsi: '',
    kodePos: '',
    catatan: ''
  });

  const [submitBusy, setSubmitBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [pesananBerhasil, setPesananBerhasil] = useState<PesananEcommerceWebsite | null>(null);
  const [copiedBankId, setCopiedBankId] = useState<string | null>(null);
  const [customerAccount, setCustomerAccount] = useState<CustomerAccount | null>(null);
  const [customerAddresses, setCustomerAddresses] = useState<CustomerAddress[]>([]);
  const [kodeKuponInput, setKodeKuponInput] = useState('');
  const [kuponAktif, setKuponAktif] = useState<RingkasanKuponToko | null>(null);
  const [kuponError, setKuponError] = useState('');
  const [kuponBusy, setKuponBusy] = useState(false);
  const requestIdRef = useRef<string>(buatUuidV4());

  useEffect(() => {
    if (open) {
      setStep(initialStep);
      setCheckoutError('');
      setPesananBerhasil(null);
      setKuponError('');
      if (!pratinjau) {
        void customerApi.me().then(async ({ account }) => {
          setCustomerAccount(account);
          setPembeli((prev) => ({
            ...prev,
            nama: prev.nama || account.nama || '',
            instansi: prev.instansi || account.perusahaan || '',
            telepon: prev.telepon || account.telepon || '',
            email: prev.email || account.email || ''
          }));
          try {
            const { items: addrs } = await customerApi.addresses();
            setCustomerAddresses(addrs);
            const utama = addrs.find((a) => a.isUtama) ?? addrs[0];
            if (utama) {
              setPembeli((prev) => ({
                ...prev,
                nama: prev.nama || utama.penerima,
                telepon: prev.telepon || utama.telepon,
                alamat: prev.alamat || utama.alamat,
                kota: prev.kota || utama.kota,
                provinsi: prev.provinsi || utama.provinsi,
                kodePos: prev.kodePos || utama.kodePos
              }));
            }
          } catch {
            setCustomerAddresses([]);
          }
        }).catch(() => {
          setCustomerAccount(null);
          setCustomerAddresses([]);
        });
      }
    }
  }, [open, initialStep, pratinjau]);

  useEffect(() => {
    if (!rekeningId && rekeningAktif[0]) setRekeningId(rekeningAktif[0].id);
  }, [rekeningId, rekeningAktif]);

  useEffect(() => {
    if (!opsiPengirimanId && pengirimanAktif[0]) setOpsiPengirimanId(pengirimanAktif[0].id);
  }, [opsiPengirimanId, pengirimanAktif]);

  const itemRincian = useMemo(() => {
    return cart.items.map((item) => {
      const product = products.find((p) => p.id === item.productId);
      const variant = product?.varianSku?.find((v) => v.id === item.variantId);
      const effectiveProduct = product && variant ? terapkanVarianProduk(product, variant) : product;
      const quoted = cart.quote?.items.find(
        (q) => q.productId === item.productId && q.variantId === item.variantId
      );
      const hargaSatuan = quoted?.priceIdr ?? (effectiveProduct ? hargaProdukEcommerce(effectiveProduct) : undefined);
      const subtotalBaris = quoted?.lineTotalIdr ?? (hargaSatuan !== undefined ? hargaSatuan * item.quantity : undefined);
      const foto = selesaikanGambar(effectiveProduct?.imageUrls?.[0] ?? effectiveProduct?.imageUrl);
      return {
        item,
        product: effectiveProduct,
        sku: variant?.kodeSKU || effectiveProduct?.kodeSKU || item.variantId || item.productId,
        hargaSatuan,
        subtotalBaris,
        foto
      };
    });
  }, [cart.items, cart.quote, products]);

  const subtotalProduk = useMemo(() => {
    if (cart.quote) return cart.quote.subtotalIdr;
    return itemRincian.reduce((sum, row) => sum + (row.subtotalBaris ?? 0), 0);
  }, [cart.quote, itemRincian]);

  const semuaPunyaHarga = itemRincian.length > 0 && itemRincian.every((r) => r.hargaSatuan !== undefined);

  const opsiPresetDipilih = useMemo(
    () => pengirimanAktif.find((o) => o.id === opsiPengirimanId) ?? pengirimanAktif[0],
    [pengirimanAktif, opsiPengirimanId]
  );

  const biayaPengiriman = tipePengiriman === 'preset' ? (opsiPresetDipilih?.biayaIdr ?? 0) : 0;
  const diskonKupon = kuponAktif && kuponAktif.subtotalIdr === subtotalProduk ? kuponAktif.diskonIdr : 0;
  const pajakPersen = typeof ec.pajakPersen === 'number' && ec.pajakPersen > 0 ? ec.pajakPersen : 0;
  const pajakIdr = pajakPersen > 0 ? Math.round((Math.max(0, subtotalProduk - diskonKupon) * pajakPersen) / 100) : 0;
  const totalBayar = Math.max(0, subtotalProduk - diskonKupon) + pajakIdr + biayaPengiriman;
  const qrisImageSrc = selesaikanGambar(ec.qrisImageUrl);

  const terapkanKupon = async () => {
    const kode = kodeKuponInput.trim();
    if (!kode || kuponBusy || pratinjau) return;
    setKuponBusy(true);
    setKuponError('');
    try {
      const summary = await validasiKuponToko(kode, subtotalProduk, biayaPengiriman);
      setKuponAktif(summary);
    } catch (err) {
      setKuponAktif(null);
      setKuponError(err instanceof Error ? err.message : 'Kode promo tidak valid.');
    } finally {
      setKuponBusy(false);
    }
  };

  if (!open) return null;

  const salinRekening = async (id: string, nomor: string) => {
    try {
      await navigator.clipboard.writeText(nomor);
      setCopiedBankId(id);
      window.setTimeout(() => setCopiedBankId(null), 2000);
    } catch {
      // Abaikan jika clipboard diblokir
    }
  };

  const prosesCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pratinjau || submitBusy) return;
    setCheckoutError('');

    if (cart.items.length === 0) {
      setCheckoutError('Keranjang belanja masih kosong.');
      return;
    }
    if (!semuaPunyaHarga) {
      setCheckoutError('Sebagian produk belum memiliki harga jual nominal. Hapus item tersebut atau hubungi tim penjualan.');
      return;
    }
    if (tipePengiriman === 'manual' && !namaOpsiManual.trim()) {
      setCheckoutError('Tuliskan nama kurir atau metode pengiriman manual.');
      return;
    }
    if (tipePengiriman === 'preset' && !opsiPresetDipilih) {
      setCheckoutError('Pilih opsi pengiriman terlebih dahulu.');
      return;
    }

    setSubmitBusy(true);
    try {
      const order = await kirimCheckoutToko({
        requestId: requestIdRef.current,
        items: cart.items,
        metodePembayaran,
        ...(metodePembayaran === 'transfer_bank' && rekeningId ? { rekeningId } : {}),
        ...(referensiPembayaran.trim() ? { referensiPembayaran: referensiPembayaran.trim() } : {}),
        ...(kuponAktif?.kodeKupon ? { kodeKupon: kuponAktif.kodeKupon } : {}),
        pengiriman:
          tipePengiriman === 'preset' && opsiPresetDipilih
            ? {
                tipe: 'preset',
                opsiId: opsiPresetDipilih.id,
                ...(catatanPengiriman.trim() ? { catatan: catatanPengiriman.trim() } : {})
              }
            : {
                tipe: 'manual',
                namaOpsi: namaOpsiManual.trim(),
                ...(estimasiManual.trim() ? { estimasi: estimasiManual.trim() } : {}),
                ...(catatanPengiriman.trim() ? { catatan: catatanPengiriman.trim() } : {})
              },
        pembeli: {
          nama: pembeli.nama.trim(),
          ...(pembeli.instansi.trim() ? { instansi: pembeli.instansi.trim() } : {}),
          telepon: pembeli.telepon.trim(),
          email: pembeli.email.trim(),
          alamat: pembeli.alamat.trim(),
          kota: pembeli.kota.trim(),
          provinsi: pembeli.provinsi.trim(),
          ...(pembeli.kodePos.trim() ? { kodePos: pembeli.kodePos.trim() } : {}),
          ...(pembeli.catatan.trim() ? { catatan: pembeli.catatan.trim() } : {})
        }
      });
      setPesananBerhasil(order);
      setKuponAktif(null);
      setKodeKuponInput('');
      requestIdRef.current = buatUuidV4();
      cart.kosongkan();
      setStep('success');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Gagal memproses pesanan.');
    } finally {
      setSubmitBusy(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--brand)_20%,transparent)]';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/55"
      role="dialog"
      aria-modal="true"
      aria-label={t('Keranjang Belanja & Checkout')}
      onClick={onClose}
    >
      <div
        className="relative flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Drawer */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand)_12%,white)] text-[var(--brand)]">
              <ShoppingBag className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {step === 'cart'
                  ? `${t('Keranjang Belanja')} (${cart.totalUnit})`
                  : step === 'checkout'
                    ? t('Checkout & Pembayaran')
                    : t('Pesanan Berhasil Dibuat')}
              </h2>
              <p className="text-2xs text-slate-500">
                {cfg.identitas.nama} · {t('Penjualan Langsung')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Tutup keranjang')}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body Drawer */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cart.error && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {t(cart.error)}
            </p>
          )}
          {!cart.readable && cart.error && (
            <button
              type="button"
              className="text-xs font-semibold text-rose-700 underline cursor-pointer"
              onClick={() => {
                if (window.confirm(t('Kosongkan data keranjang pada perangkat ini?'))) cart.kosongkanRusak();
              }}
            >
              {t('Kosongkan data keranjang')}
            </button>
          )}

          {step === 'cart' && (
            <>
              {cart.items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center">
                  <ShoppingCart className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 text-sm font-bold text-slate-800">{t('Keranjang belanja kosong.')}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {t('Pilih alat kesehatan dari katalog untuk memulai pembelian langsung.')}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {itemRincian.map(({ item, product, sku, hargaSatuan, subtotalBaris, foto }) => (
                    <div
                      key={`${item.productId}::${item.variantId}`}
                      className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5"
                    >
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-100 bg-slate-50 flex items-center justify-center">
                        {foto ? (
                          <img src={foto} alt={product?.nama ?? item.productId} className="h-full w-full object-contain p-1" />
                        ) : (
                          <ShoppingBag className="h-6 w-6 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 leading-snug">
                          {product?.nama ?? item.productId}
                        </p>
                        <p className="mt-0.5 text-2xs font-mono text-slate-500">{sku}</p>
                        <p className="mt-1 text-xs font-bold text-[var(--brand)] tabular-nums">
                          {hargaSatuan !== undefined ? formatRupiah(hargaSatuan) : t('Harga belum tersedia')}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-50">
                            <button
                              type="button"
                              disabled={cart.busy || item.quantity <= 1}
                              aria-label={t('Kurangi jumlah')}
                              onClick={() =>
                                void cart.ubah(
                                  cart.items.map((row) =>
                                    row === item ? { ...row, quantity: row.quantity - 1 } : row
                                  )
                                )
                              }
                              className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-2.5 text-xs font-bold tabular-nums text-slate-900">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={cart.busy}
                              aria-label={t('Tambah jumlah')}
                              onClick={() =>
                                void cart.ubah(
                                  cart.items.map((row) =>
                                    row === item ? { ...row, quantity: row.quantity + 1 } : row
                                  )
                                )
                              }
                              className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                          <div className="flex items-center gap-2">
                            {subtotalBaris !== undefined && (
                              <span className="text-xs font-bold text-slate-900 tabular-nums">
                                {formatRupiah(subtotalBaris)}
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={cart.busy}
                              aria-label={t('Hapus')}
                              onClick={() =>
                                void cart.ubah(
                                  cart.items.filter((row) => row !== item),
                                  true
                                )
                              }
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form id="form-checkout-toko" onSubmit={prosesCheckout} className="space-y-5">
              <button
                type="button"
                onClick={() => setStep('cart')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t('Kembali ke Keranjang')}
              </button>

              {pratinjau && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  {t('Mode pratinjau CMS: pesanan tidak dikirim ke server.')}
                </p>
              )}

              {checkoutError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  {checkoutError}
                </p>
              )}

              {customerAccount ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-2xs text-emerald-900 flex items-center justify-between gap-2">
                  <span>
                    Masuk sebagai <strong>{customerAccount.nama}</strong> — pesanan otomatis terhubung ke Dashboard Pelanggan.
                  </span>
                  <a href="/akun" target="_blank" rel="noopener noreferrer" className="font-bold underline shrink-0">
                    Dashboard
                  </a>
                </div>
              ) : (
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-2xs text-blue-900 flex items-center justify-between gap-2">
                  <span>Punya akun pelanggan? Masuk untuk melacak pesanan di Dashboard Pelanggan.</span>
                  <a href="/akun/masuk" target="_blank" rel="noopener noreferrer" className="font-bold underline shrink-0">
                    Masuk / Daftar
                  </a>
                </div>
              )}

              {/* 1. Data Pembeli & Alamat */}
              <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  1. {t('Data Pembeli & Alamat Pengiriman')}
                </h3>
                {customerAddresses.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-2xs font-semibold text-slate-600">{t('Pilih Alamat Tersimpan')}:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {customerAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() =>
                            setPembeli((prev) => ({
                              ...prev,
                              nama: addr.penerima,
                              telepon: addr.telepon,
                              alamat: addr.alamat,
                              kota: addr.kota,
                              provinsi: addr.provinsi,
                              kodePos: addr.kodePos
                            }))
                          }
                          className="rounded-lg border border-slate-300 bg-slate-50 hover:border-[var(--brand)] hover:bg-white px-2.5 py-1 text-2xs font-semibold text-slate-700 cursor-pointer"
                        >
                          {addr.label}{addr.isUtama ? ' ★' : ''} · {addr.kota}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-2xs font-semibold text-slate-600 mb-1">
                      {t('Nama Penerima')} *
                    </label>
                    <input
                      required
                      maxLength={120}
                      value={pembeli.nama}
                      onChange={(e) => setPembeli({ ...pembeli, nama: e.target.value })}
                      placeholder="Nama lengkap penerima"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-2xs font-semibold text-slate-600 mb-1">
                      {t('Instansi / Perusahaan (Opsional)')}
                    </label>
                    <input
                      maxLength={160}
                      value={pembeli.instansi}
                      onChange={(e) => setPembeli({ ...pembeli, instansi: e.target.value })}
                      placeholder="RS / Klinik / PT (bila ada)"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-2xs font-semibold text-slate-600 mb-1">
                      {t('No. Telepon / WhatsApp')} *
                    </label>
                    <input
                      required
                      maxLength={40}
                      value={pembeli.telepon}
                      onChange={(e) => setPembeli({ ...pembeli, telepon: e.target.value })}
                      placeholder="0812..."
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-2xs font-semibold text-slate-600 mb-1">
                      Email *
                    </label>
                    <input
                      required
                      type="email"
                      maxLength={160}
                      value={pembeli.email}
                      onChange={(e) => setPembeli({ ...pembeli, email: e.target.value })}
                      placeholder="nama@email.com"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-slate-600 mb-1">
                    {t('Alamat Lengkap Pengiriman')} *
                  </label>
                  <textarea
                    required
                    rows={2}
                    maxLength={400}
                    value={pembeli.alamat}
                    onChange={(e) => setPembeli({ ...pembeli, alamat: e.target.value })}
                    placeholder="Jalan, nomor gedung/rumah, RT/RW, kecamatan"
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-2xs font-semibold text-slate-600 mb-1">
                      {t('Kota / Kab.')} *
                    </label>
                    <input
                      required
                      maxLength={100}
                      value={pembeli.kota}
                      onChange={(e) => setPembeli({ ...pembeli, kota: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-2xs font-semibold text-slate-600 mb-1">
                      {t('Provinsi')} *
                    </label>
                    <input
                      required
                      maxLength={100}
                      value={pembeli.provinsi}
                      onChange={(e) => setPembeli({ ...pembeli, provinsi: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-2xs font-semibold text-slate-600 mb-1">
                      {t('Kode Pos')}
                    </label>
                    <input
                      maxLength={20}
                      value={pembeli.kodePos}
                      onChange={(e) => setPembeli({ ...pembeli, kodePos: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>

              {/* 2. Opsi Pengiriman Barang */}
              <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-[var(--brand)]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    2. {t('Opsi Pengiriman Barang')}
                  </h3>
                </div>
                <div className="space-y-2">
                  {pengirimanAktif.map((opsi) => {
                    const selected = tipePengiriman === 'preset' && opsiPresetDipilih?.id === opsi.id;
                    return (
                      <label
                        key={opsi.id}
                        className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                          selected
                            ? 'border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_6%,white)]'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="radio"
                            name="opsi-pengiriman"
                            checked={selected}
                            onChange={() => {
                              setTipePengiriman('preset');
                              setOpsiPengirimanId(opsi.id);
                            }}
                            className="mt-0.5 accent-[var(--brand)]"
                          />
                          <div>
                            <p className="font-bold text-slate-900">{opsi.nama}</p>
                            {opsi.estimasi && <p className="text-2xs text-slate-500">{opsi.estimasi}</p>}
                            {opsi.keterangan && <p className="text-2xs text-slate-500 mt-0.5">{opsi.keterangan}</p>}
                          </div>
                        </div>
                        <span className="font-bold text-slate-900 tabular-nums shrink-0">
                          {opsi.biayaIdr === 0 ? t('Gratis') : formatRupiah(opsi.biayaIdr)}
                        </span>
                      </label>
                    );
                  })}

                  {ec.izinkanPengirimanManual && (
                    <div
                      className={`rounded-xl border p-3 text-xs transition-colors ${
                        tipePengiriman === 'manual'
                          ? 'border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_6%,white)]'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="radio"
                          name="opsi-pengiriman"
                          checked={tipePengiriman === 'manual'}
                          onChange={() => setTipePengiriman('manual')}
                          className="mt-0.5 accent-[var(--brand)]"
                        />
                        <div className="flex-1">
                          <p className="font-bold text-slate-900">{t('Input Opsi Pengiriman Manual')}</p>
                          <p className="text-2xs text-slate-500">
                            {t('Tentukan kurir / ekspedisi pilihan Anda sendiri (mis. JNE Trucking, ekspedisi langganan, atau kurir khusus).')}
                          </p>
                        </div>
                      </label>
                      {tipePengiriman === 'manual' && (
                        <div className="mt-3 pl-6 space-y-2">
                          <input
                            required
                            maxLength={120}
                            value={namaOpsiManual}
                            onChange={(e) => setNamaOpsiManual(e.target.value)}
                            placeholder="Nama kurir / ekspedisi (cth: JNE Trucking / Indah Cargo)"
                            className={inputCls}
                          />
                          <div className="grid sm:grid-cols-2 gap-2">
                            <input
                              maxLength={80}
                              value={estimasiManual}
                              onChange={(e) => setEstimasiManual(e.target.value)}
                              placeholder="Estimasi / layanan (opsional)"
                              className={inputCls}
                            />
                            <input
                              maxLength={240}
                              value={catatanPengiriman}
                              onChange={(e) => setCatatanPengiriman(e.target.value)}
                              placeholder="Catatan pengiriman (opsional)"
                              className={inputCls}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Metode Pembayaran */}
              <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-[var(--brand)]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    3. {t('Metode Pembayaran')}
                  </h3>
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  {ec.transferBankAktif && (
                    <button
                      type="button"
                      onClick={() => setMetodePembayaran('transfer_bank')}
                      className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs cursor-pointer transition-colors ${
                        metodePembayaran === 'transfer_bank'
                          ? 'border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_8%,white)] text-slate-900 font-bold'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold'
                      }`}
                    >
                      <Building2 className="h-4 w-4 text-[var(--brand)] shrink-0" />
                      <span>{t('Transfer Bank')}</span>
                    </button>
                  )}
                  {ec.qrisAktif && (
                    <button
                      type="button"
                      onClick={() => setMetodePembayaran('qris')}
                      className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs cursor-pointer transition-colors ${
                        metodePembayaran === 'qris'
                          ? 'border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_8%,white)] text-slate-900 font-bold'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold'
                      }`}
                    >
                      <QrCode className="h-4 w-4 text-[var(--brand)] shrink-0" />
                      <span>QRIS</span>
                    </button>
                  )}
                </div>

                {metodePembayaran === 'transfer_bank' && ec.transferBankAktif && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5 text-xs">
                    {rekeningAktif.length > 0 ? (
                      <div className="space-y-2">
                        <p className="text-2xs font-bold text-slate-700">{t('Pilih Rekening Tujuan Transfer')}:</p>
                        {rekeningAktif.map((rek) => (
                          <label
                            key={rek.id}
                            className={`flex items-center justify-between gap-2 rounded-lg border bg-white p-2.5 cursor-pointer ${
                              rekeningId === rek.id ? 'border-[var(--brand)]' : 'border-slate-200'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              <input
                                type="radio"
                                name="rekening-bank"
                                checked={rekeningId === rek.id}
                                onChange={() => setRekeningId(rek.id)}
                                className="mt-0.5 accent-[var(--brand)]"
                              />
                              <div>
                                <p className="font-bold text-slate-900">{rek.namaBank} · <span className="font-mono">{rek.nomorRekening}</span></p>
                                <p className="text-2xs text-slate-600">a.n. {rek.atasNama}</p>
                                {rek.catatan && <p className="text-2xs text-slate-500 mt-0.5">{rek.catatan}</p>}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                void salinRekening(rek.id, rek.nomorRekening);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-2xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                            >
                              {copiedBankId === rek.id ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                              {copiedBankId === rek.id ? t('Tersalin') : t('Salin')}
                            </button>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className="text-2xs text-slate-600">
                        {t('Rekening tujuan akan dikonfirmasikan pada ringkasan pesanan oleh tim penjualan.')}
                      </p>
                    )}
                    <div>
                      <label className="block text-2xs font-semibold text-slate-600 mb-1">
                        {t('Nomor Referensi / Berita Transfer (Opsional)')}
                      </label>
                      <input
                        maxLength={160}
                        value={referensiPembayaran}
                        onChange={(e) => setReferensiPembayaran(e.target.value)}
                        placeholder="Isi jika sudah melakukan transfer (mis. TRF-123456)"
                        className={inputCls}
                      />
                    </div>
                  </div>
                )}

                {metodePembayaran === 'qris' && ec.qrisAktif && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">QRIS · {ec.qrisMerchantNama}</span>
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-2xs font-bold text-blue-800">QRIS</span>
                    </div>
                    {qrisImageSrc ? (
                      <div className="mx-auto max-w-[220px] rounded-xl border border-slate-200 bg-white p-2">
                        <img src={qrisImageSrc} alt={`QRIS ${ec.qrisMerchantNama}`} className="w-full h-auto object-contain" />
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-2xs text-slate-500">
                        <QrCode className="mx-auto h-10 w-10 text-slate-400 mb-1.5" />
                        {t('Kode QRIS merchant ditampilkan setelah diunggah pada CMS Website.')}
                      </div>
                    )}
                    {ec.qrisCatatan && <p className="text-2xs text-slate-600">{ec.qrisCatatan}</p>}
                    <div>
                      <label className="block text-2xs font-semibold text-slate-600 mb-1">
                        {t('Nomor Referensi / ID Transaksi QRIS (Opsional)')}
                      </label>
                      <input
                        maxLength={160}
                        value={referensiPembayaran}
                        onChange={(e) => setReferensiPembayaran(e.target.value)}
                        placeholder="Isi kode referensi pembayaran QRIS bila sudah membayar"
                        className={inputCls}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 4. Kode Promo / Kupon (Bagisto CartRule) */}
              <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-[var(--brand)]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    4. {t('Kode Promo / Kupon (Opsional)')}
                  </h3>
                </div>
                <div className="flex gap-2">
                  <input
                    maxLength={40}
                    value={kodeKuponInput}
                    onChange={(e) => setKodeKuponInput(e.target.value.toUpperCase())}
                    placeholder={t('Masukkan kode promo')}
                    className={`${inputCls} font-mono uppercase`}
                  />
                  <button
                    type="button"
                    disabled={!kodeKuponInput.trim() || kuponBusy || pratinjau}
                    onClick={() => void terapkanKupon()}
                    className="rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-bold text-white disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    {kuponBusy ? '…' : t('Terapkan')}
                  </button>
                </div>
                {kuponError && <p className="text-2xs text-rose-700 font-medium">{kuponError}</p>}
                {kuponAktif?.kodeKupon && diskonKupon > 0 && (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-2xs text-emerald-900">
                    <span>
                      {t('Kupon aktif')}: <strong className="font-mono">{kuponAktif.kodeKupon}</strong> (−{formatRupiah(diskonKupon)})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setKuponAktif(null);
                        setKodeKuponInput('');
                      }}
                      className="font-bold text-rose-700 hover:underline cursor-pointer"
                    >
                      {t('Hapus')}
                    </button>
                  </div>
                )}
              </div>

              {ec.catatanCheckout && (
                <p className="text-2xs text-slate-500 leading-relaxed">{ec.catatanCheckout}</p>
              )}
            </form>
          )}

          {step === 'success' && pesananBerhasil && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-950">
                  <p className="font-bold text-sm">{t('Pesanan Anda Berhasil Dicatat')}</p>
                  <p className="mt-1">
                    {t('Nomor Pesanan')}: <span className="font-mono font-bold">{pesananBerhasil.nomorPesanan}</span>
                  </p>
                  {pesananBerhasil.invoice && (
                    <p className="mt-0.5">
                      Invoice: <span className="font-mono font-bold">{pesananBerhasil.invoice.nomor}</span> ({pesananBerhasil.invoice.status})
                    </p>
                  )}
                  <p className="mt-0.5 text-emerald-800">
                    Status: <strong>{pesananBerhasil.status}</strong>
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-900">{t('Ringkasan Pembayaran & Pengiriman')}</h3>
                  <button
                    type="button"
                    onClick={() => cetakInvoicePesanan(pesananBerhasil, cfg.identitas.nama)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 text-2xs font-bold text-slate-700 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {t('Cetak Invoice')}
                  </button>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{t('Metode Pembayaran')}</span>
                  <span className="font-semibold text-slate-900">
                    {pesananBerhasil.metodePembayaran === 'transfer_bank' ? 'Transfer Bank' : 'QRIS'}
                  </span>
                </div>
                {pesananBerhasil.rekeningTujuan && (
                  <div className="rounded-xl bg-slate-50 p-2.5 text-2xs text-slate-700">
                    Transfer ke <strong>{pesananBerhasil.rekeningTujuan.namaBank}</strong> ·{' '}
                    <span className="font-mono font-bold">{pesananBerhasil.rekeningTujuan.nomorRekening}</span> a.n.{' '}
                    {pesananBerhasil.rekeningTujuan.atasNama}
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>{t('Pengiriman')}</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {pesananBerhasil.pengiriman.namaOpsi}
                    {pesananBerhasil.pengiriman.tipe === 'manual' ? ' (Manual)' : ''}
                  </span>
                </div>
                {typeof pesananBerhasil.diskonIdr === 'number' && pesananBerhasil.diskonIdr > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>{t('Diskon Promo')} ({pesananBerhasil.kodeKupon})</span>
                    <span className="tabular-nums font-semibold">-{formatRupiah(pesananBerhasil.diskonIdr)}</span>
                  </div>
                )}
                {typeof pesananBerhasil.pajakIdr === 'number' && pesananBerhasil.pajakIdr > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>PPN ({pesananBerhasil.pajakPersen ?? 0}%)</span>
                    <span className="tabular-nums">{formatRupiah(pesananBerhasil.pajakIdr)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-100 pt-2 font-bold text-slate-900 text-sm">
                  <span>{t('Total Pembayaran')}</span>
                  <span className="tabular-nums text-[var(--brand)]">{formatRupiah(pesananBerhasil.totalIdr)}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Drawer */}
        <div className="border-t border-slate-200 bg-slate-50 px-5 py-4">
          {step === 'cart' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">{t('Subtotal Produk')}</span>
                <span className="text-base font-bold text-slate-900 tabular-nums">
                  {formatRupiah(subtotalProduk)}
                </span>
              </div>
              <button
                type="button"
                disabled={cart.items.length === 0 || !semuaPunyaHarga}
                onClick={() => setStep('checkout')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--brand)] px-5 py-2.5 text-xs font-bold text-white hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)] disabled:opacity-50 cursor-pointer"
              >
                {t('Lanjut ke Pembayaran (Checkout)')}
                <ArrowRight className="h-4 w-4" />
              </button>
              {cart.items.length > 0 && !semuaPunyaHarga && (
                <p className="text-2xs text-amber-700 text-center">
                  {t('Sebagian item belum memiliki harga jual nominal. Silakan periksa item keranjang.')}
                </p>
              )}
            </div>
          )}

          {step === 'checkout' && (
            <div className="space-y-3">
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>{t('Subtotal Produk')}</span>
                  <span className="tabular-nums">{formatRupiah(subtotalProduk)}</span>
                </div>
                {diskonKupon > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>{t('Diskon Promo')} ({kuponAktif?.kodeKupon})</span>
                    <span className="tabular-nums font-semibold">-{formatRupiah(diskonKupon)}</span>
                  </div>
                )}
                {pajakIdr > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>PPN ({pajakPersen}%)</span>
                    <span className="tabular-nums">{formatRupiah(pajakIdr)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>{t('Ongkos Kirim')}</span>
                  <span className="tabular-nums">
                    {tipePengiriman === 'manual'
                      ? t('Manual (Konfirmasi Ongkir)')
                      : biayaPengiriman === 0
                        ? t('Gratis')
                        : formatRupiah(biayaPengiriman)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-900">
                  <span>{t('Total Pembayaran')}</span>
                  <span className="tabular-nums text-[var(--brand)]">{formatRupiah(totalBayar)}</span>
                </div>
              </div>
              <button
                type="submit"
                form="form-checkout-toko"
                disabled={pratinjau || submitBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--brand)] px-5 py-2.5 text-xs font-bold text-white hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)] disabled:opacity-50 cursor-pointer"
              >
                {submitBusy ? t('Memproses pesanan…') : t('Buat Pesanan & Bayar')}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {step === 'success' && (
            <div className="flex flex-col sm:flex-row gap-2">
              <a
                href="/akun/pesanan"
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 text-center rounded-full border border-[var(--brand)] bg-white px-5 py-2.5 text-xs font-bold text-[var(--brand)] hover:bg-slate-50"
              >
                {t('Lihat di Dashboard Pelanggan')}
              </a>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-full bg-[var(--brand)] px-5 py-2.5 text-xs font-bold text-white hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)] cursor-pointer"
              >
                {t('Lanjut Belanja')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Modal Lacak Pesanan & Konfirmasi Pembayaran Publik (ala Bagisto Order Tracking). */
export function OrderTrackingModal({
  open,
  onClose
}: {
  open: boolean;
  onClose: () => void;
}) {
  const bahasa = useWebsiteLanguage();
  const t = (text: string) => translateWebsiteUi(text, bahasa);
  const [nomorPesanan, setNomorPesanan] = useState('');
  const [kontak, setKontak] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<PesananEcommerceWebsite | null>(null);
  const [refInput, setRefInput] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmMsg, setConfirmMsg] = useState('');

  if (!open) return null;

  const cariPesanan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    setConfirmMsg('');
    try {
      const found = await lacakPesananToko(nomorPesanan.trim(), kontak.trim());
      setOrder(found);
      setRefInput(found.referensiPembayaran ?? '');
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : 'Pesanan tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  };

  const kirimKonfirmasi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || confirmBusy) return;
    setConfirmBusy(true);
    setError('');
    setConfirmMsg('');
    try {
      const updated = await konfirmasiPembayaranToko(order.nomorPesanan, kontak.trim(), refInput.trim());
      setOrder(updated);
      setConfirmMsg(t('Konfirmasi pembayaran berhasil dikirim. Tim kami akan segera memverifikasi.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim konfirmasi pembayaran.');
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('Lacak Pesanan')}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <PackageSearch className="h-5 w-5 text-[var(--brand)]" />
            <h2 className="text-sm font-bold text-slate-900">{t('Lacak Pesanan & Konfirmasi Bayar')}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Tutup')} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <form onSubmit={cariPesanan} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-2xs font-semibold text-slate-600 mb-1">{t('Nomor Pesanan')} *</label>
                <input
                  required
                  value={nomorPesanan}
                  onChange={(e) => setNomorPesanan(e.target.value.toUpperCase())}
                  placeholder="ORD-202612-XXXXXX"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono uppercase outline-none focus:border-[var(--brand)]"
                />
              </div>
              <div>
                <label className="block text-2xs font-semibold text-slate-600 mb-1">{t('Email atau No. Telepon')} *</label>
                <input
                  required
                  value={kontak}
                  onChange={(e) => setKontak(e.target.value)}
                  placeholder="email@domain.com / 0812..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[var(--brand)]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[var(--brand)] hover:bg-[color-mix(in_srgb,var(--brand)_85%,black)] py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {loading ? t('Mencari pesanan…') : t('Lacak Pesanan')}
            </button>
          </form>

          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-800">{error}</p>}
          {confirmMsg && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-900">{confirmMsg}</p>}

          {order && (
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-bold text-slate-900">{order.nomorPesanan}</p>
                  {order.invoice && (
                    <p className="text-2xs text-slate-500 font-mono">
                      {order.invoice.nomor} · {order.invoice.status}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-2xs font-bold text-blue-800">
                    {order.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => cetakInvoicePesanan(order)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 text-2xs font-bold text-slate-700 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Invoice
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                {order.items.map((it) => (
                  <div key={`${it.productId}-${it.variantId}`} className="flex justify-between gap-2">
                    <span className="text-slate-700">{it.nama} × {it.quantity} {it.satuan}</span>
                    <span className="font-semibold text-slate-900 tabular-nums">{formatRupiah(it.lineTotalIdr)}</span>
                  </div>
                ))}
                <div className="border-t border-slate-200 pt-1.5 flex justify-between font-bold text-slate-900">
                  <span>{t('Total Pembayaran')}</span>
                  <span className="tabular-nums text-[var(--brand)]">{formatRupiah(order.totalIdr)}</span>
                </div>
                <p className="text-2xs text-slate-600 pt-1">
                  {t('Pengiriman')}: <strong>{order.pengiriman.namaOpsi}</strong>
                  {order.pengiriman.nomorResi ? ` · Resi: ${order.pengiriman.nomorResi}` : ''}
                </p>
              </div>

              {['Menunggu Pembayaran', 'Menunggu Verifikasi Pembayaran'].includes(order.status) && (
                <form onSubmit={kirimKonfirmasi} className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2">
                  <p className="font-bold text-slate-900">{t('Konfirmasi Pembayaran')}</p>
                  <p className="text-2xs text-slate-600">
                    {t('Masukkan nomor referensi transfer bank / ID transaksi QRIS agar tim kami dapat memverifikasi pesanan Anda.')}
                  </p>
                  <div className="flex gap-2">
                    <input
                      required
                      minLength={3}
                      maxLength={160}
                      value={refInput}
                      onChange={(e) => setRefInput(e.target.value)}
                      placeholder="Contoh: TRF-20261209-001"
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[var(--brand)]"
                    />
                    <button
                      type="submit"
                      disabled={confirmBusy}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {confirmBusy ? '…' : t('Kirim')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Panel ringkas kompatibel bila dirender inline. */
export function CommerceCartPanel({
  products: _products,
  cart,
  onOpenDrawer
}: {
  products: ProdukWebsite[];
  cart: ReturnType<typeof useCommerceCart>;
  onOpenDrawer?: () => void;
}) {
  const bahasa = useWebsiteLanguage();
  const t = (text: string) => translateWebsiteUi(text, bahasa);
  const [trackingOpen, setTrackingOpen] = useState(false);

  return (
    <>
      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          <ShoppingCart className="h-4 w-4 text-[var(--brand)]" />
          <span className="font-bold text-slate-900">
            {t('Keranjang belanja')} ({cart.totalUnit} {t('item')})
          </span>
          {cart.quote && cart.items.length > 0 && (
            <span className="font-bold text-[var(--brand)] tabular-nums">
              · {formatRupiah(cart.quote.subtotalIdr)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTrackingOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <PackageSearch className="h-3.5 w-3.5 text-[var(--brand)]" />
            {t('Lacak Pesanan')}
          </button>
          {onOpenDrawer && cart.items.length > 0 && (
            <button
              type="button"
              onClick={onOpenDrawer}
              className="rounded-full bg-[var(--brand)] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {t('Lihat Keranjang & Checkout')}
            </button>
          )}
        </div>
      </div>
      <OrderTrackingModal open={trackingOpen} onClose={() => setTrackingOpen(false)} />
    </>
  );
}
