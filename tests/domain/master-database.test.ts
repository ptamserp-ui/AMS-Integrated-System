import fs from 'fs';
import os from 'os';
import path from 'path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_TABS, MAIN_MENU } from '../../src/components/layout/Navbar';
import SalesModule from '../../src/components/modules/commercial/SalesModule';
import MasterDatabaseModule from '../../src/components/modules/master/MasterDatabaseModule';
import { AMSDatabaseManager } from '../../src/services/pocketbase';
import { utils as spreadsheetUtils, write as writeSpreadsheet, type BookType } from 'xlsx';
import { readImportedSpreadsheetFile, readSpreadsheetFileBuffer, type SpreadsheetReadProgress } from '../../src/utils/spreadsheetImport';
import { applyCustomerMigrationPreview, buildCustomerMigrationPreview } from '../../src/utils/customerMigrationImport';
import {
  buildExcelSpreadsheetXml,
  buildUpdatedCatalogAndOverlay,
  checkMasterDeletionGuard,
  computeMasterDashboardMetrics,
  evaluateNieCompliance,
  generateNextUniqueCode,
  hydrateMasterCollections,
  parseImportedSpreadsheetText,
  validateGenericMasterRecord,
  validateMasterProductInput,
  buildUnifiedMasterProducts,
  type MasterProductFormValues
} from '../../src/utils/masterDatabase';
import {
  CUSTOMER_CATEGORIES_ALKES,
  MASTER_SUBMENU_DEFINITIONS,
  buildSampleTestingRecords
} from '../../src/utils/masterDatabaseSchemas';
import { buatKatalogProdukDariDaftarHarga, produkKatalogUntukWebsite, siapkanKatalogProduk } from '../../src/utils/productCatalog';
import { bangunKontenDefault } from '../../src/utils/website';
import { adalahKonfigurasiSitus } from '../../src/utils/websitePrimitives';
import {
  canReadSyncKey,
  canWriteSyncKey,
  mergeCatalogIntoDraftConfig,
  mergeCatalogIntoPublishedSnapshot
} from '../../server/dataSyncStore';
import { ServerRbacStore } from '../../server/rbacStore';
import type { SesiLogin } from '../../src/utils/autentikasi';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

const sesiPjt: SesiLogin = {
  userId: 'usr-pjt-test',
  namaPengguna: 'pjt.alkes',
  namaLengkap: 'apt. Dewi Kartika',
  email: 'pjt@remediams.com',
  departemen: 'Regulatory & Master Data',
  peran: 'pjt',
  namaPeran: 'Penanggung Jawab Teknis',
  permissions: {
    'master-database': ['view', 'create', 'update', 'delete', 'approve', 'export'],
    'product-catalog': ['view', 'create', 'update', 'export'],
    'dokumen-internal': ['view', 'create', 'update', 'approve', 'export'],
    'sales-marketing': ['view', 'create', 'update', 'export'],
    website: ['view', 'create', 'update', 'publish', 'export']
  },
  masukPada: '2026-12-18T08:00:00.000Z',
  expiresAt: '2026-12-19T08:00:00.000Z'
};

