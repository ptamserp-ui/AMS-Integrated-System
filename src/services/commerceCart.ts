import type { MetodePembayaranEcommerce, PesananEcommerceWebsite } from '../types';
import { getCustomerAccessToken } from './customerPortal';

export interface CommerceCartItem {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface CommerceQuote {
  items: Array<CommerceCartItem & { name: string; sku: string; priceIdr: number; lineTotalIdr: number }>;
  subtotalIdr: number;
  discountIdr: number;
  totalIdr: number;
  reserved: false;
}

export const COMMERCE_CART_STORAGE_KEY = 'ams_commerce_cart_v1';

export class CommerceCartChangedError extends Error {
  constructor() {
    super('Keranjang berubah di tab lain. Periksa kembali sebelum mengubahnya.');
  }
}

export class CommerceCartDataError extends Error {
  constructor(message = 'Data keranjang pada perangkat tidak valid.') {
    super(message);
  }
}

export function bacaKeranjangToko(): CommerceCartItem[] {
  const raw = localStorage.getItem(COMMERCE_CART_STORAGE_KEY);
  if (raw === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    if (error instanceof SyntaxError) throw new CommerceCartDataError();
    throw error;
  }
  if (!Array.isArray(data) || data.length > 30 || !data.every((item: unknown) =>
    item && typeof item === 'object' && !Array.isArray(item) &&
    'productId' in item && typeof item.productId === 'string' && item.productId.length > 0 &&
    'variantId' in item && typeof item.variantId === 'string' &&
    'quantity' in item && typeof item.quantity === 'number' && Number.isSafeInteger(item.quantity) &&
    item.quantity >= 1 && item.quantity <= 1000000 &&
    Object.keys(item).every((key) => ['productId', 'variantId', 'quantity'].includes(key))
  )) throw new CommerceCartDataError('Data keranjang pada perangkat tidak valid; jangan lanjutkan checkout.');
  const items: CommerceCartItem[] = data;
  if (new Set(items.map((item) => JSON.stringify([item.productId, item.variantId]))).size !== items.length) {
    throw new CommerceCartDataError('Data keranjang pada perangkat memiliki item ganda.');
  }
  return items;
}

export function simpanKeranjangToko(items: CommerceCartItem[], expected?: CommerceCartItem[]): void {
  if (expected && JSON.stringify(bacaKeranjangToko()) !== JSON.stringify(expected)) {
    throw new CommerceCartChangedError();
  }
  localStorage.setItem(COMMERCE_CART_STORAGE_KEY, JSON.stringify(items));
}

export async function validasiKeranjangToko(items: CommerceCartItem[]): Promise<CommerceQuote> {
  const response = await fetch('/api/store/cart/quote', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items })
  });
  const data: unknown = await response.json();
  if (!response.ok) {
    throw new Error(data && typeof data === 'object' && 'pesan' in data && typeof data.pesan === 'string'
      ? data.pesan : 'Validasi keranjang tidak tersedia.');
  }
  if (!data || typeof data !== 'object' ||
      !('items' in data) || !Array.isArray(data.items) ||
      !('subtotalIdr' in data) || typeof data.subtotalIdr !== 'number' || !Number.isSafeInteger(data.subtotalIdr) ||
      !('discountIdr' in data) || data.discountIdr !== 0 ||
      !('totalIdr' in data) || typeof data.totalIdr !== 'number' || !Number.isSafeInteger(data.totalIdr) ||
      !('reserved' in data) || data.reserved !== false ||
      data.items.length !== items.length ||
      !data.items.every((item: unknown): item is CommerceQuote['items'][number] => Boolean(item && typeof item === 'object' &&
        'productId' in item && typeof item.productId === 'string' &&
        'variantId' in item && typeof item.variantId === 'string' &&
        'quantity' in item && typeof item.quantity === 'number' && Number.isSafeInteger(item.quantity) &&
        'name' in item && typeof item.name === 'string' &&
        'sku' in item && typeof item.sku === 'string' &&
        'priceIdr' in item && typeof item.priceIdr === 'number' && Number.isSafeInteger(item.priceIdr) &&
        'lineTotalIdr' in item && typeof item.lineTotalIdr === 'number' && Number.isSafeInteger(item.lineTotalIdr)))
  ) throw new Error('Jawaban validasi keranjang tidak valid.');
  let total = 0;
  for (let index = 0; index < items.length; index += 1) {
    const line = data.items[index];
    const requested = items[index];
    if (line.productId !== requested.productId || line.variantId !== requested.variantId ||
        line.quantity !== requested.quantity || line.priceIdr < 0 ||
        line.lineTotalIdr !== line.priceIdr * line.quantity) {
      throw new Error('Jawaban validasi keranjang tidak sesuai permintaan.');
    }
    total += line.lineTotalIdr;
    if (!Number.isSafeInteger(total)) throw new Error('Nilai keranjang tidak valid.');
  }
  if (total !== data.subtotalIdr || total !== data.totalIdr) throw new Error('Total keranjang tidak valid.');
  return {
    items: data.items,
    subtotalIdr: data.subtotalIdr,
    discountIdr: data.discountIdr,
    totalIdr: data.totalIdr,
    reserved: false
  };
}

