import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { bangunKontenDefault } from '../../src/utils/website';
import { adalahKonfigurasiSitus, muatSnapshot } from '../../src/utils/websitePrimitives';
import { TEMPLATES_SITUS, tampilanEfektif } from '../../src/utils/tampilan';
import { EditorTampilan } from '../../src/components/modules/website/editor/tampilanEditor';
import { muatKatalogToko } from '../../src/services/commerceCatalog';
import { buatKatalogProdukDariDaftarHarga } from '../../src/utils/productCatalog';

function snapshot() {
  return bangunKontenDefault({
    izinEdar: [], sertifikat: [], pemasok: [], pelanggan: [], kampanye: [], teritorial: [],
    stok: [], pengetahuanProduk: [], skemaHarga: [], rebate: [], garansi: [], produkKatalog: []
  });
}

describe('sumber snapshot situs publik', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('tidak menampilkan Toko Online di header meski snapshot CMS masih menyimpan tautannya', async () => {
    const cfg = snapshot();
    cfg.header.portalTeks = 'Toko Online';
    cfg.header.portalUrl = 'https://store.example.test/';
    const sebelum = structuredClone(cfg);
    const storage = { getItem: () => null };
    vi.stubGlobal('window', { location: { search: '' }, localStorage: storage });
    vi.stubGlobal('sessionStorage', storage);
    const { default: PublicWebsite } = await import('../../src/components/modules/website/site/PublicWebsite');
    const html = renderToString(createElement(PublicWebsite, { konfigurasi: cfg, padaMasuk: () => {} }));
    const header = html.match(/<header\b[\s\S]*?<\/header>/)?.[0];
    expect(header).toBeDefined();
    expect(header).not.toContain('Toko Online');
    expect(header).not.toContain(cfg.header.portalUrl);
    expect(header).toContain(cfg.header.utamaTeks);
    expect(header).toContain('Masuk');
    expect(cfg).toEqual(sebelum);
  });

  it('memuat seluruh halaman proyeksi katalog yang versinya konsisten', async () => {
    const cfg = snapshot();
    const produk = buatKatalogProdukDariDaftarHarga()[0];
    if (!produk) throw new Error('Produk uji tidak tersedia');
    const items = Array.from({ length: 101 }, (_, index) => ({ ...produk, id: `test-${index}`, isActive: true }));
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ enabled: true }))
      .mockResolvedValueOnce(Response.json({ items: items.slice(0, 100), total: 101, page: 1, limit: 100, version: 3 }))
      .mockResolvedValueOnce(Response.json({ items: items.slice(100), total: 101, page: 2, limit: 100, version: 3 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await muatKatalogToko(cfg, new AbortController().signal)).toHaveLength(101);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('menolak proyeksi yang berubah antar halaman dan tidak menggunakan hasil parsial', async () => {
    const cfg = snapshot();
    const produk = buatKatalogProdukDariDaftarHarga()[0];
    if (!produk) throw new Error('Produk uji tidak tersedia');
    const items = Array.from({ length: 100 }, (_, index) => ({ ...produk, id: `test-${index}`, isActive: true }));
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({ enabled: true }))
      .mockResolvedValueOnce(Response.json({ items, total: 101, page: 1, limit: 100, version: 3 }))
      .mockResolvedValueOnce(Response.json({ items: [produk], total: 101, page: 2, limit: 100, version: 4 })));
    await expect(muatKatalogToko(cfg, new AbortController().signal)).rejects.toThrow('Katalog berubah');
  });

  it('menerima snapshot bawaan dan snapshot lama tanpa tampilan atau varian SKU', () => {
    const bawaan = JSON.parse(readFileSync('public/website-published.json', 'utf8')) as unknown;
    expect(adalahKonfigurasiSitus(bawaan)).toBe(true);
    const lama = snapshot();
    delete lama.tampilan;
    expect(adalahKonfigurasiSitus(lama)).toBe(true);
  });

  it.each([
    undefined,
    { warnaUtama: ' #0D9488 ', warnaAksen: '#0F766E' },
    { warnaUtama: 'invalid', warnaAksen: '' }
  ])('menampilkan merek biru pada snapshot lama atau warna tidak valid (%j)', async (tampilan) => {
    const cfg = snapshot();
    cfg.tampilan = tampilan ? { ...tampilanEfektif({}), ...tampilan } : undefined;
    const sebelum = structuredClone(cfg);
    const storage = { getItem: () => null };
    vi.stubGlobal('window', { location: { search: '' }, localStorage: storage });
    vi.stubGlobal('sessionStorage', storage);
    const { default: PublicWebsite } = await import('../../src/components/modules/website/site/PublicWebsite');
    const html = renderToString(createElement(PublicWebsite, { konfigurasi: cfg }));
    expect(html).toContain('--brand:#2a6199;--brand-aksen:#245382');
    expect(cfg).toEqual(sebelum);
  });

  it('mempertahankan warna kustom selain tosca lama serta pilihan tata letak', () => {
    const tampilan = {
      warnaUtama: '#4338CA',
      warnaAksen: '#9f1239',
      templateId: 'remedi-gelap' as const,
      fontId: 'open-sans' as const
    };
    expect(tampilanEfektif({ tampilan })).toMatchObject({
      ...tampilan,
      warnaUtama: '#4338ca'
    });
  });

  it('menawarkan dua template tanpa mengubah snapshot template lama', () => {
    const cfg = snapshot();
    cfg.tampilan = { ...tampilanEfektif({}), templateId: 'remedi-vscode' };
    const sebelum = structuredClone(cfg);
    const html = renderToString(createElement(EditorTampilan, { cfg, onGanti: () => {} }));
    expect(html).toContain('Template 1 — REMEDI Klasik');
    expect(html).toContain('Template 2 — REMEDI Modern');
    expect(html).toContain('Draf memakai template lama');
    expect(TEMPLATES_SITUS).toHaveLength(2);
    expect(tampilanEfektif(cfg).templateId).toBe('remedi-vscode');
    expect(cfg).toEqual(sebelum);
  });

  it('merender hero modern dari konten CMS tanpa mengubah template klasik', async () => {
    const cfg = snapshot();
    cfg.hero.isActive = true;
    cfg.hero.judul = 'Konten AMS dari CMS';
    cfg.hero.banner = [
      { id: 'satu', isActive: true, judul: 'Sorotan pertama', imageUrl: 'media:gambar-1' },
      { id: 'dua', isActive: true, judul: 'Sorotan kedua', imageUrl: '/gambar-2.png' }
    ];
    const storage = { getItem: () => null };
    vi.stubGlobal('window', { location: { search: '' }, localStorage: storage });
    vi.stubGlobal('sessionStorage', storage);
    const { default: PublicWebsite } = await import('../../src/components/modules/website/site/PublicWebsite');
    const klasik = renderToString(createElement(PublicWebsite, { konfigurasi: cfg }));
    expect(klasik).toContain('situs-hero-utama');
    expect(klasik).not.toContain('modern-hero__inner');
    cfg.tampilan = { ...tampilanEfektif(cfg), templateId: 'remedi-modern' };
    const modern = renderToString(createElement(PublicWebsite, { konfigurasi: cfg }));
    expect(modern).toContain('template-remedi-modern');
    expect(modern).toContain('Sorotan pertama');
    expect(modern).toContain('/api/website/media/gambar-1');
    expect(modern).toContain('Banner berikutnya');
    expect(modern).toContain('id="formulir-rfq-publik"');
    cfg.hero.isActive = false;
    expect(renderToString(createElement(PublicWebsite, { konfigurasi: cfg }))).not.toContain('modern-hero__inner');
  });

  it('menolak snapshot tidak lengkap atau struktur yang akan merusak renderer', () => {
    const lengkap = snapshot();
    expect(adalahKonfigurasiSitus({ identitas: lengkap.identitas, hero: lengkap.hero })).toBe(false);
    expect(adalahKonfigurasiSitus({ ...lengkap, produk: { ...lengkap.produk, item: null } })).toBe(false);
    expect(adalahKonfigurasiSitus({ ...lengkap, tentang: { ...lengkap.tentang, paragraf: [null] } })).toBe(false);
    expect(adalahKonfigurasiSitus({ ...lengkap, footerKolom: [{ id: 'footer', judul: 'Footer', tautan: {} }] })).toBe(false);
    expect(adalahKonfigurasiSitus({
      ...lengkap,
      produk: { ...lengkap.produk, item: [{ id: 'p', isActive: true, nama: 'Produk', kategori: 2, produsen: '', nomorIzinEdar: '' }] }
    })).toBe(false);
  });

  it('menolak harga jual tidak valid dan harga terverifikasi tanpa nominal', () => {
    const cfg = snapshot();
    const [produk] = buatKatalogProdukDariDaftarHarga();
    if (!produk) throw new Error('Produk uji tidak tersedia');
    cfg.produk.item = [{ ...produk, isActive: true }];
    expect(adalahKonfigurasiSitus(cfg)).toBe(true);
    cfg.produk.item[0]!.varianSku![0]!.hargaJualTerverifikasi = true;
    expect(adalahKonfigurasiSitus(cfg)).toBe(false);
    cfg.produk.item[0]!.varianSku![0]!.hargaJualIdr = 15000;
    expect(adalahKonfigurasiSitus(cfg)).toBe(true);
    cfg.produk.item[0]!.varianSku![0]!.hargaJualIdr = 1.5;
    expect(adalahKonfigurasiSitus(cfg)).toBe(false);
  });

  it('memeriksa berat kemasan positif yang terverifikasi hanya untuk SKU yang ada', () => {
    const cfg = snapshot();
    const [produk] = buatKatalogProdukDariDaftarHarga();
    if (!produk) throw new Error('Produk uji tidak tersedia');
    cfg.produk.item = [{ ...produk, isActive: true }];
    const varian = cfg.produk.item[0]!.varianSku![0]!;
    expect(adalahKonfigurasiSitus(cfg)).toBe(true);
    varian.beratPengirimanTerverifikasi = true;
    expect(adalahKonfigurasiSitus(cfg)).toBe(false);
    varian.beratPengirimanGram = 500;
    expect(adalahKonfigurasiSitus(cfg)).toBe(true);
    varian.kodeSKU = '';
    expect(adalahKonfigurasiSitus(cfg)).toBe(false);
    varian.kodeSKU = 'SKU-UJI';
    for (const berat of [0, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
      varian.beratPengirimanGram = berat;
      expect(adalahKonfigurasiSitus(cfg)).toBe(false);
    }
  });

  it('mengutamakan status server meskipun jam cache lokal lebih baru', async () => {
    const lokal = { ...snapshot(), isPublished: true, lastModifiedAt: 9999999999999 };
    const server = { ...snapshot(), isPublished: false, lastModifiedAt: 1 };
    vi.stubGlobal('window', { location: { search: '' } });
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => key === 'ams_alkes_website_published' ? JSON.stringify(lokal) : null
    });
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ config: server }));
    vi.stubGlobal('fetch', fetchMock);

    const { tentukanKontenTayang } = await import('../../src/components/modules/website/site/PublicWebsiteApp');
    expect(await tentukanKontenTayang()).toEqual({ konfigurasi: server, status: 'tahan' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('menggunakan cache lokal ketika kedua snapshot jaringan tidak tersedia', async () => {
    const lokal = { ...snapshot(), isPublished: true };
    vi.stubGlobal('window', { location: { search: '' } });
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => key === 'ams_alkes_website_published' ? JSON.stringify(lokal) : null
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('not found', { status: 404 })));

    const { tentukanKontenTayang } = await import('../../src/components/modules/website/site/PublicWebsiteApp');
    expect(await tentukanKontenTayang()).toEqual({ konfigurasi: lokal, status: 'tayang' });
  });

  it('tidak menayangkan cache usang ketika server menyatakan belum ada publikasi', async () => {
    const lokal = { ...snapshot(), isPublished: true };
    vi.stubGlobal('window', { location: { search: '' } });
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => key === 'ams_alkes_website_published' ? JSON.stringify(lokal) : null
    });
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ error: 'WEBSITE_NOT_PUBLISHED' }, { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const { tentukanKontenTayang } = await import('../../src/components/modules/website/site/PublicWebsiteApp');
    expect(await tentukanKontenTayang()).toEqual({ konfigurasi: null, status: 'belum' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('menunggu server sebelum merender cache lokal pada halaman awal dan /web', async () => {
    const lokal = { ...snapshot(), isPublished: true };
    lokal.hero.judul = 'Konten cache lama';
    vi.stubGlobal('window', { location: { search: '' } });
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => key === 'ams_alkes_website_published' ? JSON.stringify(lokal) : null
    });

    const { default: PublicWebsiteApp } = await import('../../src/components/modules/website/site/PublicWebsiteApp');
    const { default: HalamanDepan } = await import('../../src/components/modules/website/site/HalamanDepan');
    const web = renderToString(createElement(PublicWebsiteApp));
    const beranda = renderToString(createElement(HalamanDepan, { onMasuk: () => {} }));
    expect(web).toContain('Memuat konten situs');
    expect(beranda).toContain('Memuat halaman');
    expect(web).not.toContain('Konten cache lama');
    expect(beranda).not.toContain('Konten cache lama');
  });

  it('mempertahankan satu formulir RFQ yang tersembunyi di halaman tanpa kontak', async () => {
    const storage = { getItem: () => null };
    vi.stubGlobal('sessionStorage', storage);
    const { default: PublicWebsite } = await import('../../src/components/modules/website/site/PublicWebsite');
    for (const halaman of ['kontak', 'layanan', 'produk', 'sumber-daya', 'beranda']) {
      vi.stubGlobal('window', { location: { search: `?halaman=${halaman}` }, localStorage: storage });
      const html = renderToString(createElement(PublicWebsite, { konfigurasi: snapshot() }));
      expect(html.match(/id="formulir-rfq-publik"/g)).toHaveLength(1);
      expect(html).toMatch(halaman === 'kontak' || halaman === 'layanan'
        ? /<div><section[^>]*id="formulir-rfq-publik"/
        : /<div hidden=""><section[^>]*id="formulir-rfq-publik"/);
    }
  });

  it('menghentikan permintaan snapshot yang tidak merespons', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    })));
    const janji = muatSnapshot('/api/website/published');
    await vi.advanceTimersByTimeAsync(5000);
    await expect(janji).resolves.toBeNull();
  });

  it('memulai cadangan lebih awal agar dua permintaan macet tidak menunda cache selama sepuluh detik', async () => {
    vi.useFakeTimers();
    const lokal = { ...snapshot(), isPublished: true };
    vi.stubGlobal('window', { location: { search: '' } });
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => key === 'ams_alkes_website_published' ? JSON.stringify(lokal) : null
    });
    const fetchMock = vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    vi.stubGlobal('fetch', fetchMock);

    const { tentukanKontenTayang } = await import('../../src/components/modules/website/site/PublicWebsiteApp');
    const hasil = tentukanKontenTayang();
    await vi.advanceTimersByTimeAsync(5300);
    await expect(hasil).resolves.toEqual({ konfigurasi: lokal, status: 'tayang' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
