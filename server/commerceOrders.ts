import crypto from 'node:crypto';
import type {
  KonfigurasiSitus,
  KuponEcommerceWebsite,
  MetodePembayaranEcommerce,
  PengaturanEcommerceWebsite,
  PesananEcommerceWebsite,
  ProdukWebsite
} from '../src/types';
import { ecommerceEfektif, hargaProdukEcommerce } from '../src/utils/websitePrimitives';
import { terapkanVarianProduk } from '../src/utils/productCatalogPrimitives';
import { CartValidationError, type CommerceInventory } from './commerceCart';

export const KUNCI_PESANAN_WEBSITE = 'sales_website_orders';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v && typeof v === 'object' && !Array.isArray(v));

function text(v: unknown, max: number, required = false): string {
  if (typeof v !== 'string') {
    if (required) throw new CartValidationError('INVALID_INPUT', 'Kolom wajib tidak valid.');
    return '';
  }
  const trimmed = v.trim();
  if (required && !trimmed) {
    throw new CartValidationError('INVALID_INPUT', 'Mohon lengkapi seluruh kolom wajib.');
  }
  if (trimmed.length > max) {
    throw new CartValidationError('INVALID_INPUT', `Panjang teks melebihi batas (${max} karakter).`);
  }
  return trimmed;
}

export function normalisasiTelepon(v: string): string {
  const digits = v.replace(/[^0-9]/g, '');
  if (digits.startsWith('62')) return `0${digits.slice(2)}`;
  return digits;
}

export function validasiKuponEcommerce(
  kodeRaw: string,
  subtotalIdr: number,
  ec: PengaturanEcommerceWebsite,
  now = new Date()
): { kupon: KuponEcommerceWebsite; diskonIdr: number } {
  const kode = kodeRaw.trim().toUpperCase();
  if (!kode || kode.length > 40) {
    throw new CartValidationError('INVALID_COUPON', 'Kode promo tidak valid.');
  }
  const daftar = Array.isArray(ec.kuponPromo) ? ec.kuponPromo : [];
  const kupon = daftar.find((k) => k.isActive && k.kode.trim().toUpperCase() === kode);
  if (!kupon) {
    throw new CartValidationError('COUPON_NOT_FOUND', 'Kode promo tidak ditemukan atau sedang tidak aktif.');
  }
  if (kupon.berlakuSampai) {
    const expiry = Date.parse(kupon.berlakuSampai);
    if (!Number.isNaN(expiry) && expiry < now.getTime()) {
      throw new CartValidationError('COUPON_EXPIRED', 'Masa berlaku kode promo telah berakhir.');
    }
  }
  if (typeof kupon.minBelanjaIdr === 'number' && kupon.minBelanjaIdr > 0 && subtotalIdr < kupon.minBelanjaIdr) {
    throw new CartValidationError(
      'COUPON_MIN_SPEND',
      `Minimal belanja untuk kode promo ini adalah Rp ${kupon.minBelanjaIdr.toLocaleString('id-ID')}.`
    );
  }
  let diskonIdr = kupon.tipe === 'persen'
    ? Math.round((subtotalIdr * Math.min(100, Math.max(0, kupon.nilai))) / 100)
    : Math.max(0, Math.floor(kupon.nilai));
  if (typeof kupon.maksDiskonIdr === 'number' && kupon.maksDiskonIdr > 0) {
    diskonIdr = Math.min(diskonIdr, Math.floor(kupon.maksDiskonIdr));
  }
  diskonIdr = Math.min(diskonIdr, subtotalIdr);
  return { kupon, diskonIdr };
}

