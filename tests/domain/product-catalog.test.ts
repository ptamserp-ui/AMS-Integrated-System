import { describe, expect, it } from 'vitest';
import {
  buatKatalogProdukDariDaftarHarga,
  normalisasiProdukKatalog,
  produkKatalogUntukWebsite,
  siapkanKatalogProduk,
  terapkanReferensiHargaTerjemahan
} from '../../src/utils/productCatalog';

import {
  bangunKontenDefault,
  selaraskanKontenOperasional,
  sinkronkanKonten
} from '../../src/utils/website';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { beratPengirimanItem, cocokPencarianProduk, paginasiKatalog, terapkanVarianProduk } from '../../src/utils/productCatalogPrimitives';
import {
  hargaKatalogProduk,
  saringDanUrutkanProdukKatalog,
  SeksiProdukPublik,
  type ParameterFilterKatalog
} from '../../src/components/modules/website/site/PublicCatalogSection';

describe('katalog publik: pencarian dan halaman', () => {
  it('menemukan produk berdasarkan SKU dan model varian tanpa mengubah pencarian produk lama', () => {
    const [produk] = buatKatalogProdukDariDaftarHarga();
    if (!produk) throw new Error('Data rujukan produk tidak tersedia');
    const varian = { ...produk.varianSku[0]!, kodeSKU: 'VAR-UJI-123', tipeModel: 'Model-varian-unik' };
    const item = { ...produk, kodeSKU: 'SKU-INDUK', varianSku: [varian] };
    expect(cocokPencarianProduk(item, 'var-uji-123')).toBe(true);
    expect(cocokPencarianProduk(item, 'model-varian-unik')).toBe(true);
    expect(cocokPencarianProduk(item, 'SKU-INDUK')).toBe(true);
    expect(cocokPencarianProduk(item, item.nama)).toBe(true);
    expect(cocokPencarianProduk(item, 'tidak-ada')).toBe(false);
  });

  it('membatasi halaman dan menyesuaikan halaman saat jumlah hasil berkurang', () => {
    const items = Array.from({ length: 25 }, (_, index) => index);
    expect(paginasiKatalog(items, 2, 12)).toEqual({
      items: items.slice(12, 24), halamanAktif: 2, jumlahHalaman: 3, awal: 12
    });
    expect(paginasiKatalog(items.slice(0, 3), 3, 12)).toEqual({
      items: [0, 1, 2], halamanAktif: 1, jumlahHalaman: 1, awal: 0
    });
    expect(paginasiKatalog([], 1, 12)).toMatchObject({ items: [], halamanAktif: 1, awal: 0 });
  });

  it('merender satu halaman katalog dan mempertahankan ringkasan beranda', () => {
    const cfg = bangunKontenDefault({
      izinEdar: [], sertifikat: [], pemasok: [], pelanggan: [], kampanye: [], teritorial: [],
      stok: [], pengetahuanProduk: [], skemaHarga: [], rebate: [], garansi: [], produkKatalog: []
    });
    cfg.produk.isActive = true;
    cfg.produk.item = buatKatalogProdukDariDaftarHarga().slice(0, 13).map((produk) => ({ ...produk, isActive: true }));
    const html = renderToString(createElement(SeksiProdukPublik, { cfg, ke: () => {} }));
    expect(html).toContain('Halaman katalog');
    expect(html.replaceAll('<!-- -->', '')).toContain('1–12');
    expect(html).toContain(cfg.produk.item[11]!.nama);
    expect(html).not.toContain(cfg.produk.item[12]!.nama);
    const ringkas = renderToString(createElement(SeksiProdukPublik, { cfg, ke: () => {}, batasProduk: 3 }));
    expect(ringkas).not.toContain('Halaman katalog');
    expect(ringkas).toContain(cfg.produk.item[2]!.nama);
    expect(ringkas).not.toContain(cfg.produk.item[3]!.nama);
  });

  it('merender panel filter sidebar, chip filter aktif, dan kartu produk ala katalog e-commerce medis', () => {
    const cfg = bangunKontenDefault({
      izinEdar: [], sertifikat: [], pemasok: [], pelanggan: [], kampanye: [], teritorial: [],
      stok: [], pengetahuanProduk: [], skemaHarga: [], rebate: [], garansi: [], produkKatalog: []
    });
    cfg.produk.isActive = true;
    cfg.produk.item = buatKatalogProdukDariDaftarHarga().slice(0, 6).map((produk) => ({ ...produk, isActive: true }));
    const html = renderToString(createElement(SeksiProdukPublik, { cfg, ke: () => {}, kategoriAktif: 'BMHP' }));
    const cleanHtml = html.replaceAll('<!-- -->', '');
    expect(cleanHtml).toContain('aria-label="Filter produk"');
    expect(cleanHtml).toContain('Semua Kategori');
    expect(cleanHtml).toContain('Harga (Rp)');
    expect(cleanHtml).toContain('Satuan / Kemasan');
    expect(cleanHtml).toContain('Ketersediaan &amp; Sertifikasi');
    expect(cleanHtml).toContain('Ber-TKDN');
    expect(cleanHtml).toContain('Kategori: BMHP');
    expect(cleanHtml).toContain('Hapus Semua');
    expect(cleanHtml).toContain('Lihat Produk');
  });

  it('mendukung filter multi-parameter (multi-kategori, multi-merek, multi-satuan, harga tayang, TKDN, dan urut harga)', () => {
    const katalog = buatKatalogProdukDariDaftarHarga().map((p) => ({ ...p, isActive: true }));
    const baseParams: ParameterFilterKatalog = {
      kategoriTerpilih: [],
      merekTerpilih: [],
      satuanTerpilih: [],
      ketersediaanTerpilih: [],
      kataKunci: '',
      hargaMinimum: '',
      hargaMaksimum: '',
      beratMinimum: '',
      beratMaksimum: '',
      urutan: 'unggulan'
    };

    // 1. Multi-select kategori: BMHP + Instrumen
    const multiKat = saringDanUrutkanProdukKatalog(katalog, {
      ...baseParams,
      kategoriTerpilih: ['BMHP', 'Instrumen']
    });
    expect(multiKat.length).toBe(61 + 27);
    expect(multiKat.every((p) => p.kategori === 'BMHP' || p.kategori === 'Instrumen')).toBe(true);

    // 2. Kombinasi multi-parameter: Kategori + Merek + Satuan + Rentang Harga (hargaTayang) + TKDN + Harga Tercantum
    const kombinasi = saringDanUrutkanProdukKatalog(katalog, {
      ...baseParams,
      kategoriTerpilih: ['BMHP', 'Alat'],
      merekTerpilih: ['Remedi', 'HTL'],
      satuanTerpilih: ['box', 'pack'],
      ketersediaanTerpilih: ['tkdn_tersedia', 'harga_tercantum'],
      hargaMinimum: '10.000',
      hargaMaksimum: '300.000',
      urutan: 'harga_naik'
    });
    expect(kombinasi.length).toBeGreaterThan(0);
    for (const p of kombinasi) {
      expect(['BMHP', 'Alat']).toContain(p.kategori);
      expect(['Remedi', 'HTL']).toContain(p.produsen);
      const satuanSemua = [p.satuan, ...(p.varianSku ?? []).map((v) => v.satuan)]
        .map((s) => (s || '').toLowerCase())
        .filter(Boolean);
      expect(satuanSemua.some((s) => ['box', 'pack'].includes(s))).toBe(true);
      const harga = hargaKatalogProduk(p);
      expect(harga.some((h) => h >= 10000 && h <= 300000)).toBe(true);
    }
    // Pastikan urutan harga_naik benar-benar menaik
    for (let i = 1; i < kombinasi.length; i++) {
      const prevMin = Math.min(...hargaKatalogProduk(kombinasi[i - 1]!));
      const currMin = Math.min(...hargaKatalogProduk(kombinasi[i]!));
      expect(currMin).toBeGreaterThanOrEqual(prevMin);
    }

    // 3. Urutan harga_turun bekerja pada data hargaTayang
    const turun = saringDanUrutkanProdukKatalog(katalog, {
      ...baseParams,
      urutan: 'harga_turun'
    });
    expect(Math.min(...hargaKatalogProduk(turun[0]!))).toBeGreaterThanOrEqual(
      Math.min(...hargaKatalogProduk(turun[turun.length - 1]!))
    );
  });
});

