import { useEffect, useRef, useState } from 'react';
import type { ProdukWebsite } from '../../../../types';
import { formatRupiah } from '../../../../utils/payroll';
import {
  bacaKeranjangToko, CommerceCartChangedError, CommerceCartDataError, COMMERCE_CART_STORAGE_KEY, simpanKeranjangToko, validasiKeranjangToko,
  type CommerceCartItem, type CommerceQuote
} from '../../../../services/commerceCart';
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
        }).catch((failure: unknown) => {
          if (active && version === versionRef.current) setError(failure instanceof Error ? failure.message : 'Validasi keranjang gagal.');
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

  const ubah = async (next: CommerceCartItem[], allowRemoval = false) => {
    if (!readable || busyRef.current) return;
    busyRef.current = true;
    const version = versionRef.current;
    setBusy(true);
    setQuote(null);
    setError('');
    let result: CommerceQuote | null = null;
    let warning = '';
    try {
      result = await validasiKeranjangToko(next);
    } catch (failure) {
      warning = failure instanceof Error ? failure.message : 'Validasi keranjang gagal.';
      if (!allowRemoval) {
        if (version === versionRef.current) setError(warning);
        setBusy(false);
        busyRef.current = false;
        return;
      }
    }
    try {
      if (version !== versionRef.current) {
        throw new CommerceCartChangedError();
      }
      simpanKeranjangToko(next, items);
      setItems(next);
      setQuote(result);
      if (warning) setError(`Item dihapus, tetapi keranjang belum tervalidasi: ${warning}`);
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
    } catch (failure) {
      if (version === versionRef.current) setError(failure instanceof Error ? failure.message : 'Validasi keranjang gagal.');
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
  return { items, quote, error, busy, readable, tambah, ubah, refresh, kosongkanRusak };
}

export function CommerceCartPanel({
  products, cart
}: {
  products: ProdukWebsite[];
  cart: ReturnType<typeof useCommerceCart>;
}) {
  const [open, setOpen] = useState(false);
  const bahasa = useWebsiteLanguage();
  const t = (text: string) => translateWebsiteUi(text, bahasa);
  return (
    <div className="mt-6 rounded-2xl border border-blue-200 bg-white p-4">
      <button type="button" onClick={() => {
        if (!open) void cart.refresh();
        setOpen((value) => !value);
      }}
        className="rounded-lg bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white">
        {t('Keranjang belanja')} ({cart.items.reduce((total, item) => total + item.quantity, 0)})
      </button>
      {cart.error && <p role="alert" className="mt-2 text-xs text-rose-700">{t(cart.error)}</p>}
      {!cart.readable && cart.error && (
        <button type="button" className="mt-2 text-xs font-semibold text-rose-700 underline"
          onClick={() => {
            if (window.confirm(t('Kosongkan data keranjang pada perangkat ini?'))) cart.kosongkanRusak();
          }}>
          {t('Kosongkan data keranjang')}
        </button>
      )}
      {open && (
        <div className="mt-3 space-y-3">
          <p className="text-xs text-slate-600">{t('Keranjang ini tidak mereservasi stok. Checkout belum tersedia.')}</p>
          {cart.items.length === 0 && <p className="text-xs text-slate-600">{t('Keranjang belanja kosong.')}</p>}
          {cart.items.map((item) => {
            const product = products.find((candidate) => candidate.id === item.productId);
            const variant = product?.varianSku?.find((candidate) => candidate.id === item.variantId);
            const line = cart.quote?.items.find((candidate) =>
              candidate.productId === item.productId && candidate.variantId === item.variantId);
            return (
              <div key={JSON.stringify([item.productId, item.variantId])}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{product?.nama ?? item.productId}</p>
                  <p className="text-slate-500">{variant?.kodeSKU ?? item.variantId}</p>
                  {line && <p>{formatRupiah(line.priceIdr)} × {line.quantity} = {formatRupiah(line.lineTotalIdr)}</p>}
                </div>
                <button type="button" disabled={cart.busy || item.quantity <= 1}
                  aria-label={t('Kurangi jumlah')} className="rounded border px-2 py-1 disabled:opacity-50"
                  onClick={() => void cart.ubah(cart.items.map((row) => row === item ? { ...row, quantity: row.quantity - 1 } : row))}>−</button>
                <span>{item.quantity}</span>
                <button type="button" disabled={cart.busy}
                  aria-label={t('Tambah jumlah')} className="rounded border px-2 py-1 disabled:opacity-50"
                  onClick={() => void cart.ubah(cart.items.map((row) => row === item ? { ...row, quantity: row.quantity + 1 } : row))}>+</button>
                <button type="button" disabled={cart.busy}
                  className="rounded border px-2 py-1 disabled:opacity-50"
                  onClick={() => void cart.ubah(cart.items.filter((row) => row !== item), true)}>{t('Hapus')}</button>
              </div>
            );
          })}
          <p className="text-xs font-semibold">
            {t('Subtotal')}: {cart.quote ? formatRupiah(cart.quote.subtotalIdr) : t('Belum tervalidasi')}
          </p>
          {cart.items.length > 0 && !cart.quote && (
            <button type="button" disabled={cart.busy} onClick={() => void cart.refresh()}
              className="text-xs font-semibold text-[var(--brand)] underline disabled:opacity-50">
              {t('Perbarui subtotal')}
            </button>
          )}
          {cart.quote && <p className="text-xs text-slate-500">{t('Harga dan stok dapat berubah setelah validasi.')}</p>}
          <p className="text-xs text-slate-500">{t('Kupon belum tersedia.')}</p>
        </div>
      )}
    </div>
  );
}