export function hitungRingkasanCheckout(
  subtotalIdr: number,
  biayaPengirimanIdr: number,
  ec: PengaturanEcommerceWebsite,
  kodeKupon?: string,
  now = new Date()
) {
  let diskonIdr = 0;
  let kodeAktif: string | undefined;
  if (kodeKupon && kodeKupon.trim()) {
    const validated = validasiKuponEcommerce(kodeKupon, subtotalIdr, ec, now);
    diskonIdr = validated.diskonIdr;
    kodeAktif = validated.kupon.kode.trim().toUpperCase();
  }
  const dasarPajak = Math.max(0, subtotalIdr - diskonIdr);
  const pajakPersen = typeof ec.pajakPersen === 'number' && Number.isFinite(ec.pajakPersen) && ec.pajakPersen > 0 && ec.pajakPersen <= 100
    ? ec.pajakPersen
    : 0;
  const pajakIdr = pajakPersen > 0 ? Math.round((dasarPajak * pajakPersen) / 100) : 0;
  const totalIdr = dasarPajak + pajakIdr + biayaPengirimanIdr;
  if (!Number.isSafeInteger(totalIdr)) {
    throw new CartValidationError('INVALID_CART', 'Total transaksi terlalu besar.');
  }
  return {
    subtotalIdr,
    ...(kodeAktif ? { kodeKupon: kodeAktif } : {}),
    diskonIdr,
    pajakPersen,
    pajakIdr,
    biayaPengirimanIdr,
    totalIdr
  };
}