describe('MASTER DATABASE — Fase 1 (UI, Struktur Menu, CRUD, Validasi) & Fase 2 (Integrasi Product Catalog & CMS Website)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('melaporkan nama file dan byte pembacaan aktual sebelum memasuki tahap parsing', async () => {
    vi.stubGlobal('FileReader', class {
      result: ArrayBuffer | null = null;
      onprogress?: (event: { loaded: number; total: number }) => void;
      onload?: () => void;
      readAsArrayBuffer() {
        this.onprogress?.({ loaded: 512, total: 1024 });
        this.result = new ArrayBuffer(1024);
        this.onload?.();
      }
    });
    const updates: SpreadsheetReadProgress[] = [];
    const data = await readSpreadsheetFileBuffer(new File([new ArrayBuffer(1024)], 'migration.xlsx'), (progress) => updates.push(progress));
    expect(data.byteLength).toBe(1024);
    expect(updates).toEqual([
      { fileName: 'migration.xlsx', phase: 'reading', loaded: 0, total: 1024 },
      { fileName: 'migration.xlsx', phase: 'reading', loaded: 512, total: 1024 },
      { fileName: 'migration.xlsx', phase: 'parsing', loaded: 1024, total: 1024 }
    ]);
  });

  it.each(['error', 'abort'])('tidak melaporkan parsing/sukses ketika pembacaan file %s', async (event) => {
    vi.stubGlobal('FileReader', class {
      error = new DOMException('disk unavailable');
      onerror?: () => void;
      onabort?: () => void;
      readAsArrayBuffer() {
        if (event === 'error') this.onerror?.();
        else this.onabort?.();
      }
    });
    const updates: SpreadsheetReadProgress[] = [];
    await expect(readSpreadsheetFileBuffer(new File(['test'], 'migration.xlsx'), (progress) => updates.push(progress))).rejects.toThrow(
      event === 'error' ? 'disk unavailable' : 'dibatalkan'
    );
    expect(updates.map((progress) => progress.phase)).toEqual(['reading']);
  });

  it.each([
    ['xls', 'biff8'], ['xlsx', 'xlsx'], ['xlsm', 'xlsm'], ['xlsb', 'xlsb'],
    ['xlt', 'biff8'], ['xltx', 'xlsx'], ['xltm', 'xlsm'], ['xml', 'xlml']
  ] satisfies Array<[string, BookType]>)('membaca workbook %s biner/XML dengan nomor terformat dan sel kosong tetap sejajar', async (extension, bookType) => {
    const workbook = spreadsheetUtils.book_new();
    const sheet = spreadsheetUtils.aoa_to_sheet([
      ['Category Code', 'Catatan', 'Customer Category Name'],
      [123, '', 'Klinik Uji & Spesialis']
    ]);
    sheet.A2.z = '00000';
    spreadsheetUtils.book_append_sheet(workbook, sheet, 'Master');
    spreadsheetUtils.book_append_sheet(workbook, spreadsheetUtils.aoa_to_sheet([['Other'], ['Ignored']]), 'Other');
    const data: ArrayBuffer = writeSpreadsheet(workbook, { type: 'array', bookType });
    expect(await readImportedSpreadsheetFile(new File([data], `master.${extension}`))).toEqual([
      { 'Category Code': '00123', Catatan: '', 'Customer Category Name': 'Klinik Uji & Spesialis' }
    ]);
  });

  it('tetap membaca template SpreadsheetML lama, CSV quoted multiline, dan TSV', async () => {
    const xml = buildExcelSpreadsheetXml('Master', [
      { key: 'code', label: 'Code' }, { key: 'name', label: 'Name' }
    ], [{ code: '00123', name: 'Klinik & Spesialis' }]);
    expect(await readImportedSpreadsheetFile(new File([xml], 'master.xls'))).toEqual([
      { Code: '00123', Name: 'Klinik & Spesialis' }
    ]);
    expect(await readImportedSpreadsheetFile(new File(['Code,Name\n00123,"Klinik,\nSpesialis"'], 'master.csv'))).toEqual([
      { Code: '00123', Name: 'Klinik,\nSpesialis' }
    ]);
    expect(await readImportedSpreadsheetFile(new File(['Code\tName\n00123\tKlinik'], 'master.tsv'))).toEqual([
      { Code: '00123', Name: 'Klinik' }
    ]);
  });

  it('membaca XLS Excel 5/95 dengan codepage lama tanpa merusak karakter non-ASCII', async () => {
    const { set_cptable } = await import('xlsx');
    set_cptable(await import('xlsx/dist/cpexcel.full.mjs'));
    const workbook = spreadsheetUtils.book_new();
    spreadsheetUtils.book_append_sheet(workbook, spreadsheetUtils.aoa_to_sheet([
      ['Code', 'Name'], ['00123', 'Klinik Caf_']
    ]), 'Master');
    const data: ArrayBuffer = writeSpreadsheet(workbook, { type: 'array', bookType: 'biff5', codepage: 1252 });
    // The BIFF5 writer only emits ASCII; insert the CP1252 byte in the LABEL record fixture.
    const bytes = new Uint8Array(data);
    const label = new TextEncoder().encode('Klinik Caf_');
    const offset = bytes.findIndex((_, index) => label.every((value, position) => bytes[index + position] === value));
    expect(offset).toBeGreaterThanOrEqual(0);
    bytes[offset + label.length - 1] = 0xe9;
    expect(await readImportedSpreadsheetFile(new File([data], 'MASTER.XLS'))).toEqual([
      { Code: '00123', Name: 'Klinik Café' }
    ]);
  });

  it('menolak format asing, workbook rusak, dan berkas terlalu besar', async () => {
    await expect(readImportedSpreadsheetFile(new File(['test'], 'master.pdf'))).rejects.toThrow('Format');
    await expect(readImportedSpreadsheetFile(new File([new ArrayBuffer(4)], 'master.xlsx'))).rejects.toThrow();
    await expect(readImportedSpreadsheetFile(new File([new ArrayBuffer(10 * 1024 * 1024 + 1)], 'master.xls'))).rejects.toThrow('10 MB');
  });

  it('mempertahankan customer migrasi dan metadata review setelah pembacaan ulang penyimpanan lokal', () => {
    const preview = buildCustomerMigrationPreview([{
      rowNumber: 3, values: { KODE: 'MIG/001', 'CUSTOMER SYSTEM': 'Customer Migrasi Uji',
        JENIS: 'APT', SECTOR: 'PVT', 'KODE BARU': 'kodepos-000n' }
    }], [], 'Operator');
    const manager = new AMSDatabaseManager();
    manager.saveMasterDbCollections({ 'customer-master': preview.records, 'customer-category': [] });
    const reloaded = new AMSDatabaseManager().getMasterDbCollections();
    expect(reloaded?.['customer-master']).toEqual(preview.records);
    expect(reloaded?.['customer-master'][0]).toMatchObject({
      code: 'MIG/001', status: 'Inactive', approvalStatus: 'Pending Approval', migrationNeedsReview: true
    });
    expect(reloaded?.['customer-category']).toEqual([]);
  });

  it('menyimpan pelengkapan customer pada ID lama tanpa duplikat setelah reload dan impor ulang', () => {
    const rows = [{ rowNumber: 3, values: { KODE: 'MIG/001', 'CUSTOMER SYSTEM': 'Customer Migrasi Uji' } }];
    const existing = buildCustomerMigrationPreview(rows, [], 'Creator').records;
    const incoming = [{ ...rows[0], values: { ...rows[0].values, ALAMAT: 'Jalan Uji', phone: '08123456789' } }];
    const preview = buildCustomerMigrationPreview(incoming, existing, 'Editor', 'fill-empty');
    expect(preview.updates).toHaveLength(1);
    new AMSDatabaseManager().saveMasterDbCollections({ 'customer-master': applyCustomerMigrationPreview(preview, existing) });
    const reloaded = new AMSDatabaseManager().getMasterDbCollections()?.['customer-master'];
    expect(reloaded).toHaveLength(1);
    expect(reloaded?.[0]).toMatchObject({ id: existing[0].id, code: 'MIG/001', createdBy: 'Creator',
      modifiedBy: 'Editor', status: 'Inactive', approvalStatus: 'Pending Approval',
      billingAddress: 'Jalan Uji', shippingAddress: 'Jalan Uji', phone: '08123456789' });
    const repeat = buildCustomerMigrationPreview(incoming, reloaded ?? [], 'Editor', 'fill-empty');
    expect(repeat.records).toHaveLength(0);
    expect(repeat.updates).toHaveLength(0);
  });

  it('menempatkan Master Database di menu utama sejajar divisi lain dan memindahkan Internal Document menjadi Master Documents', () => {
    expect(MAIN_MENU).toContainEqual({ kind: 'tab', id: 'master-database' });
    expect(MAIN_MENU).not.toContainEqual({ kind: 'tab', id: 'dokumen-internal' });
    expect(ALL_TABS.find((t) => t.id === 'master-database')?.label).toBe('Master Database');

    const salesHtml = renderToStaticMarkup(
      createElement(SalesModule, {
        currentRole: 'sales_manager',
        sesi: sesiPjt,
        onBukaMasterCustomer: () => undefined
      })
    );
    expect(salesHtml).toContain('Buka Master Customer (Master Database)');
    expect(salesHtml).toContain('Master Database → Master Documents');
    expect(salesHtml).not.toContain('>Customer Database</button>');
  });

  it('memiliki 15 submenu Master Product, 9 submenu Principal/Supplier, 11 submenu Customer, dan 11 kategori customer resmi', () => {
    const prodSubs = MASTER_SUBMENU_DEFINITIONS.filter((d) => d.groupId === 'master-product');
    const supSubs = MASTER_SUBMENU_DEFINITIONS.filter((d) => d.groupId === 'master-supplier');
    const custSubs = MASTER_SUBMENU_DEFINITIONS.filter((d) => d.groupId === 'master-customer');

    expect(prodSubs).toHaveLength(15);
    expect(supSubs).toHaveLength(9);
    expect(custSubs).toHaveLength(11);
    expect(CUSTOMER_CATEGORIES_ALKES).toEqual([
      'Rumah Sakit Pemerintah',
      'Rumah Sakit Swasta',
      'Klinik',
      'Puskesmas',
      'Laboratorium',
      'Apotek',
      'Toko Alat Kesehatan',
      'Distributor',
      'Institusi Pemerintah',
      'Perusahaan Swasta',
      'End User'
    ]);
  });

  it('merender Dashboard Master Database, Product Master, dan Customer Master dengan lancar', () => {
    const manager = new AMSDatabaseManager();
    manager.simpanProdukKatalog(buatKatalogProdukDariDaftarHarga().slice(0, 5));

    const dashboardHtml = renderToStaticMarkup(
      createElement(MasterDatabaseModule, {
        currentRole: 'pjt',
        sesi: sesiPjt,
        initialSubmenu: 'dashboard'
      })
    );
    expect(dashboardHtml).toContain('MASTER DATABASE');
    expect(dashboardHtml).toContain('Total Master Product');
    expect(dashboardHtml).toContain('Product by Category');
    expect(dashboardHtml).toContain('Customer by Category');
    expect(dashboardHtml).toContain('Supplier by Status');
    expect(dashboardHtml).toContain('Data Completeness Overview');
    expect(dashboardHtml).toContain('Master Documents');

    const productHtml = renderToStaticMarkup(
      createElement(MasterDatabaseModule, {
        currentRole: 'pjt',
        sesi: sesiPjt,
        initialSubmenu: 'product-master'
      })
    );
    expect(productHtml).toContain('Product Master — Katalog Induk Alat Kesehatan');
    expect(productHtml).toContain('REF-DH-V6-001');
  });

  it('Fase 2: menyinkronkan penambahan & perubahan Master Product dengan Product Catalog, CMS Website draft, dan snapshot website publik tanpa memutus pengaturan tayang', () => {
    const awalKatalog = siapkanKatalogProduk(buatKatalogProdukDariDaftarHarga().slice(0, 3));
    const defaultSite = bangunKontenDefault({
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
      produkKatalog: awalKatalog
    });

    // Selaraskan daftar produk CMS dengan struktur keluarga produk katalog seperti WebsiteModule
    defaultSite.produk.item = produkKatalogUntukWebsite(awalKatalog, defaultSite.produk.item);
    const itemPertama = defaultSite.produk.item[0]!;
    defaultSite.isPublished = true;
    defaultSite.produk.isActive = true;
    defaultSite.produk.item[0] = {
      ...itemPertama,
      isActive: true,
      hargaJualIdr: 175000,
      hargaJualTerverifikasi: true
    };

    // 1) Update produk eksisting dari Master Product
    const unifiedAwal = buildUnifiedMasterProducts({
      katalog: awalKatalog,
      overlays: {},
      websiteDraft: defaultSite,
      websitePublished: defaultSite
    });
    expect(unifiedAwal).toHaveLength(3);
    expect(unifiedAwal[0]?.publishedOnWebsite).toBe(true);

    const editInput: MasterProductFormValues = {
      ...unifiedAwal[0]!,
      productName: 'Masker Bedah Medis Steril Pro-3Ply Updated',
      sellingPrice: 185000,
      registrationNumber: 'KEMENKES RI AKD 21603022991',
      registrationStatus: 'Aktif',
      registrationExpiryDate: '2030-06-30',
      barcode: '8997026000017',
      kfaCode: '93009911'
    };

    const validEdit = validateMasterProductInput(editInput, unifiedAwal, awalKatalog, [], false);
    expect(validEdit.valid).toBe(true);

    const hasilEdit = buildUpdatedCatalogAndOverlay({
      input: editInput,
      existingKatalog: awalKatalog,
      existingOverlays: {},
      actorName: 'apt. Dewi Kartika',
      autoApprove: true
    });

    // 2) Tambah produk baru dari Master Product
    const createInput: MasterProductFormValues = {
      productIdCode: 'PRD-0004',
      skuCode: 'ALK-USG-900',
      productName: 'Portable Color Doppler Ultrasound U900',
      productDescription: '15 inch LED, Convex + Linear Probe, Battery 3 Hours',
      category: 'Alat',
      subCategory: 'Radiologi',
      brand: 'Remedi',
      productType: 'Unit Elektromedik & Modalitas',
      regulatoryCategory: 'Elektromedik Non Radiasi',
      riskClass: 'Kelas C',
      manufacturer: 'PT Anugrahmitra Selaras',
      originCountry: 'Indonesia',
      principalName: 'PT Anugrahmitra Selaras',
      supplierName: 'PT Medika Manufaktur Nusantara',
      requiresNie: true,
      nieType: 'AKD',
      registrationNumber: 'KEMENKES RI AKD 21501320888',
      nieHolderName: 'PT Anugrahmitra Selaras',
      registrationStatus: 'Aktif',
      registrationIssueDate: '2026-01-10',
      registrationExpiryDate: '2031-01-10',
      kfaCode: '92008812',
      barcode: '8997026880900',
      baseUnit: 'Unit',
      purchaseUnit: 'Unit',
      salesUnit: 'Unit',
      conversionRatio: 1,
      packaging: '1 Unit Pelican Case',
      minimumStock: 2,
      maximumStock: 25,
      reorderPoint: 5,
      standardCost: 65000000,
      sellingPrice: 92500000,
      taxCategory: 'PPN 11% Standar Alkes',
      batchTracking: true,
      expiryTracking: false,
      serialNumberTracking: true,
      temperatureRequirement: 'Ruang Sejuk AC (15°C - 25°C)',
      storageCondition: 'Ruang ber-AC kering',
      productImageUrl: '/site/dongmun.jpg',
      galleryImageUrls: ['/site/dongmun.jpg'],
      datasheetUrl: 'https://remediams.com/docs/u900.pdf',
      certificateUrl: 'https://remediams.com/docs/u900-akd.pdf',
      tkdn: '41,20%',
      lkppUrl: 'https://e-katalog.lkpp.go.id/u900',
      companyCode: 'AMS-HO',
      branchCode: 'JKT-PUSAT',
      defaultWarehouseCode: 'WH-JKT-REL',
      productStatus: 'Active'
    };

    const hasilTambah = buildUpdatedCatalogAndOverlay({
      input: createInput,
      existingKatalog: hasilEdit.updatedKatalog,
      existingOverlays: { [hasilEdit.productId]: hasilEdit.updatedOverlay },
      actorName: 'apt. Dewi Kartika',
      autoApprove: true
    });

    expect(hasilTambah.updatedKatalog).toHaveLength(4);

    // Pastikan merge server ke website_draft dan website_published valid dan menjaga pengaturan CMS Website
    const mergedDraft = mergeCatalogIntoDraftConfig(
      defaultSite as unknown as Record<string, unknown>,
      hasilTambah.updatedKatalog,
      'apt. Dewi Kartika'
    );
    const mergedPublished = mergeCatalogIntoPublishedSnapshot(
      defaultSite as unknown as Record<string, unknown>,
      hasilTambah.updatedKatalog,
      'apt. Dewi Kartika'
    );

    expect(adalahKonfigurasiSitus(mergedDraft)).toBe(true);
    expect(adalahKonfigurasiSitus(mergedPublished)).toBe(true);

    const pubItems = (mergedPublished as unknown as typeof defaultSite).produk.item;
    const pubEdited = pubItems.find((p) => p.id === itemPertama.id);
    const pubNew = pubItems.find((p) => p.kodeSKU === 'ALK-USG-900');

    // Produk lama yang sudah aktif di CMS tetap tayang dengan nama, NIE, & harga tayang baru, serta harga e-commerce terverifikasi terjaga
    expect(pubEdited?.isActive).toBe(true);
    expect(pubEdited?.nama).toBe('Masker Bedah Medis Steril Pro-3Ply Updated');
    expect(pubEdited?.nomorIzinEdar).toBe('KEMENKES RI AKD 21603022991');
    expect(pubEdited?.hargaTayang).toBe('Rp 185.000');
    expect(pubEdited?.hargaJualIdr).toBe(175000);
    expect(pubEdited?.hargaJualTerverifikasi).toBe(true);

    // Produk baru masuk ke daftar produk CMS (default non-tayang sampai diaktifkan di CMS)
    expect(pubNew).toBeDefined();
    expect(pubNew?.isActive).toBe(false);
    expect(pubNew?.nama).toBe('Portable Color Doppler Ultrasound U900');
  });

  it('menegakkan validasi SKU unik, barcode unik, NIE wajib, peringatan NIE kedaluwarsa, dan larangan hapus master terpakai', () => {
    const katalog = buatKatalogProdukDariDaftarHarga().slice(0, 2).map((p, idx) =>
      idx === 0 ? { ...p, nomorIzinEdar: 'KEMENKES RI AKD 20901122334', statusIzinEdar: 'Aktif' } : p
    );
    const overlays = {
      [katalog[0]!.id]: {
        catalogProductId: katalog[0]!.id,
        productIdCode: 'PRD-0001',
        skuCode: katalog[0]!.kodeSKU || 'REF-DH-V6-001',
        subCategory: '',
        brand: 'Remedi',
        productType: 'BMHP / Disposable Medis',
        principalName: 'Remedi',
        supplierName: 'Remedi',
        requiresNie: true,
        nieType: 'AKD' as const,
        nieHolderName: 'PT Anugrahmitra Selaras',
        registrationIssueDate: '2022-01-01',
        registrationExpiryDate: '2027-03-01',
        kfaCode: '',
        barcode: '8990001112223',
        baseUnit: 'box',
        purchaseUnit: 'box',
        salesUnit: 'box',
        conversionRatio: 1,
        packaging: '1 box',
        minimumStock: 10,
        maximumStock: 100,
        reorderPoint: 20,
        standardCost: 50000,
        sellingPrice: 75000,
        taxCategory: 'PPN 11% Standar Alkes',
        batchTracking: true,
        expiryTracking: true,
        serialNumberTracking: false,
        temperatureRequirement: 'Suhu Kamar (< 30°C)',
        storageCondition: 'Kering',
        certificateUrl: '',
        datasheetUrl: '',
        companyCode: 'AMS-HO',
        branchCode: 'JKT-PUSAT',
        defaultWarehouseCode: 'WH-JKT-REL',
        productStatus: 'Active' as const,
        createdBy: 'Tester',
        createdAt: '2026-12-01T00:00:00.000Z',
        approvalStatus: 'Approved' as const
      }
    };
    const unified = buildUnifiedMasterProducts({ katalog, overlays });

    // Peringatan NIE akan habis dalam < 180 hari
    const nieSoon = evaluateNieCompliance(unified[0]!, new Date('2027-01-01T00:00:00Z'));
    expect(nieSoon.health).toBe('expiring_soon');

    // Duplikat SKU + Duplikat Barcode + Tanpa NIE pada produk baru wajib NIE -> ditolak
    const invalidCandidate: MasterProductFormValues = {
      ...unified[0]!,
      id: undefined,
      productIdCode: 'PRD-9999',
      skuCode: unified[0]!.skuCode,
      barcode: '8990001112223',
      registrationNumber: '',
      requiresNie: true,
      productStatus: 'Active',
      galleryImageUrls: []
    };
    const resInvalid = validateMasterProductInput(invalidCandidate, unified, katalog, [], true);
    expect(resInvalid.valid).toBe(false);
    expect(resInvalid.errors.some((e) => e.includes('SKU'))).toBe(true);
    expect(resInvalid.errors.some((e) => e.includes('Barcode'))).toBe(true);
    expect(resInvalid.errors.some((e) => e.includes('NIE'))).toBe(true);

    // Proteksi referential integrity menolak hapus kategori yang dipakai produk & supplier yang punya kontak
    const collections = hydrateMasterCollections({
      storedCollections: buildSampleTestingRecords('Tester'),
      katalog
    });
    const guardCat = checkMasterDeletionGuard({
      submenuId: 'product-category',
      record: { id: 'pcat-bmhp', code: 'PCAT-001', name: unified[0]!.category },
      products: unified,
      collections
    });
    expect(guardCat.allowed).toBe(false);

    const guardSup = checkMasterDeletionGuard({
      submenuId: 'supplier-master',
      record: { id: 'smp-sup-1', code: 'SUP-0001', name: 'PT Medika Manufaktur Nusantara' },
      products: unified,
      collections
    });
    expect(guardSup.allowed).toBe(false);

    // Dashboard metrics akurat
    const metrics = computeMasterDashboardMetrics({
      products: unified,
      collections,
      documentsCount: 4,
      referenceDate: new Date('2027-01-01T00:00:00Z')
    });
    expect(metrics.totalProducts).toBe(2);
    expect(metrics.totalPrincipals).toBeGreaterThanOrEqual(3);
    expect(metrics.totalCustomers).toBeGreaterThanOrEqual(3);
    expect(metrics.nieExpiringOrExpiredCount).toBe(1);
  });

  it('mendukung generator kode otomatis, round-trip ekspor/impor SpreadsheetML (.xls), dan backfill RBAC server', () => {
    const gen = generateNextUniqueCode(
      {
        submenuId: 'customer-master',
        label: 'Customer Master',
        prefix: 'CUST',
        separator: '-',
        includeYear: true,
        padDigits: 4,
        nextSequence: 1,
        requiresApproval: true
      },
      ['CUST-2027-0001'],
      new Date('2027-01-01T00:00:00Z')
    );
    expect(gen.code).toBe('CUST-2027-0002');
    expect(gen.nextSequenceAfter).toBe(3);

    const xml = buildExcelSpreadsheetXml(
      'Customer Category',
      [
        { key: 'code', label: 'Category Code' },
        { key: 'name', label: 'Customer Category Name' }
      ],
      [
        { code: 'CCAT-901', name: 'Klinik Utama Spesialis' },
        { code: 'CCAT-902', name: 'Puskesmas Rawat Inap' }
      ]
    );
    const parsed = parseImportedSpreadsheetText(xml);
    expect(parsed).toEqual([
      { 'Category Code': 'CCAT-901', 'Customer Category Name': 'Klinik Utama Spesialis' },
      { 'Category Code': 'CCAT-902', 'Customer Category Name': 'Puskesmas Rawat Inap' }
    ]);

    const custDef = MASTER_SUBMENU_DEFINITIONS.find((d) => d.id === 'customer-category')!;
    expect(validateGenericMasterRecord(custDef, { code: 'CCAT-901', name: 'Klinik Utama', defaultEfakturCode: '010' }, []).valid).toBe(true);

    // RBAC backfill & sync permissions
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ams-master-rbac-'));
    try {
      const rbac = new ServerRbacStore(tmpDir);
      const salesRole = rbac.listRoles().find((r) => r.id === 'sales_manager')!;
      expect(salesRole.permissions['master-database']).toContain('view');
      expect(salesRole.permissions['master-database']).toContain('update');
      expect(canReadSyncKey(salesRole, 'master_db_collections_v1')).toBe(true);
      expect(canWriteSyncKey(salesRole, 'master_db_collections_v1')).toBe(true);
      expect(canWriteSyncKey(salesRole, 'product_catalog')).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
