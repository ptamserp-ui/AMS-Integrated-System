import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebsiteTranslationService } from '../../server/websiteTranslation';
import { translateWebsiteUi } from '../../src/components/modules/website/site/WebsiteLanguage';

const ENV_KEYS = ['DEEPL_AUTH_KEY', 'DEEPL_API_URL'] as const;
const previousEnvironment = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const temporaryDirectories: string[] = [];

afterEach(async () => {
  vi.unstubAllGlobals();
  for (const key of ENV_KEYS) {
    const previous = previousEnvironment[key];
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
  while (temporaryDirectories.length > 0) {
    const directory = temporaryDirectories.pop();
    if (directory) await fs.rm(directory, { recursive: true, force: true });
  }
});

async function createService(): Promise<WebsiteTranslationService> {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ams-website-translation-'));
  temporaryDirectories.push(directory);
  return new WebsiteTranslationService(directory);
}

function mockDeepL(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const request = JSON.parse(String(init?.body)) as { text: string[] };
    return new Response(
      JSON.stringify({
        translations: request.text.map((text) => ({ text: `EN: ${text}` }))
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('WebsiteTranslationService', () => {
  it('localizes known website controls while leaving unrecognized text unchanged', () => {
    expect(translateWebsiteUi('Masuk', 'en')).toBe('Sign in');
    expect(translateWebsiteUi('Masuk', 'id')).toBe('Masuk');
    expect(translateWebsiteUi('Custom CMS phrase', 'en')).toBe('Custom CMS phrase');
  });

  it('translates public copy, preserves identifiers, and serves the persistent cache', async () => {
    process.env.DEEPL_AUTH_KEY = 'test-key';
    const fetchMock = mockDeepL();
    const service = await createService();
    const source = {
      identitas: { nama: 'PT REMEDI', tagline: 'Solusi alat kesehatan', metaDeskripsi: 'Distributor alat kesehatan' },
      hero: {
        judul: 'Solusi kesehatan terpadu',
        badge: 'Layanan unggulan',
        banner: [{ judul: 'Perawatan lebih baik', imageUrl: '/site/banner.png' }]
      },
      produk: {
        item: [
          {
            nama: 'Model RX-500',
            tipeModel: 'RX-500',
            nomorIzinEdar: 'KEMENKES RI AKL 12345678901',
            statusIzinEdar: 'Aktif',
            spesifikasi: 'Perangkat untuk pemeriksaan laboratorium',
            varianSku: [{ id: 'sku-1', referensiHarga: 'Daftar harga AMS V6; wajib diverifikasi' }]
          }
        ]
      }
    };

    const first = await service.translate(source);
    const second = await service.translate(source);

    expect(first.config.identitas).toMatchObject({
      nama: 'PT REMEDI',
      tagline: 'EN: Solusi alat kesehatan',
      metaDeskripsi: 'EN: Distributor alat kesehatan'
    });
    expect(first.config.hero).toMatchObject({
      judul: 'EN: Solusi kesehatan terpadu',
      badge: 'EN: Layanan unggulan',
      banner: [{ judul: 'EN: Perawatan lebih baik', imageUrl: '/site/banner.png' }]
    });
    expect(first.config.produk).toMatchObject({
      item: [
        {
          nama: 'Model RX-500',
          tipeModel: 'RX-500',
          nomorIzinEdar: 'KEMENKES RI AKL 12345678901',
          statusIzinEdar: 'Aktif',
          spesifikasi: 'EN: Perangkat untuk pemeriksaan laboratorium',
          varianSku: [{ id: 'sku-1', referensiHarga: 'EN: Daftar harga AMS V6; wajib diverifikasi' }]
        }
      ]
    });
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      Authorization: 'DeepL-Auth-Key test-key'
    });
    await expect(fs.readFile(path.join(temporaryDirectories[0], 'website-translation-en.json'), 'utf8'))
      .resolves.not.toContain('test-key');
  });

  it('rebuilds older translation cache entries after catalog references become translatable', async () => {
    process.env.DEEPL_AUTH_KEY = 'test-key';
    const fetchMock = mockDeepL();
    const service = await createService();
    const source = {
      produk: {
        item: [{ varianSku: [{ id: 'sku-1', referensiHarga: 'Daftar harga AMS V6; wajib diverifikasi' }] }]
      }
    };
    const legacyHash = createHash('sha256').update(JSON.stringify(source)).digest('hex');
    await fs.writeFile(
      path.join(temporaryDirectories[0]!, 'website-translation-en.json'),
      JSON.stringify({
        sourceHash: legacyHash,
        targetLanguage: 'EN-US',
        config: {
          produk: {
            item: [{ varianSku: [{ id: 'sku-1', referensiHarga: 'Daftar harga AMS V6; wajib diverifikasi' }] }]
          }
        }
      })
    );

    const result = await service.translate(source);

    expect(result.config.produk).toMatchObject({
      item: [{ varianSku: [{ referensiHarga: 'EN: Daftar harga AMS V6; wajib diverifikasi' }] }]
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to MyMemory when DEEPL_AUTH_KEY is missing or DeepL quota is exceeded, and reuses the persistent dictionary', async () => {
    delete process.env.DEEPL_AUTH_KEY;
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url);
      if (target.includes('deepl.com')) {
        return new Response(JSON.stringify({ message: 'Quota exceeded' }), { status: 456 });
      }
      if (target.includes('mymemory.translated.net')) {
        const parsed = new URL(target);
        const q = parsed.searchParams.get('q') ?? '';
        return new Response(
          JSON.stringify({
            responseStatus: 200,
            quotaFinished: false,
            responseData: { translatedText: `MM: ${q}` }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL ${target} (${init?.method})`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const service = await createService();

    const first = await service.translate({
      hero: { judul: 'Solusi alat kesehatan' }
    });
    expect(first.config.hero).toMatchObject({ judul: 'MM: Solusi alat kesehatan' });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Adding one new field with DEEPL_AUTH_KEY returning 456 only translates the new string via fallback
    process.env.DEEPL_AUTH_KEY = 'exhausted-key';
    const second = await service.translate({
      hero: { judul: 'Solusi alat kesehatan', subjudul: 'Distribusi resmi CDAKB' }
    });
    expect(second.config.hero).toMatchObject({
      judul: 'MM: Solusi alat kesehatan',
      subjudul: 'MM: Distribusi resmi CDAKB'
    });
    // 1 DeepL attempt (456) + 1 MyMemory call only for the new string
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('returns 503 TRANSLATION_UNAVAILABLE when all translation providers fail with no cached dictionary', async () => {
    delete process.env.DEEPL_AUTH_KEY;
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })));
    const service = await createService();

    await expect(service.translate({ hero: { judul: 'Konten situs bahasa Indonesia' } })).rejects.toMatchObject({
      code: 'TRANSLATION_UNAVAILABLE',
      statusCode: 503
    });
  });

  it('batches more than fifty distinct text fields into separate DeepL requests', async () => {
    process.env.DEEPL_AUTH_KEY = 'test-key';
    const fetchMock = mockDeepL();
    const service = await createService();
    const source = {
      hero: {
        item: Array.from({ length: 51 }, (_, index) => ({ judul: `Konten pemasaran nomor ${index}` }))
      }
    };

    await service.translate(source);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const batchSizes = fetchMock.mock.calls.map(([, init]) => {
      const request = JSON.parse(String(init?.body)) as { text: string[] };
      return request.text.length;
    });
    expect(batchSizes).toEqual([50, 1]);
  });
});