export function buatPesananEcommerce(
  input: unknown,
  snapshot: KonfigurasiSitus,
  catalog: ProdukWebsite[],
  inventory?: CommerceInventory,
  now = new Date()
): PesananEcommerceWebsite {
  if (!isRecord(input)) {
    throw new CartValidationError('INVALID_CHECKOUT', 'Data checkout tidak valid.');
  }

  const ec = ecommerceEfektif(snapshot);
  if (!ec.aktif) {
    throw new CartValidationError('ECOMMERCE_DISABLED', 'Penjualan langsung e-commerce sedang dinonaktifkan.', 503);
  }

  const requestId = text(input.requestId, 36, true).toLowerCase();
  if (!UUID_PATTERN.test(requestId)) {
    throw new CartValidationError('INVALID_REQUEST_ID', 'ID permintaan checkout tidak valid.');
  }

  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 30) {
    throw new CartValidationError('INVALID_CART', 'Keranjang belanja harus berisi 1 sampai 30 item.');
  }

  // Pembeli
  if (!isRecord(input.pembeli)) {
    throw new CartValidationError('INVALID_BUYER', 'Data pembeli dan alamat pengiriman wajib diisi.');
  }
  const nama = text(input.pembeli.nama, 120, true);
  const instansi = text(input.pembeli.instansi, 160);
  const telepon = text(input.pembeli.telepon, 40, true);
  const email = text(input.pembeli.email, 160, true);
  if (!EMAIL_PATTERN.test(email)) {
    throw new CartValidationError('INVALID_EMAIL', 'Format alamat email tidak valid.');
  }
  const alamat = text(input.pembeli.alamat, 400, true);
  const kota = text(input.pembeli.kota, 100, true);
  const provinsi = text(input.pembeli.provinsi, 100, true);
  const kodePos = text(input.pembeli.kodePos, 20);
  const catatanPembeli = text(input.pembeli.catatan, 500);

  // Metode pembayaran
  const metode = text(input.metodePembayaran, 40, true) as MetodePembayaranEcommerce;
  if (metode !== 'transfer_bank' && metode !== 'qris') {
    throw new CartValidationError('INVALID_PAYMENT', 'Metode pembayaran harus Transfer Bank atau QRIS.');
  }
  if (metode === 'transfer_bank' && !ec.transferBankAktif) {
    throw new CartValidationError('PAYMENT_UNAVAILABLE', 'Metode Transfer Bank sedang tidak aktif.');
  }
  if (metode === 'qris' && !ec.qrisAktif) {
    throw new CartValidationError('PAYMENT_UNAVAILABLE', 'Metode QRIS sedang tidak aktif.');
  }

  const referensiPembayaran = text(input.referensiPembayaran, 160);
  let rekeningTujuan: PesananEcommerceWebsite['rekeningTujuan'];
  if (metode === 'transfer_bank') {
    const rekeningAktif = ec.rekeningBank.filter((r) => r.isActive);
    const rekeningId = text(input.rekeningId, 100);
    if (rekeningAktif.length > 0) {
      const dipilih = rekeningId
        ? rekeningAktif.find((r) => r.id === rekeningId)
        : rekeningAktif[0];
      if (!dipilih) {
        throw new CartValidationError('INVALID_BANK', 'Rekening tujuan transfer tidak ditemukan.');
      }
      rekeningTujuan = {
        id: dipilih.id,
        namaBank: dipilih.namaBank,
        nomorRekening: dipilih.nomorRekening,
        atasNama: dipilih.atasNama
      };
    }
  }

  // Opsi pengiriman
  if (!isRecord(input.pengiriman)) {
    throw new CartValidationError('INVALID_SHIPPING', 'Opsi pengiriman barang wajib dipilih.');
  }
  const tipePengiriman = text(input.pengiriman.tipe, 20, true);
  let pengiriman: PesananEcommerceWebsite['pengiriman'];
  if (tipePengiriman === 'preset') {
    const opsiId = text(input.pengiriman.opsiId, 100, true);
    const opsi = ec.opsiPengiriman.find((o) => o.id === opsiId && o.isActive);
    if (!opsi) {
      throw new CartValidationError('INVALID_SHIPPING', 'Opsi pengiriman yang dipilih tidak tersedia.');
    }
    pengiriman = {
      tipe: 'preset',
      opsiId: opsi.id,
      namaOpsi: opsi.nama,
      estimasi: opsi.estimasi,
      biayaIdr: opsi.biayaIdr,
      catatan: text(input.pengiriman.catatan, 240) || opsi.keterangan
    };
  } else if (tipePengiriman === 'manual') {
    if (!ec.izinkanPengirimanManual) {
      throw new CartValidationError('MANUAL_SHIPPING_DISABLED', 'Input opsi pengiriman manual sedang tidak diizinkan.');
    }
    const namaOpsi = text(input.pengiriman.namaOpsi, 120, true);
    const estimasi = text(input.pengiriman.estimasi, 80);
    const catatanPengiriman = text(input.pengiriman.catatan, 240);
    pengiriman = {
      tipe: 'manual',
      namaOpsi,
      ...(estimasi ? { estimasi } : {}),
      biayaIdr: 0,
      ...(catatanPengiriman ? { catatan: catatanPengiriman } : {})
    };
  } else {
    throw new CartValidationError('INVALID_SHIPPING', 'Tipe pengiriman tidak valid.');
  }

  // Validasi item keranjang
  const stockList = Array.isArray(inventory?.stock) ? inventory.stock : [];
  const recallsList = Array.isArray(inventory?.recalls) ? inventory.recalls : [];
  const seen = new Set<string>();
  let subtotalIdr = 0;

  const resolvedItems: PesananEcommerceWebsite['items'] = input.items.map((row) => {
    if (!isRecord(row) ||
        typeof row.productId !== 'string' || !row.productId ||
        typeof row.variantId !== 'string' ||
        typeof row.quantity !== 'number' || !Number.isSafeInteger(row.quantity) ||
        row.quantity < 1 || row.quantity > 1000000) {
      throw new CartValidationError('INVALID_ITEM', 'Produk atau jumlah item tidak valid.');
    }
    const key = `${row.productId}::${row.variantId}`;
    if (seen.has(key)) {
      throw new CartValidationError('DUPLICATE_ITEM', 'Produk dan varian tidak boleh berulang.');
    }
    seen.add(key);

    const product = catalog.find((p) => p.id === row.productId && p.isActive);
    if (!product) {
      throw new CartValidationError('PRODUCT_UNAVAILABLE', 'Produk tidak tersedia di katalog.', 409);
    }
    const variants = product.varianSku ?? [];
    const variant = variants.length > 0 ? variants.find((v) => v.id === row.variantId) : undefined;
    if ((variants.length > 0 && !variant) || (variants.length === 0 && row.variantId !== '')) {
      throw new CartValidationError('PRODUCT_UNAVAILABLE', 'Varian produk tidak ditemukan.', 409);
    }
    const chosen = variant ? terapkanVarianProduk(product, variant) : product;
    if (chosen.statusIzinEdar === 'Kedaluwarsa') {
      throw new CartValidationError('PRODUCT_UNAVAILABLE', `Izin edar produk ${product.nama} sudah kedaluwarsa.`, 409);
    }
    const hargaIdr = hargaProdukEcommerce(chosen);
    if (hargaIdr === undefined) {
      throw new CartValidationError('PRICE_UNAVAILABLE', `Harga jual untuk ${product.nama} belum tersedia.`, 409);
    }

    const sku = (chosen.kodeSKU || variant?.kodeSKU || product.id).trim();
    // Jika stok gudang sudah terisi untuk SKU ini, periksa recall & ketersediaan stok bebas
    const matchingStock = stockList.filter(
      (s): s is Record<string, unknown> => isRecord(s) && typeof s.kodeSKU === 'string' && s.kodeSKU.trim().toUpperCase() === sku.toUpperCase()
    );
    if (matchingStock.length > 0) {
      let available = 0;
      for (const s of matchingStock) {
        const batch = typeof s.nomorBatch === 'string' ? s.nomorBatch.trim() : '';
        const recalled = recallsList.some(
          (r) => isRecord(r) && r.status !== 'Ditutup' && batch && typeof r.nomorBatchTerdampak === 'string' &&
            r.nomorBatchTerdampak.toUpperCase().includes(batch.toUpperCase())
        );
        if (s.statusStok === 'AVAILABLE' && s.statusFEFO !== 'Kedaluwarsa' && !recalled) {
          const qty = typeof s.jumlahStok === 'number' ? s.jumlahStok : 0;
          const reserved = typeof s.qtyDipesan === 'number' ? s.qtyDipesan : 0;
          available += Math.max(0, qty - reserved);
        }
      }
      if (row.quantity > available) {
        throw new CartValidationError('INSUFFICIENT_STOCK', `Stok tersedia untuk ${product.nama} tidak mencukupi (${available} unit).`, 409);
      }
    }

    const lineTotalIdr = hargaIdr * row.quantity;
    if (!Number.isSafeInteger(lineTotalIdr)) {
      throw new CartValidationError('INVALID_CART', 'Nilai transaksi terlalu besar.');
    }
    subtotalIdr += lineTotalIdr;
    if (!Number.isSafeInteger(subtotalIdr)) {
      throw new CartValidationError('INVALID_CART', 'Total transaksi terlalu besar.');
    }

    return {
      productId: product.id,
      variantId: row.variantId,
      sku,
      nama: product.nama,
      satuan: chosen.satuan || 'Unit',
      hargaIdr,
      quantity: row.quantity,
      lineTotalIdr
    };
  });

  const kodeKuponInput = text(input.kodeKupon, 40);
  const ringkasan = hitungRingkasanCheckout(subtotalIdr, pengiriman.biayaIdr, ec, kodeKuponInput, now);
  const iso = now.toISOString();
  const ym = iso.slice(0, 7).replace('-', '');
  const shortCode = crypto.createHash('sha256').update(requestId).digest('hex').slice(0, 6).toUpperCase();

  return {
    id: `WEB-ORD-${requestId}`,
    nomorPesanan: `ORD-${ym}-${shortCode}`,
    requestId,
    status: referensiPembayaran ? 'Menunggu Verifikasi Pembayaran' : 'Menunggu Pembayaran',
    statusPembayaran: referensiPembayaran ? 'Menunggu Verifikasi' : 'Belum Dibayar',
    metodePembayaran: metode,
    ...(rekeningTujuan ? { rekeningTujuan } : {}),
    ...(metode === 'qris' ? { qrisMerchantNama: ec.qrisMerchantNama } : {}),
    ...(referensiPembayaran ? { referensiPembayaran, pembayaranDikonfirmasiPada: iso } : {}),
    invoice: {
      nomor: `INV-${ym}-${shortCode}`,
      status: 'Belum Lunas',
      diterbitkanPada: iso
    },
    pengiriman,
    pembeli: {
      nama,
      ...(instansi ? { instansi } : {}),
      telepon,
      email,
      alamat,
      kota,
      provinsi,
      ...(kodePos ? { kodePos } : {}),
      ...(catatanPembeli ? { catatan: catatanPembeli } : {})
    },
    items: resolvedItems,
    subtotalIdr: ringkasan.subtotalIdr,
    ...(ringkasan.kodeKupon ? { kodeKupon: ringkasan.kodeKupon } : {}),
    ...(ringkasan.diskonIdr > 0 ? { diskonIdr: ringkasan.diskonIdr } : {}),
    ...(ringkasan.pajakPersen > 0 ? { pajakPersen: ringkasan.pajakPersen, pajakIdr: ringkasan.pajakIdr } : {}),
    biayaPengirimanIdr: ringkasan.biayaPengirimanIdr,
    totalIdr: ringkasan.totalIdr,
    riwayat: [
      {
        waktu: iso,
        status: referensiPembayaran ? 'Menunggu Verifikasi Pembayaran' : 'Menunggu Pembayaran',
        aktor: 'Pembeli (Website)',
        catatan: referensiPembayaran
          ? `Checkout selesai dengan referensi pembayaran: ${referensiPembayaran}`
          : 'Checkout selesai, menunggu pembayaran.'
      }
    ],
    createdAt: iso,
    updatedAt: iso
  };
}

