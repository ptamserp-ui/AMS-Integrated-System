import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const CACHE_FILE = 'website-translation-en.json';
const DICT_FILE = 'website-translation-en-dict.json';
const TRANSLATION_CACHE_VERSION = 2;
const MAX_REQUEST_BYTES = 128 * 1024;
const MAX_TEXTS_PER_REQUEST = 50;
const MYMEMORY_MAX_CHUNK_CHARS = 450;
const MYMEMORY_CONCURRENCY = 5;
const TRANSLATABLE_FIELDS = new Set([
  'badge',
  'caption',
  'catatan',
  'contoh',
  'deskripsi',
  'eyebrow',
  'footerCatatan',
  'isi',
  'jenis',
  'jabatan',
  'jawaban',
  'jamOperasional',
  'judul',
  'judulSitus',
  'keterangan',
  'kategori',
  'kutipan',
  'label',
  'metaDeskripsi',
  'metaJudul',
  'paragraf',
  'pesanPembukaWA',
  'poinJual',
  'pertanyaan',
  'ringkasan',
  'referensiHarga',
  'spesifikasi',
  'tahap',
  'subjudul',
  'tagline',
  'teks',
  'teksCta',
  'teksCtaCadangan',
  'teksCtaUtama',
  'teksTautan',
  'testimoni',
  'utamaTeks',
  'cadanganTeks',
  'portalTeks',
  'valueProposition'
]);

export class WebsiteTranslationError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string
  ) {
    super(message);
    this.name = 'WebsiteTranslationError';
  }
}

interface CacheEntry {
  sourceHash: string;
  targetLanguage: 'EN-US';
  config: Record<string, unknown>;
}

interface TranslationResponse {
  translations?: Array<{ text?: string }>;
}

function isTranslatableText(field: string, value: string): boolean {
  const text = value.trim();
  return (
    TRANSLATABLE_FIELDS.has(field) &&
    text.length > 1 &&
    /[A-Za-z\u00c0-\u024f\u1e00-\u1eff]/.test(text) &&
    !/^(?:https?:\/\/|mailto:|www\.)/i.test(text) &&
    !/^[A-Z\d\s._:/+-]+$/.test(text)
  );
}

function collectTexts(value: unknown, texts: Set<string>, field = ''): void {
  if (typeof value === 'string') {
    if (isTranslatableText(field, value)) texts.add(value);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectTexts(item, texts, field));
    return;
  }
  if (value && typeof value === 'object') {
    Object.entries(value).forEach(([key, child]) => collectTexts(child, texts, key));
  }
}

function applyTranslations(
  value: unknown,
  translations: Map<string, string>,
  field = ''
): unknown {
  if (typeof value === 'string') {
    return isTranslatableText(field, value) ? translations.get(value) ?? value : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => applyTranslations(item, translations, field));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, applyTranslations(child, translations, key)])
    );
  }
  return value;
}

function getApiBaseUrl(): string {
  const configured = process.env.DEEPL_API_URL?.trim();
  const baseUrl = configured || 'https://api-free.deepl.com';
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new WebsiteTranslationError('Konfigurasi URL DeepL tidak valid.', 500, 'DEEPL_INVALID_URL');
  }
  if (
    parsed.protocol !== 'https:' ||
    !['api-free.deepl.com', 'api.deepl.com'].includes(parsed.hostname) ||
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash
  ) {
    throw new WebsiteTranslationError('URL DeepL harus menggunakan endpoint resmi Free atau Pro.', 500, 'DEEPL_INVALID_URL');
  }
  return parsed.origin;
}