describe('katalog rujukan daftar harga AMS V6', () => {
  it('memuat seluruh 114 baris sebagai referensi, bukan produk terverifikasi atau tayang', () => {
    const katalog = buatKatalogProdukDariDaftarHarga();

    expect(katalog).toHaveLength(114);
    expect(new Set(katalog.map((produk) => produk.id)).size).toBe(114);
    expect(new Set(katalog.flatMap((produk) => produk.varianSku.map((varian) => varian.kodeSKU))).size).toBe(114);
    expect(katalog.filter((produk) => produk.kategori === 'BMHP')).toHaveLength(61);
    expect(katalog.filter((produk) => produk.kategori === 'Alat')).toHaveLength(26);
    expect(katalog.filter((produk) => produk.kategori === 'Instrumen')).toHaveLength(27);

    expect(katalog[0]).toMatchObject({
      nama: 'Alcohol Swab/Pad',
      produsen: 'Remedi',
      kategori: 'BMHP',
      isActive: false,
      nomorIzinEdar: '',
      peruntukan: []
    });
    expect(katalog[0]?.varianSku[0]).toMatchObject({
      kodeSKU: 'REF-DH-V6-001',
      hargaTayang: 'Rp 18.870',
      referensiHarga: 'Referensi daftar harga AMS V6; harga wajib diverifikasi.',
      nomorIzinEdar: '',
      satuan: 'box'
    });
    expect(katalog[9]?.tipeModel).toBe('premium; earloop atau tie-on atau hijab');
    expect(katalog[11]?.spesifikasi).toContain('non-oil aerosol; adjustable nose clip');
  });

  it('tidak mengisi katalog kosong atau mengganti produk tersimpan dengan referensi', () => {
    const [referensi] = buatKatalogProdukDariDaftarHarga();
    if (!referensi) throw new Error('Data rujukan produk tidak tersedia');
    const lama = [
      { ...referensi, id: 'produk-dummy', sumberId: 'IE-DUMMY' },
      { ...referensi, id: 'rujuk-produk-dummy', sumberId: 'rujuk-produk-1' },
      { ...referensi, id: 'manual-user', sumberId: undefined },
      { ...referensi, id: 'produk-terkunci', sumberId: 'IE-EDITED', dikunci: true }
    ];

    expect(siapkanKatalogProduk()).toEqual([]);
    expect(siapkanKatalogProduk([])).toEqual([]);
    const hasil = siapkanKatalogProduk(lama);

    expect(hasil).toHaveLength(4);
    expect(hasil.some((produk) => produk.id === 'produk-dummy')).toBe(true);
    expect(hasil.some((produk) => produk.id === 'rujuk-produk-dummy')).toBe(true);
    expect(hasil.some((produk) => produk.id === 'manual-user')).toBe(true);
    expect(hasil.some((produk) => produk.id === 'produk-terkunci')).toBe(true);
  });

  it('memisahkan referensi legacy dari harga menjadi satu teks sumber', () => {
    const [referensi] = buatKatalogProdukDariDaftarHarga();
    if (!referensi) throw new Error('Data rujukan produk tidak tersedia');
    const produk = normalisasiProdukKatalog({
      ...referensi,
      varianSku: [{
        ...referensi.varianSku[0]!,
        hargaTayang: 'Rp 18.870 — referensi PDF, wajib verifikasi',
        referensiHarga: undefined
      }]
    });

    expect(produk.varianSku[0]).toMatchObject({
      hargaTayang: 'Rp 18.870',
      referensiHarga: 'Referensi daftar harga AMS V6; harga wajib diverifikasi.'
    });
  });

  it('mempertahankan referensi varian hasil terjemahan saat katalog diselaraskan', () => {
    const [referensi] = buatKatalogProdukDariDaftarHarga();
    if (!referensi) throw new Error('Data rujukan produk tidak tersedia');
    const versiIndonesia = normalisasiProdukKatalog(referensi);
    const varian = versiIndonesia.varianSku[0];
    if (!varian) throw new Error('Varian rujukan produk tidak tersedia');
    const versiInggris = {
      ...versiIndonesia,
      varianSku: [{ ...varian, referensiHarga: 'AMS V6 price-list reference; price must be verified.' }]
    };

    const hasil = terapkanReferensiHargaTerjemahan([versiIndonesia], [versiInggris], 'en');

    expect(hasil[0]?.varianSku?.[0]?.referensiHarga)
      .toBe('AMS V6 price-list reference; price must be verified.');
  });

  it('menampilkan seluruh produk katalog di CMS sambil mempertahankan status publish', () => {
    const katalog = buatKatalogProdukDariDaftarHarga().slice(0, 3);
    const sebelumnya = katalog[0];
    if (!sebelumnya) throw new Error('Data rujukan produk tidak tersedia');
    const terpilih = produkKatalogUntukWebsite(katalog, [{ ...sebelumnya, isActive: true }]);

    expect(terpilih.map((produk) => produk.id)).toEqual(katalog.map((produk) => produk.id));
    expect(terpilih.map((produk) => produk.isActive)).toEqual([true, false, false]);
  });

  it('mempertahankan harga CMS saat sinkronisasi tetapi melepasnya ketika SKU berubah', () => {
    const [produk] = buatKatalogProdukDariDaftarHarga();
    if (!produk) throw new Error('Data rujukan produk tidak tersedia');
    const lama = {
      ...produk, isActive: true,
      varianSku: produk.varianSku.map((varian) => ({
        ...varian, hargaJualIdr: 10000, hargaJualTerverifikasi: true
      }))
    };
    const [sama] = produkKatalogUntukWebsite([produk], [lama]);
    expect(sama?.varianSku?.[0]).toMatchObject({ hargaJualIdr: 10000, hargaJualTerverifikasi: true });
    const berubah = { ...produk, varianSku: [{ ...produk.varianSku[0]!, kodeSKU: 'SKU-BARU' }] };
    const [hasil] = produkKatalogUntukWebsite([berubah], [lama]);
    expect(hasil?.varianSku?.[0]?.hargaJualIdr).toBeUndefined();
    expect(hasil?.varianSku?.[0]?.hargaJualTerverifikasi).toBeUndefined();
  });

  it('menjaga berat kemasan pada SKU yang sama dan tidak meminjam berat induk untuk varian lain', () => {
    const [produk] = buatKatalogProdukDariDaftarHarga();
    if (!produk) throw new Error('Data rujukan produk tidak tersedia');
    const lama = {
      ...produk, beratPengirimanGram: 900, beratPengirimanTerverifikasi: true,
      varianSku: produk.varianSku.map((varian) => ({
        ...varian, beratPengirimanGram: 500, beratPengirimanTerverifikasi: true
      }))
    };
    const [sama] = produkKatalogUntukWebsite([produk], [lama]);
    expect(sama).toMatchObject({ beratPengirimanGram: 900, beratPengirimanTerverifikasi: true });
    expect(sama?.varianSku?.[0]).toMatchObject({ beratPengirimanGram: 500, beratPengirimanTerverifikasi: true });
    const berubah = { ...produk, varianSku: [{ ...produk.varianSku[0]!, kodeSKU: 'SKU-BARU' }] };
    const [hasil] = produkKatalogUntukWebsite([berubah], [lama]);
    expect(hasil?.varianSku?.[0]?.beratPengirimanGram).toBeUndefined();
    expect(hasil?.varianSku?.[0]?.beratPengirimanTerverifikasi).toBeUndefined();
    expect(beratPengirimanItem(terapkanVarianProduk(lama, berubah.varianSku[0]!))).toBeUndefined();
    expect(beratPengirimanItem(terapkanVarianProduk(lama, lama.varianSku[0]!))).toBe(500);
    expect(beratPengirimanItem({ beratPengirimanGram: 500, beratPengirimanTerverifikasi: false })).toBeUndefined();
    const legacy = normalisasiProdukKatalog({ ...lama, varianSku: [] });
    expect(legacy.varianSku[0]).toMatchObject({ beratPengirimanGram: 900, beratPengirimanTerverifikasi: true });
  });

  it('otomatis memunculkan produk baru dari Product Catalog ke CMS Website dan mempertahankannya saat publish', () => {
    const katalogDasar = buatKatalogProdukDariDaftarHarga().slice(0, 2);
    const produkBaru = normalisasiProdukKatalog({
      ...katalogDasar[0]!,
      id: 'produk-baru-commercial',
      sumberId: undefined,
      dikunci: true,
      isActive: true,
      nama: 'Patient Monitor Seri Z9',
      varianSku: [{
        ...katalogDasar[0]!.varianSku[0]!,
        id: 'sku-z9',
        kodeSKU: 'AMS-PM-Z9'
      }]
    });
    const katalogLengkap = [produkBaru, ...katalogDasar];

    const drafAwal = bangunKontenDefault({
      izinEdar: [],
      sertifikat: [],
      pemasok: [],
      pelanggan: [],
      kampanye: [],
      teritorial: [],
      stok: [],
      pengetahuanProduk: [],
      skemaHarga: [],
      rebate: [],
      garansi: [],
      produkKatalog: katalogLengkap
    });

    // Produk baru muncul di daftar CMS dalam status Draft sampai dipilih publish di CMS
    const butirCms = drafAwal.produk.item.find((p) => p.id === 'produk-baru-commercial');
    expect(butirCms?.nama).toBe('Patient Monitor Seri Z9');
    expect(butirCms?.isActive).toBe(false);

    // Simulasi admin mencentang Publish di Website CMS lalu klik Sinkron dari Data Aplikasi
    const drafDipilih = {
      ...drafAwal,
      produk: {
        ...drafAwal.produk,
        item: drafAwal.produk.item.map((p) =>
          p.id === 'produk-baru-commercial' ? { ...p, isActive: true } : p
        )
      }
    };
    const pascaSinkron = sinkronkanKonten(drafDipilih, {
      izinEdar: [],
      sertifikat: [],
      pemasok: [],
      pelanggan: [],
      kampanye: [],
      teritorial: [],
      stok: [],
      pengetahuanProduk: [],
      skemaHarga: [],
      rebate: [],
      garansi: [],
      produkKatalog: katalogLengkap
    });
    expect(pascaSinkron.produk.item.find((p) => p.id === 'produk-baru-commercial')?.isActive).toBe(true);

    // Di perangkat pengunjung dengan cache product_catalog lama, produk terbit tetap tayang
    const tayang = selaraskanKontenOperasional(
      { ...pascaSinkron, isPublished: true },
      {
        izinEdar: [],
        stok: [],
        unitSerial: [],
        penarikan: [],
        skemaHarga: [],
        kontrakHarga: [],
        pengetahuanProduk: [],
        rebate: [],
        produkKatalog: katalogDasar
      }
    );
    expect(tayang.produk.item.some((p) => p.id === 'produk-baru-commercial' && p.isActive)).toBe(true);
  });

  it('menyalin SKU, harga tayang, NIE, dan satuan dari varian pertama ke induk dan tidak menggandakan produk saat padukanKonten', async () => {
    const { padukanKonten } = await import('../../src/utils/website');
    const [referensi] = buatKatalogProdukDariDaftarHarga();
    if (!referensi) throw new Error('Data rujukan produk tidak tersedia');

    const inputForm = normalisasiProdukKatalog({
      ...referensi,
      id: 'produk-manual-user-1',
      sumberId: undefined,
      dikunci: true,
      nama: 'USG Portable 4D',
      kodeSKU: undefined,
      nomorIzinEdar: '',
      statusIzinEdar: 'Verifikasi Register RA',
      hargaTayang: undefined,
      satuan: undefined,
      varianSku: [
        {
          id: 'sku-usg-1',
          kodeSKU: 'AMS-USG-4D',
          tipeModel: 'U4D-Pro',
          nomorIzinEdar: 'KEMENKES RI AKL 20501122334',
          statusIzinEdar: 'Aktif',
          hargaTayang: 'Rp 95.000.000',
          satuan: 'Unit',
          dokumenUrl: 'https://remediams.com/brosur/usg-4d.pdf',
          tautanLkpp: 'https://e-katalog.lkpp.go.id/usg-4d'
        }
      ]
    });

    expect(inputForm.kodeSKU).toBe('AMS-USG-4D');
    expect(inputForm.nomorIzinEdar).toBe('KEMENKES RI AKL 20501122334');
    expect(inputForm.statusIzinEdar).toBe('Aktif');
    expect(inputForm.hargaTayang).toBe('Rp 95.000.000');
    expect(inputForm.satuan).toBe('Unit');
    expect(inputForm.dokumenUrl).toBe('https://remediams.com/brosur/usg-4d.pdf');
    expect(inputForm.tautanLkpp).toBe('https://e-katalog.lkpp.go.id/usg-4d');

    const produkDihapus = { ...inputForm, id: 'produk-manual-terhapus', nama: 'Produk Lama Dihapus', isActive: true };
    const baru = bangunKontenDefault({
      izinEdar: [],
      sertifikat: [],
      pemasok: [],
      pelanggan: [],
      kampanye: [],
      teritorial: [],
      stok: [],
      pengetahuanProduk: [],
      skemaHarga: [],
      rebate: [],
      garansi: [],
      produkKatalog: [inputForm, referensi]
    });
    const lama = {
      ...baru,
      produk: {
        ...baru.produk,
        item: [{ ...inputForm, isActive: true }, produkDihapus, { ...referensi, isActive: false }]
      }
    };

    const hasilPaduan = padukanKonten(lama, baru);
    expect(hasilPaduan.produk.item.filter((p) => p.id === 'produk-manual-user-1')).toHaveLength(1);
    expect(hasilPaduan.produk.item.find((p) => p.id === 'produk-manual-user-1')?.isActive).toBe(true);
    expect(hasilPaduan.produk.item.some((p) => p.id === 'produk-manual-terhapus')).toBe(false);
  });
});