const VALID_ORDER_STATUSES: readonly PesananEcommerceWebsite['status'][] = [
  'Menunggu Pembayaran',
  'Menunggu Verifikasi Pembayaran',
  'Diproses',
  'Dikirim',
  'Selesai',
  'Dibatalkan'
];

const VALID_PAYMENT_STATUSES: readonly NonNullable<PesananEcommerceWebsite['statusPembayaran']>[] = [
  'Belum Dibayar',
  'Menunggu Verifikasi',
  'Terverifikasi',
  'Ditolak'
];

export function perbaruiPesananEcommerce(
  existing: PesananEcommerceWebsite,
  patch: unknown,
  actor: string,
  now = new Date()
): PesananEcommerceWebsite {
  if (!isRecord(patch)) {
    throw new CartValidationError('INVALID_PATCH', 'Data pembaruan transaksi tidak valid.');
  }

  let nextStatus = existing.status;
  if (patch.status !== undefined) {
    const candidate = text(patch.status, 60, true) as PesananEcommerceWebsite['status'];
    if (!VALID_ORDER_STATUSES.includes(candidate)) {
      throw new CartValidationError('INVALID_STATUS', 'Status transaksi tidak valid.');
    }
    nextStatus = candidate;
  }

  let nextStatusPembayaran = existing.statusPembayaran ?? 'Belum Dibayar';
  if (patch.statusPembayaran !== undefined) {
    const candidate = text(patch.statusPembayaran, 40, true) as NonNullable<PesananEcommerceWebsite['statusPembayaran']>;
    if (!VALID_PAYMENT_STATUSES.includes(candidate)) {
      throw new CartValidationError('INVALID_PAYMENT_STATUS', 'Status pembayaran tidak valid.');
    }
    nextStatusPembayaran = candidate;
  }

  const nextReferensi =
    patch.referensiPembayaran !== undefined
      ? text(patch.referensiPembayaran, 160)
      : existing.referensiPembayaran;

  const nextCatatanAdmin =
    patch.catatanAdmin !== undefined
      ? text(patch.catatanAdmin, 1000)
      : existing.catatanAdmin;

  const nextPengiriman = { ...existing.pengiriman };
  if (patch.pengiriman !== undefined) {
    if (!isRecord(patch.pengiriman)) {
      throw new CartValidationError('INVALID_SHIPPING', 'Data pengiriman tidak valid.');
    }
    if (patch.pengiriman.namaOpsi !== undefined) {
      nextPengiriman.namaOpsi = text(patch.pengiriman.namaOpsi, 120, true);
    }
    if (patch.pengiriman.estimasi !== undefined) {
      nextPengiriman.estimasi = text(patch.pengiriman.estimasi, 80) || undefined;
    }
    if (patch.pengiriman.nomorResi !== undefined) {
      nextPengiriman.nomorResi = text(patch.pengiriman.nomorResi, 100) || undefined;
    }
    if (patch.pengiriman.catatan !== undefined) {
      nextPengiriman.catatan = text(patch.pengiriman.catatan, 240) || undefined;
    }
    if (patch.pengiriman.biayaIdr !== undefined) {
      const fee = patch.pengiriman.biayaIdr;
      if (typeof fee !== 'number' || !Number.isSafeInteger(fee) || fee < 0 || fee > 1_000_000_000) {
        throw new CartValidationError('INVALID_SHIPPING_FEE', 'Ongkos kirim harus berupa bilangan bulat non-negatif.');
      }
      nextPengiriman.biayaIdr = fee;
    }
  }

  const nextBiayaPengiriman = nextPengiriman.biayaIdr;
  const diskonIdr = typeof existing.diskonIdr === 'number' && existing.diskonIdr > 0 ? existing.diskonIdr : 0;
  const pajakIdr = typeof existing.pajakIdr === 'number' && existing.pajakIdr > 0 ? existing.pajakIdr : 0;
  const nextTotal = Math.max(0, existing.subtotalIdr - diskonIdr) + pajakIdr + nextBiayaPengiriman;
  if (!Number.isSafeInteger(nextTotal)) {
    throw new CartValidationError('INVALID_TOTAL', 'Total transaksi melebihi batas.');
  }

  const iso = now.toISOString();
  const baseInvoice = existing.invoice ?? {
    nomor: existing.nomorPesanan.replace(/^ORD-/, 'INV-'),
    status: 'Belum Lunas' as const,
    diterbitkanPada: existing.createdAt
  };
  let nextInvoice = { ...baseInvoice };
  if (nextStatus === 'Dibatalkan') {
    nextInvoice = { ...nextInvoice, status: 'Dibatalkan' };
  } else if (nextStatusPembayaran === 'Terverifikasi') {
    nextInvoice = {
      ...nextInvoice,
      status: 'Lunas',
      dibayarPada: nextInvoice.dibayarPada ?? iso
    };
  }

  const catatanRiwayat = patch.catatanRiwayat !== undefined
    ? text(patch.catatanRiwayat, 240)
    : nextStatus !== existing.status
      ? `Status diubah dari "${existing.status}" menjadi "${nextStatus}".`
      : 'Detail transaksi diperbarui.';

  const prevRiwayat = Array.isArray(existing.riwayat) ? existing.riwayat : [];
  return {
    ...existing,
    status: nextStatus,
    statusPembayaran: nextStatusPembayaran,
    invoice: nextInvoice,
    ...(nextReferensi ? { referensiPembayaran: nextReferensi } : { referensiPembayaran: undefined }),
    ...(nextCatatanAdmin ? { catatanAdmin: nextCatatanAdmin } : { catatanAdmin: undefined }),
    pengiriman: nextPengiriman,
    biayaPengirimanIdr: nextBiayaPengiriman,
    totalIdr: nextTotal,
    riwayat: [
      {
        waktu: iso,
        status: nextStatus,
        aktor: actor,
        ...(catatanRiwayat ? { catatan: catatanRiwayat } : {})
      },
      ...prevRiwayat
    ].slice(0, 50),
    updatedAt: iso
  };
}