function makeBatches(texts: string[]): string[][] {
  const batches: string[][] = [];
  let batch: string[] = [];
  for (const text of texts) {
    const candidate = [...batch, text];
    const body = JSON.stringify({ text: candidate, source_lang: 'ID', target_lang: 'EN-US' });
    if (Buffer.byteLength(body, 'utf8') > MAX_REQUEST_BYTES) {
      if (batch.length === 0) {
        throw new WebsiteTranslationError(
          'Satu bagian konten situs terlalu besar untuk diterjemahkan.',
          413,
          'WEBSITE_TRANSLATION_TEXT_TOO_LARGE'
        );
      }
      batches.push(batch);
      batch = [text];
    } else {
      batch = candidate;
    }
    if (batch.length === MAX_TEXTS_PER_REQUEST) {
      batches.push(batch);
      batch = [];
    }
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

export class WebsiteTranslationService {
  private readonly cachePath: string;
  private readonly dictPath: string;
  private readonly inFlight = new Map<string, Promise<CacheEntry>>();
  private memoryCache: CacheEntry | null = null;

  constructor(dataDirectory: string) {
    this.cachePath = path.join(dataDirectory, CACHE_FILE);
    this.dictPath = path.join(dataDirectory, DICT_FILE);
  }

  async translate(config: Record<string, unknown>): Promise<CacheEntry> {
    const serialized = JSON.stringify(config);
    const sourceHash = createHash('sha256')
      .update(`website-translation-v${TRANSLATION_CACHE_VERSION}\0`)
      .update(serialized)
      .digest('hex');
    if (this.memoryCache?.sourceHash === sourceHash && this.memoryCache.targetLanguage === 'EN-US') {
      return this.memoryCache;
    }
    const cached = await this.readCache();
    if (cached?.sourceHash === sourceHash && cached.targetLanguage === 'EN-US') {
      this.memoryCache = cached;
      return cached;
    }

    const existing = this.inFlight.get(sourceHash);
    if (existing) return existing;

    const translation = this.translateAndCache(config, sourceHash);
    this.inFlight.set(sourceHash, translation);
    try {
      return await translation;
    } finally {
      this.inFlight.delete(sourceHash);
    }
  }

  private async translateAndCache(
    config: Record<string, unknown>,
    sourceHash: string
  ): Promise<CacheEntry> {
    const texts = new Set<string>();
    collectTexts(config, texts);
    if (texts.size === 0) {
      throw new WebsiteTranslationError(
        'Konten situs tidak memiliki teks yang dapat diterjemahkan.',
        422,
        'WEBSITE_TRANSLATION_NO_TEXT'
      );
    }

    const dict = await this.readDict();
    const sourceTexts = Array.from(texts);
    const missing = sourceTexts.filter((text) => !dict.has(text));

    if (missing.length > 0) {
      let translatedCount = 0;
      const apiKey = process.env.DEEPL_AUTH_KEY?.trim();
      let needFallback = !apiKey;

      if (apiKey) {
        try {
          for (const batch of makeBatches(missing)) {
            const translations = await this.requestTranslations(batch, apiKey);
            if (translations.length !== batch.length) {
              throw new WebsiteTranslationError(
                'Layanan terjemahan mengembalikan jumlah hasil yang tidak sesuai.',
                502,
                'DEEPL_INVALID_RESPONSE'
              );
            }
            batch.forEach((text, index) => {
              dict.set(text, translations[index]);
              translatedCount += 1;
            });
          }
        } catch (error) {
          if (error instanceof WebsiteTranslationError && error.statusCode === 413) {
            throw error;
          }
          needFallback = true;
          console.warn(
            `[website-translation] DeepL tidak dapat digunakan (${error instanceof Error ? error.message : 'error'}), beralih ke layanan cadangan.`
          );
        }
      }

      if (needFallback) {
        const stillMissing = missing.filter((text) => !dict.has(text));
        const fallbackCount = await this.translateWithMyMemory(stillMissing, dict);
        translatedCount += fallbackCount;
      }

      if (translatedCount > 0) {
        await this.writeDict(dict);
      }

      const remainingMissing = sourceTexts.filter((text) => !dict.has(text));
      if (remainingMissing.length === sourceTexts.length) {
        throw new WebsiteTranslationError(
          'Layanan terjemahan sedang sibuk atau mencapai batas penggunaan. Coba lagi beberapa saat.',
          503,
          'TRANSLATION_UNAVAILABLE'
        );
      }
    }

    const entry: CacheEntry = {
      sourceHash,
      targetLanguage: 'EN-US',
      config: applyTranslations(config, dict) as Record<string, unknown>
    };
    await this.writeCache(entry);
    this.memoryCache = entry;
    return entry;
  }

  private async translateWithMyMemory(
    texts: string[],
    dict: Map<string, string>
  ): Promise<number> {
    if (texts.length === 0) return 0;
    let cursor = 0;
    let successCount = 0;
    let quotaExhausted = false;

    const worker = async () => {
      while (cursor < texts.length && !quotaExhausted) {
        const index = cursor;
        cursor += 1;
        const source = texts[index];
        try {
          const translated = await this.requestMyMemoryText(source);
          if (translated) {
            dict.set(source, translated);
            successCount += 1;
          }
        } catch (error) {
          if (error instanceof WebsiteTranslationError && error.code === 'MYMEMORY_QUOTA_EXCEEDED') {
            quotaExhausted = true;
          }
        }
      }
    };

    const workers = Array.from({ length: Math.min(MYMEMORY_CONCURRENCY, texts.length) }, () => worker());
    await Promise.all(workers);
    return successCount;
  }

  private splitIntoChunks(text: string): string[] {
    if (text.length <= MYMEMORY_MAX_CHUNK_CHARS) return [text];
    const chunks: string[] = [];
    let rest = text;
    while (rest.length > MYMEMORY_MAX_CHUNK_CHARS) {
      let cut = rest.lastIndexOf('. ', MYMEMORY_MAX_CHUNK_CHARS);
      if (cut < 100) cut = rest.lastIndexOf(' ', MYMEMORY_MAX_CHUNK_CHARS);
      if (cut < 50) cut = MYMEMORY_MAX_CHUNK_CHARS;
      else cut += 1;
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) chunks.push(rest);
    return chunks;
  }

  private async requestMyMemoryText(text: string): Promise<string | null> {
    const chunks = this.splitIntoChunks(text);
    const parts: string[] = [];
    const contactEmail = process.env.MYMEMORY_EMAIL?.trim();
    for (const chunk of chunks) {
      const params = new URLSearchParams({ q: chunk, langpair: 'id|en' });
      if (contactEmail) params.set('de', contactEmail);
      let response: Response;
      try {
        response = await fetch(`https://api.mymemory.translated.net/get?${params.toString()}`, {
          method: 'GET',
          signal: AbortSignal.timeout(15_000)
        });
      } catch {
        return null;
      }
      if (response.status === 429) {
        throw new WebsiteTranslationError('Kuota cadangan terjemahan tercapai.', 503, 'MYMEMORY_QUOTA_EXCEEDED');
      }
      if (!response.ok) return null;
      const data = (await response.json().catch(() => null)) as {
        quotaFinished?: boolean;
        responseStatus?: number;
        responseData?: { translatedText?: string };
      } | null;
      if (data?.quotaFinished) {
        throw new WebsiteTranslationError('Kuota cadangan terjemahan tercapai.', 503, 'MYMEMORY_QUOTA_EXCEEDED');
      }
      const translated = data?.responseData?.translatedText?.trim();
      if (!translated || (data?.responseStatus && data.responseStatus !== 200)) {
        return null;
      }
      parts.push(translated);
    }
    return parts.join(' ').trim() || null;
  }

  private async readDict(): Promise<Map<string, string>> {
    try {
      const raw = await fs.readFile(this.dictPath, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const map = new Map<string, string>();
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string' && v.trim()) map.set(k, v);
        }
        return map;
      }
      return new Map();
    } catch {
      return new Map();
    }
  }

  private async writeDict(dict: Map<string, string>): Promise<void> {
    await fs.mkdir(path.dirname(this.dictPath), { recursive: true });
    const obj = Object.fromEntries(dict.entries());
    const temporaryPath = `${this.dictPath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(temporaryPath, JSON.stringify(obj), 'utf8');
    await fs.rename(temporaryPath, this.dictPath);
  }

  private async requestTranslations(texts: string[], apiKey: string): Promise<string[]> {
    const baseUrl = getApiBaseUrl();
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/v2/translate`, {
        method: 'POST',
        headers: {
          Authorization: `DeepL-Auth-Key ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ text: texts, source_lang: 'ID', target_lang: 'EN-US' }),
        signal: AbortSignal.timeout(20_000)
      });
    } catch {
      throw new WebsiteTranslationError(
        'Tidak dapat terhubung ke layanan terjemahan. Coba lagi nanti.',
        502,
        'DEEPL_CONNECTION_FAILED'
      );
    }

    if (!response.ok) {
      const statusCode = response.status === 456 || response.status === 429 ? 503 : 502;
      throw new WebsiteTranslationError(
        response.status === 456 || response.status === 429
          ? 'Layanan terjemahan sedang mencapai batas penggunaan. Coba lagi nanti.'
          : 'Layanan terjemahan gagal memproses konten situs.',
        statusCode,
        response.status === 456 ? 'DEEPL_QUOTA_EXCEEDED' : response.status === 429 ? 'DEEPL_RATE_LIMITED' : 'DEEPL_REQUEST_FAILED'
      );
    }

    let data: TranslationResponse;
    try {
      data = (await response.json()) as TranslationResponse;
    } catch {
      throw new WebsiteTranslationError(
        'Layanan terjemahan mengembalikan respons yang tidak valid.',
        502,
        'DEEPL_INVALID_RESPONSE'
      );
    }
    const translated = data.translations?.map((item) => item.text);
    if (!translated || translated.some((text) => typeof text !== 'string' || !text.trim())) {
      throw new WebsiteTranslationError(
        'Layanan terjemahan mengembalikan respons yang tidak lengkap.',
        502,
        'DEEPL_INVALID_RESPONSE'
      );
    }
    return translated as string[];
  }

  private async readCache(): Promise<CacheEntry | null> {
    try {
      const contents = await fs.readFile(this.cachePath, 'utf8');
      const cache = JSON.parse(contents) as CacheEntry;
      if (
        typeof cache.sourceHash === 'string' &&
        cache.targetLanguage === 'EN-US' &&
        cache.config &&
        typeof cache.config === 'object' &&
        !Array.isArray(cache.config)
      ) {
        return cache;
      }
      throw new Error('Bentuk cache terjemahan situs tidak valid.');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  private async writeCache(cache: CacheEntry): Promise<void> {
    await fs.mkdir(path.dirname(this.cachePath), { recursive: true });
    const temporaryPath = `${this.cachePath}.${process.pid}.${cache.sourceHash}.tmp`;
    await fs.writeFile(temporaryPath, JSON.stringify(cache), 'utf8');
    await fs.rename(temporaryPath, this.cachePath);
  }
}