export interface CheckoutTokoPayload {
  requestId: string;
  items: CommerceCartItem[];
  metodePembayaran: MetodePembayaranEcommerce;
  rekeningId?: string;
  referensiPembayaran?: string;
  kodeKupon?: string;
  pengiriman:
    | { tipe: 'preset'; opsiId: string; catatan?: string }
    | { tipe: 'manual'; namaOpsi: string; estimasi?: string; catatan?: string };
  pembeli: {
    nama: string;
    instansi?: string;
    telepon: string;
    email: string;
    alamat: string;
    kota: string;
    provinsi: string;
    kodePos?: string;
    catatan?: string;
  };
}

export interface RingkasanKuponToko {
  subtotalIdr: number;
  kodeKupon?: string;
  diskonIdr: number;
  pajakPersen: number;
  pajakIdr: number;
  biayaPengirimanIdr: number;
  totalIdr: number;
}

export async function validasiKuponToko(
  kode: string,
  subtotalIdr: number,
  biayaPengirimanIdr: number
): Promise<RingkasanKuponToko> {
  const response = await fetch('/api/store/coupon/validate', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kode, subtotalIdr, biayaPengirimanIdr })
  });
  const data = (await response.json().catch(() => null)) as { ok?: boolean; summary?: RingkasanKuponToko; pesan?: string } | null;
  if (!response.ok || !data?.ok || !data.summary) {
    throw new Error(data?.pesan || 'Kode promo tidak valid.');
  }
  return data.summary;
}

export async function lacakPesananToko(nomorPesanan: string, kontak: string): Promise<PesananEcommerceWebsite> {
  const response = await fetch('/api/store/orders/track', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nomorPesanan, kontak })
  });
  const data = (await response.json().catch(() => null)) as { ok?: boolean; order?: PesananEcommerceWebsite; pesan?: string } | null;
  if (!response.ok || !data?.ok || !data.order) {
    throw new Error(data?.pesan || 'Pesanan tidak ditemukan.');
  }
  return data.order;
}

export async function konfirmasiPembayaranToko(
  nomorPesanan: string,
  kontak: string,
  referensiPembayaran: string
): Promise<PesananEcommerceWebsite> {
  const response = await fetch('/api/store/orders/confirm-payment', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nomorPesanan, kontak, referensiPembayaran })
  });
  const data = (await response.json().catch(() => null)) as { ok?: boolean; order?: PesananEcommerceWebsite; pesan?: string } | null;
  if (!response.ok || !data?.ok || !data.order) {
    throw new Error(data?.pesan || 'Gagal mengirim konfirmasi pembayaran.');
  }
  return data.order;
}

export async function kirimCheckoutToko(payload: CheckoutTokoPayload): Promise<PesananEcommerceWebsite> {
  const accessToken = getCustomerAccessToken();
  const response = await fetch('/api/store/checkout', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
    },
    body: JSON.stringify(payload)
  });
  const data = (await response.json().catch(() => null)) as { ok?: boolean; order?: PesananEcommerceWebsite; pesan?: string } | null;
  if (!response.ok || !data?.ok || !data.order) {
    throw new Error(data?.pesan || 'Checkout gagal diproses. Silakan periksa isian Anda dan coba lagi.');
  }
  return data.order;
}