export function konfirmasiPembayaranPembeli(
  existing: PesananEcommerceWebsite,
  referensiRaw: unknown,
  actor: string,
  now = new Date()
): PesananEcommerceWebsite {
  if (!['Menunggu Pembayaran', 'Menunggu Verifikasi Pembayaran'].includes(existing.status)) {
    throw new CartValidationError(
      'INVALID_STATE',
      'Konfirmasi pembayaran hanya dapat dikirim untuk pesanan yang menunggu pembayaran atau verifikasi.',
      409
    );
  }
  const referensi = text(referensiRaw, 160, true);
  if (referensi.length < 3) {
    throw new CartValidationError('INVALID_INPUT', 'Nomor referensi atau bukti pembayaran minimal 3 karakter.');
  }
  const iso = now.toISOString();
  const updated = perbaruiPesananEcommerce(
    existing,
    {
      status: 'Menunggu Verifikasi Pembayaran',
      statusPembayaran: 'Menunggu Verifikasi',
      referensiPembayaran: referensi,
      catatanRiwayat: `Pembeli mengirimkan konfirmasi pembayaran: ${referensi}`
    },
    actor,
    now
  );
  return {
    ...updated,
    pembayaranDikonfirmasiPada: iso
  };
}

export function lacakPesananPublik(
  orders: PesananEcommerceWebsite[],
  nomorPesananRaw: unknown,
  kontakRaw: unknown
): Omit<PesananEcommerceWebsite, 'catatanAdmin'> | null {
  const nomor = typeof nomorPesananRaw === 'string' ? nomorPesananRaw.trim().toUpperCase() : '';
  const kontak = typeof kontakRaw === 'string' ? kontakRaw.trim() : '';
  if (!nomor || !kontak) return null;

  const kontakEmail = kontak.toLowerCase();
  const kontakTelp = normalisasiTelepon(kontak);

  const match = orders.find((o) => {
    if (!o || o.nomorPesanan.trim().toUpperCase() !== nomor) return false;
    const emailCocok = o.pembeli?.email?.trim().toLowerCase() === kontakEmail;
    const telpCocok = kontakTelp.length >= 8 && normalisasiTelepon(o.pembeli?.telepon || '') === kontakTelp;
    return emailCocok || telpCocok;
  });
  if (!match) return null;
  const { catatanAdmin: _hidden, ...publicOrder } = match;
  return publicOrder;
}
