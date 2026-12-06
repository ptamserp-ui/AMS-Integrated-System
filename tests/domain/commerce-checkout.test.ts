import { describe, expect, it } from 'vitest';
import { buatPesananEcommerce, perbaruiPesananEcommerce } from '../../server/commerceOrders';
import { SnapshotCatalogProjection } from '../../server/commerceCatalog';
import { bangunKontenDefault } from '../../src/utils/website';

function baseSnapshot() {
  const cfg = bangunKontenDefault({
    izinEdar: [], sertifikat: [], pemasok: [], pelanggan: [], kampanye: [], teritorial: [],
    stok: [], pengetahuanProduk: [], skemaHarga: [], rebate: [], garansi: [], produkKatalog: []
  });
  cfg.isPublished = true;
  cfg.produk.item = [
    {
      ...cfg.produk.item[0]!,
      id: 'prod-1',
      nama: 'Patient Monitor REMEDI',
      isActive: true,
      statusIzinEdar: 'Aktif',
      hargaTayang: 'Rp 15.000.000',
      hargaJualIdr: 15000000,
      hargaJualTerverifikasi: true,
      varianSku: []
    }
  ];
  return cfg;
}

const basePembeli = {
  nama: 'Budi Santoso',
  instansi: 'Klinik Harapan',
  telepon: '081234567890',
  email: 'budi@klinik.test',
  alamat: 'Jl. Merdeka No. 10',
  kota: 'Jakarta Pusat',
  provinsi: 'DKI Jakarta',
  kodePos: '10110'
};

describe('Direct sales e-commerce checkout & SnapshotCatalogProjection', () => {
  it('SnapshotCatalogProjection membaca produk aktif dari snapshot CMS', async () => {
    const cfg = baseSnapshot();
    const proj = new SnapshotCatalogProjection();
    const items = await proj.read({ snapshot: cfg, version: 1 });
    expect(items).toHaveLength(1);
    expect(items[0]?.id).toBe('prod-1');
  });

  it('membuat pesanan Transfer Bank dengan opsi pengiriman preset dan menghitung ongkir di server', () => {
    const cfg = baseSnapshot();
    const order = buatPesananEcommerce({
      requestId: '11111111-1111-4111-8111-111111111111',
      items: [{ productId: 'prod-1', variantId: '', quantity: 2 }],
      metodePembayaran: 'transfer_bank',
      rekeningId: 'bank-bca-1',
      pengiriman: { tipe: 'preset', opsiId: 'ship-reguler' },
      pembeli: basePembeli
    }, cfg, cfg.produk.item);

    expect(order.nomorPesanan).toMatch(/^ORD-\d{6}-[A-F0-9]{6}$/);
    expect(order.status).toBe('Menunggu Pembayaran');
    expect(order.metodePembayaran).toBe('transfer_bank');
    expect(order.rekeningTujuan?.namaBank).toBe('BCA');
    expect(order.subtotalIdr).toBe(30000000);
    expect(order.biayaPengirimanIdr).toBe(25000);
    expect(order.totalIdr).toBe(30025000);
  });

  it('mendukung pembayaran QRIS dan opsi pengiriman manual yang diinput user', () => {
    const cfg = baseSnapshot();
    const order = buatPesananEcommerce({
      requestId: '22222222-2222-4222-8222-222222222222',
      items: [{ productId: 'prod-1', variantId: '', quantity: 1 }],
      metodePembayaran: 'qris',
      referensiPembayaran: 'QRIS-REF-9988',
      pengiriman: {
        tipe: 'manual',
        namaOpsi: 'Ekspedisi Langganan RS (Cold Chain)',
        estimasi: '1-2 Hari',
        catatan: 'Hubungi bagian farmasi saat tiba'
      },
      pembeli: basePembeli
    }, cfg, cfg.produk.item);

    expect(order.status).toBe('Menunggu Verifikasi Pembayaran');
    expect(order.metodePembayaran).toBe('qris');
    expect(order.qrisMerchantNama).toContain('Anugrahmitra');
    expect(order.pengiriman).toMatchObject({
      tipe: 'manual',
      namaOpsi: 'Ekspedisi Langganan RS (Cold Chain)',
      biayaIdr: 0
    });
    expect(order.totalIdr).toBe(15000000);
  });

  it('menolak opsi pengiriman manual jika dinonaktifkan di CMS dan menolak metode pembayaran nonaktif', () => {
    const cfg = baseSnapshot();
    cfg.ecommerce!.izinkanPengirimanManual = false;
    expect(() => buatPesananEcommerce({
      requestId: '33333333-3333-4333-8333-333333333333',
      items: [{ productId: 'prod-1', variantId: '', quantity: 1 }],
      metodePembayaran: 'transfer_bank',
      pengiriman: { tipe: 'manual', namaOpsi: 'Kurir Sendiri' },
      pembeli: basePembeli
    }, cfg, cfg.produk.item)).toThrow('manual');

    cfg.ecommerce!.izinkanPengirimanManual = true;
    cfg.ecommerce!.qrisAktif = false;
    expect(() => buatPesananEcommerce({
      requestId: '44444444-4444-4444-8444-444444444444',
      items: [{ productId: 'prod-1', variantId: '', quantity: 1 }],
      metodePembayaran: 'qris',
      pengiriman: { tipe: 'preset', opsiId: 'ship-pickup' },
      pembeli: basePembeli
    }, cfg, cfg.produk.item)).toThrow('QRIS');
  });

  it('memperbarui detail transaksi, ongkos kirim manual, nomor resi, dan riwayat status di modul e-commerce', () => {
    const cfg = baseSnapshot();
    const order = buatPesananEcommerce({
      requestId: '55555555-5555-4555-8555-555555555555',
      items: [{ productId: 'prod-1', variantId: '', quantity: 1 }],
      metodePembayaran: 'transfer_bank',
      pengiriman: { tipe: 'manual', namaOpsi: 'Ekspedisi RS' },
      pembeli: basePembeli
    }, cfg, cfg.produk.item);

    const updated = perbaruiPesananEcommerce(order, {
      status: 'Dikirim',
      statusPembayaran: 'Terverifikasi',
      referensiPembayaran: 'TRF-2026-888',
      catatanAdmin: 'Ongkir dikonfirmasi dan paket dikirim',
      pengiriman: {
        namaOpsi: 'JNE Trucking',
        biayaIdr: 150000,
        nomorResi: 'JTR-99887766',
        estimasi: '2 Hari'
      }
    }, 'Admin CMS');

    expect(updated.status).toBe('Dikirim');
    expect(updated.statusPembayaran).toBe('Terverifikasi');
    expect(updated.pengiriman.nomorResi).toBe('JTR-99887766');
    expect(updated.biayaPengirimanIdr).toBe(150000);
    expect(updated.totalIdr).toBe(15150000);
    expect(updated.riwayat?.[0]).toMatchObject({ status: 'Dikirim', aktor: 'Admin CMS' });
  });
});
