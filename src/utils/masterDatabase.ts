import type {
  DokumenInternal,
  GudangFisik,
  IzinEdarAlkes,
  KonfigurasiSitus,
  PelangganB2B,
  PemasokAlkes,
  PenjualanAlkes,
  ProdukKatalog,
  PurchaseOrderAlkes,
  StokGudang,
  TerimaBarang,
  VarianSkuProduk
} from '../types';
import type {
  GenericMasterRecord,
  MasterApprovalStatus,
  MasterAuditEntry,
  MasterCodeFormatRule,
  MasterFieldChange,
  MasterProductErpOverlay,
  MasterProductUnified,
  MasterRecordStatus,
  MasterSubmenuDefinition,
  MasterSubmenuId
} from '../types/masterDatabase';
import { normalisasiProdukKatalog } from './productCatalog';
import {
  MASTER_SUBMENU_DEFINITIONS,
  SUHU_SIMPAN_CDAKB,
  buildDefaultReferenceCollections
} from './masterDatabaseSchemas';

export const KUNCI_MASTER_PRODUCT_OVERLAY = 'master_product_overlay_v1';
export const KUNCI_MASTER_DB_COLLECTIONS = 'master_db_collections_v1';
export const KUNCI_MASTER_CODE_RULES = 'master_db_code_rules_v1';
export const KUNCI_MASTER_AUDIT_LOGS = 'master_db_audit_logs_v1';

export const SEMUA_KUNCI_SYNC_MASTER_DB = [
  KUNCI_MASTER_PRODUCT_OVERLAY,
  KUNCI_MASTER_DB_COLLECTIONS,
  KUNCI_MASTER_CODE_RULES,
  KUNCI_MASTER_AUDIT_LOGS
] as const;

export function isMasterDbSyncKey(key: string): boolean {
  return (
    key === KUNCI_MASTER_PRODUCT_OVERLAY ||
    key === KUNCI_MASTER_DB_COLLECTIONS ||
    key === KUNCI_MASTER_CODE_RULES ||
    key === KUNCI_MASTER_AUDIT_LOGS ||
    key.startsWith('master_db_')
  );
}

export function getSubmenuDefinition(id: MasterSubmenuId): MasterSubmenuDefinition | undefined {
  return MASTER_SUBMENU_DEFINITIONS.find((def) => def.id === id);
}

export function buildDefaultCodeRules(): Record<string, MasterCodeFormatRule> {
  const rules: Record<string, MasterCodeFormatRule> = {};
  for (const def of MASTER_SUBMENU_DEFINITIONS) {
    rules[def.id] = {
      submenuId: def.id,
      label: def.label,
      prefix: def.defaultPrefix,
      separator: '-',
      includeYear: false,
      padDigits: 4,
      nextSequence: 1,
      requiresApproval: def.requiresApprovalByDefault
    };
  }
  return rules;
}

export function formatMasterCode(
  rule: Pick<MasterCodeFormatRule, 'prefix' | 'separator' | 'includeYear' | 'padDigits'>,
  sequenceNumber: number,
  referenceDate: Date = new Date()
): string {
  const cleanPrefix = (rule.prefix || 'MST').trim().toUpperCase();
  const sep = rule.separator ?? '-';
  const digits = Math.min(Math.max(Number(rule.padDigits) || 4, 2), 8);
  const seqPart = String(Math.max(1, Math.floor(sequenceNumber))).padStart(digits, '0');
  if (rule.includeYear) {
    return `${cleanPrefix}${sep}${referenceDate.getFullYear()}${sep}${seqPart}`;
  }
  return `${cleanPrefix}${sep}${seqPart}`;
}

export function generateNextUniqueCode(
  rule: MasterCodeFormatRule,
  existingCodes: Iterable<string>,
  referenceDate: Date = new Date()
): { code: string; nextSequenceAfter: number } {
  const taken = new Set(Array.from(existingCodes, (c) => c.trim().toUpperCase()).filter(Boolean));
  let seq = Math.max(1, Math.floor(rule.nextSequence || 1));
  let candidate = formatMasterCode(rule, seq, referenceDate);
  let guard = 0;
  while (taken.has(candidate.toUpperCase()) && guard < 50_000) {
    seq += 1;
    candidate = formatMasterCode(rule, seq, referenceDate);
    guard += 1;
  }
  return { code: candidate, nextSequenceAfter: seq + 1 };
}

export function parseRupiahFromDisplayPrice(hargaTayang?: string): number {
  if (!hargaTayang || typeof hargaTayang !== 'string') return 0;
  const match = hargaTayang.match(/\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\b\d{4,12}\b/);
  if (!match) return 0;
  const intPart = match[0].split(',')[0]?.replace(/\./g, '') ?? '';
  const parsed = Number(intPart);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

export function formatRupiahDisplay(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'Belum tercantum';
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

export type NieExpiryHealth =
  | 'valid'
  | 'expiring_soon'
  | 'expired'
  | 'missing_nie'
  | 'unverified'
  | 'not_required';

export interface NieComplianceCheck {
  health: NieExpiryHealth;
  daysRemaining: number | null;
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate' | 'blue';
}

export function evaluateNieCompliance(
  product: Pick<
    MasterProductUnified,
    'requiresNie' | 'registrationNumber' | 'registrationExpiryDate' | 'registrationStatus'
  >,
  referenceDate: Date = new Date()
): NieComplianceCheck {
  if (!product.requiresNie) {
    return { health: 'not_required', daysRemaining: null, label: 'Non-NIE / Tidak Wajib', tone: 'slate' };
  }
  const nie = (product.registrationNumber || '').trim();
  if (!nie || nie === '-') {
    return { health: 'missing_nie', daysRemaining: null, label: 'NIE Belum Diisi', tone: 'amber' };
  }
  const expStr = (product.registrationExpiryDate || '').trim();
  if (!expStr || !/^\d{4}-\d{2}-\d{2}$/.test(expStr)) {
    return {
      health: 'unverified',
      daysRemaining: null,
      label: product.registrationStatus || 'Masa Berlaku Belum Diisi',
      tone: 'blue'
    };
  }
  const expTime = new Date(`${expStr}T00:00:00.000Z`).getTime();
  const refDay = new Date(
    Date.UTC(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
  ).getTime();
  const days = Math.round((expTime - refDay) / 86_400_000);
  if (days < 0) {
    return {
      health: 'expired',
      daysRemaining: days,
      label: `NIE Kedaluwarsa (${Math.abs(days)} hari lalu)`,
      tone: 'rose'
    };
  }
  if (days <= 180) {
    return {
      health: 'expiring_soon',
      daysRemaining: days,
      label: `Akan Habis (${days} hari)`,
      tone: 'amber'
    };
  }
  return {
    health: 'valid',
    daysRemaining: days,
    label: `NIE Aktif (${days} hari)`,
    tone: 'emerald'
  };
}

export interface ErpContextSources {
  katalog: ProdukKatalog[];
  overlays: Record<string, MasterProductErpOverlay>;
  websiteDraft?: KonfigurasiSitus | null;
  websitePublished?: KonfigurasiSitus | null;
  izinEdar?: IzinEdarAlkes[];
  penjualan?: PenjualanAlkes[];
  purchaseOrders?: PurchaseOrderAlkes[];
  stokGudang?: StokGudang[];
  penerimaan?: TerimaBarang[];
  dokumenInternal?: DokumenInternal[];
}

export function buildUnifiedMasterProducts(sources: ErpContextSources): MasterProductUnified[] {
  const draftMap = new Map(
    (sources.websiteDraft?.produk?.item ?? []).map((item) => [item.id, item])
  );
  const pubMap = new Map(
    (sources.websitePublished?.produk?.item ?? []).map((item) => [item.id, item])
  );
  const isSitePublished = sources.websitePublished?.isPublished === true;

  const izinByNie = new Map<string, IzinEdarAlkes>();
  const izinBySku = new Map<string, IzinEdarAlkes>();
  for (const ie of sources.izinEdar ?? []) {
    if (ie.nomorIzinEdar?.trim()) izinByNie.set(ie.nomorIzinEdar.trim().toUpperCase(), ie);
    if (ie.skuCode?.trim()) izinBySku.set(ie.skuCode.trim().toLowerCase(), ie);
  }

  // Kumpulkan referensi penggunaan produk pada transaksi aktif
  const usedSkuRefs = new Map<string, Set<string>>();
  const usedNameRefs = new Map<string, Set<string>>();
  const addSkuRef = (sku: string | undefined, ref: string) => {
    const clean = (sku || '').trim().toLowerCase();
    if (!clean) return;
    const set = usedSkuRefs.get(clean) ?? new Set<string>();
    set.add(ref);
    usedSkuRefs.set(clean, set);
  };
  const addNameRef = (name: string | undefined, ref: string) => {
    const clean = (name || '').trim().toLowerCase();
    if (!clean) return;
    const set = usedNameRefs.get(clean) ?? new Set<string>();
    set.add(ref);
    usedNameRefs.set(clean, set);
  };

  for (const so of sources.penjualan ?? []) {
    addSkuRef(so.kodeSKU, `SO ${so.nomorPesanan}`);
    addNameRef(so.namaAlkes, `SO ${so.nomorPesanan}`);
  }
  for (const po of sources.purchaseOrders ?? []) {
    addSkuRef(po.kodeSKU, `PO ${po.nomorPO}`);
    addNameRef(po.namaProduk, `PO ${po.nomorPO}`);
  }
  for (const stk of sources.stokGudang ?? []) {
    if (stk.jumlahStok > 0) {
      addSkuRef(stk.kodeSKU, `Stok Batch ${stk.nomorBatch}`);
      addNameRef(stk.namaAlkes, `Stok Batch ${stk.nomorBatch}`);
    }
  }
  for (const grn of sources.penerimaan ?? []) {
    for (const row of grn.baris ?? []) {
      addSkuRef(row.kodeSKU, `GRN ${grn.nomorTerima}`);
    }
  }
  for (const doc of sources.dokumenInternal ?? []) {
    for (const item of doc.items ?? []) {
      addSkuRef(item.produkId, `${doc.nomorDokumen}`);
      addNameRef(item.namaProduk, `${doc.nomorDokumen}`);
    }
  }

  return sources.katalog.map((raw, index) => {
    const produk = normalisasiProdukKatalog(raw);
    const primaryVariant = produk.varianSku[0];
    const overlay = sources.overlays[produk.id];
    const sku = (overlay?.skuCode || produk.kodeSKU || primaryVariant?.kodeSKU || '').trim();
    const nie = (produk.nomorIzinEdar || primaryVariant?.nomorIzinEdar || '').trim();
    const matchedIe =
      (nie ? izinByNie.get(nie.toUpperCase()) : undefined) ??
      (sku ? izinBySku.get(sku.toLowerCase()) : undefined);

    const draftItem = draftMap.get(produk.id);
    const pubItem = pubMap.get(produk.id);
    const cmsVisible = Boolean(draftItem?.isActive ?? pubItem?.isActive ?? false);
    const publishedOnWebsite = Boolean(isSitePublished && pubItem?.isActive);

    const parsedPrice =
      overlay?.sellingPrice && overlay.sellingPrice > 0
        ? overlay.sellingPrice
        : produk.hargaJualIdr && produk.hargaJualIdr > 0
          ? produk.hargaJualIdr
          : primaryVariant?.hargaJualIdr && primaryVariant.hargaJualIdr > 0
            ? primaryVariant.hargaJualIdr
            : parseRupiahFromDisplayPrice(produk.hargaTayang || primaryVariant?.hargaTayang);

    const category = (produk.kategori || 'General').trim();
    const isInstrumentOrEquip = /alat|x-ray|electromed|radiolog|monitor|pump|system/i.test(
      `${category} ${produk.kategoriRegulasi ?? ''} ${produk.nama}`
    );
    const baseUom = (overlay?.baseUnit || produk.satuan || primaryVariant?.satuan || 'Unit').trim();

    const refs = new Set<string>();
    for (const v of [sku, ...produk.varianSku.map((item) => item.kodeSKU)]) {
      const set = usedSkuRefs.get((v || '').trim().toLowerCase());
      if (set) set.forEach((r) => refs.add(r));
    }
    const nameSet = usedNameRefs.get((produk.nama || '').trim().toLowerCase());
    if (nameSet) nameSet.forEach((r) => refs.add(r));
    if (publishedOnWebsite) refs.add('Website Publik Tayang');

    const inferredNieType: MasterProductErpOverlay['nieType'] = nie.toUpperCase().includes('AKD')
      ? 'AKD'
      : nie.toUpperCase().includes('AKL')
        ? 'AKL'
        : category.toLowerCase() === 'umum'
          ? 'Non-Alkes / Tidak Wajib NIE'
          : 'AKL';

    const gallery = Array.isArray(produk.imageUrls) && produk.imageUrls.length > 0
      ? produk.imageUrls
      : produk.imageUrl
        ? [produk.imageUrl]
        : [];

    return {
      id: produk.id,
      catalogProductId: produk.id,
      productIdCode: overlay?.productIdCode || `PRD-${String(index + 1).padStart(4, '0')}`,
      skuCode: sku,
      productName: produk.nama || '',
      productDescription: produk.spesifikasi || '',
      category,
      subCategory: overlay?.subCategory || (produk.peruntukan?.[0] ?? ''),
      brand: overlay?.brand || produk.produsen || '',
      productType:
        overlay?.productType ||
        (isInstrumentOrEquip ? 'Unit Elektromedik & Modalitas' : 'BMHP / Disposable Medis'),
      regulatoryCategory: produk.kategoriRegulasi || matchedIe?.kategori || '',
      riskClass: produk.kelasRisiko || matchedIe?.kelasRisiko || '',
      manufacturer: produk.produsen || matchedIe?.produsen || '',
      originCountry: produk.negaraAsal || matchedIe?.negaraAsal || 'Indonesia',
      principalName: overlay?.principalName || produk.produsen || '',
      supplierName: overlay?.supplierName || produk.produsen || '',
      requiresNie: overlay?.requiresNie ?? category.toLowerCase() !== 'umum',
      nieType: overlay?.nieType || inferredNieType,
      registrationNumber: nie,
      nieHolderName: overlay?.nieHolderName || 'PT Anugrahmitra Selaras',
      registrationStatus: produk.statusIzinEdar || matchedIe?.status || 'Verifikasi Register RA',
      registrationIssueDate: overlay?.registrationIssueDate || matchedIe?.tanggalTerbit || '',
      registrationExpiryDate: overlay?.registrationExpiryDate || matchedIe?.tanggalKedaluwarsa || '',
      kfaCode: overlay?.kfaCode || '',
      barcode: overlay?.barcode || '',
      baseUnit: baseUom,
      purchaseUnit: overlay?.purchaseUnit || baseUom,
      salesUnit: overlay?.salesUnit || baseUom,
      conversionRatio: overlay?.conversionRatio && overlay.conversionRatio > 0 ? overlay.conversionRatio : 1,
      packaging: overlay?.packaging || `1 ${baseUom}`,
      minimumStock: overlay?.minimumStock ?? 10,
      maximumStock: overlay?.maximumStock ?? 500,
      reorderPoint: overlay?.reorderPoint ?? 25,
      standardCost: overlay?.standardCost ?? 0,
      sellingPrice: parsedPrice,
      displayPrice:
        produk.hargaTayang ||
        primaryVariant?.hargaTayang ||
        (parsedPrice > 0 ? formatRupiahDisplay(parsedPrice) : 'Belum tercantum'),
      verifiedEcommercePrice: draftItem?.hargaJualTerverifikasi
        ? draftItem.hargaJualIdr
        : produk.hargaJualTerverifikasi
          ? produk.hargaJualIdr
          : undefined,
      verifiedShippingWeightGram: draftItem?.beratPengirimanTerverifikasi
        ? draftItem.beratPengirimanGram
        : produk.beratPengirimanTerverifikasi
          ? produk.beratPengirimanGram
          : undefined,
      taxCategory: overlay?.taxCategory || 'PPN 11% Standar Alkes',
      batchTracking: overlay?.batchTracking ?? !isInstrumentOrEquip,
      expiryTracking: overlay?.expiryTracking ?? !isInstrumentOrEquip,
      serialNumberTracking: overlay?.serialNumberTracking ?? isInstrumentOrEquip,
      temperatureRequirement:
        overlay?.temperatureRequirement ||
        produk.zonaSuhu ||
        primaryVariant?.zonaSuhu ||
        SUHU_SIMPAN_CDAKB[2],
      storageCondition:
        overlay?.storageCondition ||
        'Simpan di tempat kering, bersih, terlindung cahaya matahari langsung sesuai standar CDAKB.',
      productImageUrl: gallery[0] || '',
      galleryImageUrls: gallery,
      datasheetUrl: overlay?.datasheetUrl || produk.tautanBrosur || produk.dokumenUrl || '',
      certificateUrl: overlay?.certificateUrl || produk.dokumenUrl || '',
      tkdn: produk.tkdn || primaryVariant?.tkdn || '',
      lkppUrl: produk.tautanLkpp || primaryVariant?.tautanLkpp || '',
      companyCode: overlay?.companyCode || 'AMS-HO',
      branchCode: overlay?.branchCode || 'JKT-PUSAT',
      defaultWarehouseCode: overlay?.defaultWarehouseCode || 'WH-JKT-REL',
      productStatus: overlay?.productStatus || 'Active',
      variantCount: produk.varianSku.length,
      cmsVisible,
      publishedOnWebsite,
      usedInTransactions: refs.size > 0,
      transactionRefs: Array.from(refs),
      createdBy: overlay?.createdBy || 'Product Catalog Sync',
      createdAt: overlay?.createdAt || '2026-12-01T08:00:00.000Z',
      modifiedBy: overlay?.modifiedBy,
      modifiedAt: overlay?.modifiedAt,
      approvedBy: overlay?.approvedBy || 'System Sync',
      approvedAt: overlay?.approvedAt,
      approvalStatus: overlay?.approvalStatus || 'Approved',
      rejectionReason: overlay?.rejectionReason
    };
  });
}

export interface MasterProductFormValues {
  id?: string;
  productIdCode: string;
  skuCode: string;
  productName: string;
  productDescription: string;
  category: string;
  subCategory: string;
  brand: string;
  productType: string;
  regulatoryCategory: string;
  riskClass: string;
  manufacturer: string;
  originCountry: string;
  principalName: string;
  supplierName: string;
  requiresNie: boolean;
  nieType: MasterProductErpOverlay['nieType'];
  registrationNumber: string;
  nieHolderName: string;
  registrationStatus: string;
  registrationIssueDate: string;
  registrationExpiryDate: string;
  kfaCode: string;
  barcode: string;
  baseUnit: string;
  purchaseUnit: string;
  salesUnit: string;
  conversionRatio: number;
  packaging: string;
  minimumStock: number;
  maximumStock: number;
  reorderPoint: number;
  standardCost: number;
  sellingPrice: number;
  taxCategory: string;
  batchTracking: boolean;
  expiryTracking: boolean;
  serialNumberTracking: boolean;
  temperatureRequirement: string;
  storageCondition: string;
  productImageUrl: string;
  galleryImageUrls: string[];
  datasheetUrl: string;
  certificateUrl: string;
  tkdn: string;
  lkppUrl: string;
  companyCode: string;
  branchCode: string;
  defaultWarehouseCode: string;
  productStatus: MasterRecordStatus;
  approvalStatus?: MasterApprovalStatus;
  cmsVisible?: boolean;
}

export function validateMasterProductInput(
  input: MasterProductFormValues,
  existingProducts: MasterProductUnified[],
  existingKatalog: ProdukKatalog[],
  barcodeSubmenuRecords: GenericMasterRecord[] = [],
  isNewRecord = false
): { valid: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input.productName.trim()) {
    errors.push('Nama Produk (Product Name) wajib diisi.');
  }
  const cleanSku = input.skuCode.trim();
  if (!cleanSku) {
    errors.push('Kode Produk / SKU wajib diisi.');
  }
  if (!input.category.trim()) {
    errors.push('Kategori Produk (Product Category) wajib diisi sesuai Business Rule #3.');
  }
  if (!input.baseUnit.trim()) {
    errors.push('Satuan Dasar (Base Unit / UOM) wajib diisi sesuai Business Rule #3.');
  }

  // Unique SKU validation across Master Product & all multi-variant SKUs in Product Catalog
  if (cleanSku) {
    const lowerSku = cleanSku.toLowerCase();
    const conflictCatalog = existingKatalog.find(
      (p) =>
        p.id !== input.id &&
        ((p.kodeSKU || '').trim().toLowerCase() === lowerSku ||
          p.varianSku.some((v) => v.kodeSKU.trim().toLowerCase() === lowerSku))
    );
    const conflictOverlay = existingProducts.find(
      (p) => p.id !== input.id && p.skuCode.trim().toLowerCase() === lowerSku
    );
    if (conflictCatalog || conflictOverlay) {
      const owner = conflictCatalog?.nama || conflictOverlay?.productName || 'produk lain';
      errors.push(`SKU "${cleanSku}" sudah digunakan pada "${owner}". Kode SKU wajib unik.`);
    }
  }

  // Unique Product ID validation
  const cleanProdId = input.productIdCode.trim();
  if (cleanProdId) {
    const dupId = existingProducts.find(
      (p) => p.id !== input.id && p.productIdCode.trim().toLowerCase() === cleanProdId.toLowerCase()
    );
    if (dupId) {
      errors.push(`Product ID "${cleanProdId}" sudah terdaftar pada "${dupId.productName}".`);
    }
  }

  // Unique Barcode validation per policy
  const cleanBarcode = input.barcode.trim();
  if (cleanBarcode) {
    const conflictProductBarcode = existingProducts.find(
      (p) => p.id !== input.id && p.barcode.trim() && p.barcode.trim().toLowerCase() === cleanBarcode.toLowerCase()
    );
    const conflictRegistryBarcode = barcodeSubmenuRecords.find(
      (b) =>
        b.status !== 'Archived' &&
        String(b.productSku || '').trim().toLowerCase() !== cleanSku.toLowerCase() &&
        b.name.trim().toLowerCase() === cleanBarcode.toLowerCase()
    );
    if (conflictProductBarcode || conflictRegistryBarcode) {
      errors.push(`Barcode "${cleanBarcode}" sudah digunakan pada SKU lain. Kebijakan melarang barcode duplikat.`);
    }
  }

  // Duplicate Name + Model detection
  const duplicateName = existingProducts.find(
    (p) =>
      p.id !== input.id &&
      p.productName.trim().toLowerCase() === input.productName.trim().toLowerCase() &&
      p.brand.trim().toLowerCase() === input.brand.trim().toLowerCase()
  );
  if (duplicateName && isNewRecord) {
    warnings.push(`Terdeteksi produk serupa dengan nama & merek yang sama (${duplicateName.skuCode}). Pastikan bukan duplikasi master.`);
  }

  // Regulatory Compliance Alkes Indonesia (Business Rule #4)
  if (input.requiresNie && input.productStatus === 'Active') {
    const cleanNie = input.registrationNumber.trim();
    const isLegacyReference =
      !isNewRecord && /referensi daftar harga|verifikasi register/i.test(input.registrationStatus);
    if (!cleanNie && !isLegacyReference) {
      errors.push(
        'Produk kategori wajib izin edar (Requires NIE = Yes) dengan status Active harus mencantumkan Nomor Registrasi NIE (AKL/AKD).'
      );
    } else if (!cleanNie && isLegacyReference) {
      warnings.push('Nomor Izin Edar (AKL/AKD) masih kosong dari referensi daftar harga; segera lengkapi sebelum rilis distribusi.');
    }
    if (input.registrationExpiryDate) {
      const check = evaluateNieCompliance({
        requiresNie: true,
        registrationNumber: cleanNie || 'PENDING',
        registrationExpiryDate: input.registrationExpiryDate,
        registrationStatus: input.registrationStatus
      });
      if (check.health === 'expired') {
        warnings.push(`Peringatan Regulasi: Masa berlaku NIE telah kedaluwarsa (${input.registrationExpiryDate}). Picking FEFO gudang akan memblokir SKU ini.`);
      } else if (check.health === 'expiring_soon') {
        warnings.push(`Peringatan Regulasi: Masa berlaku NIE akan habis dalam ${check.daysRemaining} hari (${input.registrationExpiryDate}). Segera ajukan perpanjangan RBA/Regalkes.`);
      }
    }
  }

  if (input.conversionRatio <= 0 || !Number.isFinite(input.conversionRatio)) {
    errors.push('Conversion Ratio harus lebih besar dari 0.');
  }
  if (input.minimumStock < 0 || input.maximumStock < 0 || input.reorderPoint < 0) {
    errors.push('Minimum Stock, Maximum Stock, dan Reorder Point tidak boleh negatif.');
  }
  if (input.maximumStock > 0 && input.maximumStock < input.minimumStock) {
    errors.push('Maximum Stock tidak boleh lebih kecil dari Minimum Stock.');
  }
  if (input.standardCost < 0 || input.sellingPrice < 0) {
    errors.push('Standard Cost dan Selling Price tidak boleh negatif.');
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function buildUpdatedCatalogAndOverlay(params: {
  input: MasterProductFormValues;
  existingKatalog: ProdukKatalog[];
  existingOverlays: Record<string, MasterProductErpOverlay>;
  actorName: string;
  autoApprove: boolean;
  nowIso?: string;
}): {
  productId: string;
  updatedKatalog: ProdukKatalog[];
  updatedOverlay: MasterProductErpOverlay;
  changes: MasterFieldChange[];
  isCreate: boolean;
} {
  const now = params.nowIso ?? new Date().toISOString();
  const { input, existingKatalog, existingOverlays, actorName, autoApprove } = params;
  const existingItem = input.id ? existingKatalog.find((p) => p.id === input.id) : undefined;
  const isCreate = !existingItem;
  const productId = existingItem?.id || input.id || `produk-${crypto.randomUUID()}`;
  const prevOverlay = existingOverlays[productId];

  const cleanSku = input.skuCode.trim();
  const cleanPrice = Math.max(0, Math.round(Number(input.sellingPrice) || 0));
  const displayPrice =
    cleanPrice > 0
      ? formatRupiahDisplay(cleanPrice)
      : existingItem?.hargaTayang || 'Belum tercantum';

  const gallery =
    input.galleryImageUrls.length > 0
      ? input.galleryImageUrls.filter(Boolean)
      : input.productImageUrl.trim()
        ? [input.productImageUrl.trim()]
        : existingItem?.imageUrls ?? [];
  const mainImage = gallery[0] || input.productImageUrl.trim() || undefined;

  const existingVariants: VarianSkuProduk[] = existingItem?.varianSku?.length
    ? existingItem.varianSku
    : [
        {
          id: `sku-${productId}`,
          kodeSKU: cleanSku,
          tipeModel: existingItem?.tipeModel || '',
          nomorIzinEdar: input.registrationNumber.trim(),
          statusIzinEdar: input.registrationStatus.trim() || 'Aktif'
        }
      ];

  const primaryVariant: VarianSkuProduk = {
    ...existingVariants[0],
    kodeSKU: cleanSku,
    nomorIzinEdar: input.registrationNumber.trim(),
    statusIzinEdar: input.registrationStatus.trim() || existingVariants[0].statusIzinEdar || 'Aktif',
    kategoriRegulasi: input.regulatoryCategory.trim() || existingVariants[0].kategoriRegulasi,
    kelasRisiko: input.riskClass.trim() || existingVariants[0].kelasRisiko,
    produsen: (input.manufacturer.trim() || input.brand.trim()) || existingVariants[0].produsen,
    negaraAsal: input.originCountry.trim() || existingVariants[0].negaraAsal,
    hargaTayang: displayPrice,
    satuan: input.baseUnit.trim(),
    zonaSuhu: input.temperatureRequirement.trim(),
    imageUrl: mainImage || existingVariants[0].imageUrl,
    dokumenUrl: input.datasheetUrl.trim() || input.certificateUrl.trim() || existingVariants[0].dokumenUrl,
    tautanLkpp: input.lkppUrl.trim() || existingVariants[0].tautanLkpp,
    tkdn: input.tkdn.trim() || existingVariants[0].tkdn
  };

  const nextCatalogProduct = normalisasiProdukKatalog({
    ...(existingItem ?? {
      id: productId,
      isActive: input.productStatus === 'Active',
      tipeModel: '',
      poinJual: [],
      peruntukan: []
    }),
    id: productId,
    dikunci: true,
    nama: input.productName.trim(),
    kodeSKU: cleanSku,
    tipeModel: existingItem?.tipeModel || primaryVariant.tipeModel || '',
    kategori: input.category.trim(),
    kategoriRegulasi: input.regulatoryCategory.trim(),
    kelasRisiko: input.riskClass.trim(),
    nomorIzinEdar: input.registrationNumber.trim(),
    statusIzinEdar:
      input.registrationStatus.trim() ||
      (input.registrationNumber.trim() ? 'Aktif' : 'Verifikasi Register RA'),
    produsen: input.manufacturer.trim() || input.brand.trim(),
    negaraAsal: input.originCountry.trim() || 'Indonesia',
    spesifikasi: input.productDescription.trim(),
    tautanBrosur: input.datasheetUrl.trim() || undefined,
    dokumenUrl: input.certificateUrl.trim() || input.datasheetUrl.trim() || undefined,
    tautanLkpp: input.lkppUrl.trim() || undefined,
    tkdn: input.tkdn.trim() || undefined,
    satuan: input.baseUnit.trim(),
    zonaSuhu: input.temperatureRequirement.trim(),
    hargaTayang: displayPrice,
    imageUrl: mainImage,
    imageUrls: gallery,
    peruntukan: input.subCategory.trim()
      ? Array.from(new Set([input.subCategory.trim(), ...(existingItem?.peruntukan ?? [])]))
      : existingItem?.peruntukan ?? [],
    varianSku: [primaryVariant, ...existingVariants.slice(1)]
  });

  const approvalStatus: MasterApprovalStatus =
    input.approvalStatus ?? (autoApprove ? 'Approved' : 'Pending Approval');

  const updatedOverlay: MasterProductErpOverlay = {
    catalogProductId: productId,
    productIdCode: input.productIdCode.trim(),
    skuCode: cleanSku,
    subCategory: input.subCategory.trim(),
    brand: input.brand.trim() || input.manufacturer.trim(),
    productType: input.productType.trim(),
    principalName: input.principalName.trim(),
    supplierName: input.supplierName.trim(),
    requiresNie: input.requiresNie,
    nieType: input.nieType,
    nieHolderName: input.nieHolderName.trim(),
    registrationIssueDate: input.registrationIssueDate.trim(),
    registrationExpiryDate: input.registrationExpiryDate.trim(),
    kfaCode: input.kfaCode.trim(),
    barcode: input.barcode.trim(),
    baseUnit: input.baseUnit.trim(),
    purchaseUnit: input.purchaseUnit.trim() || input.baseUnit.trim(),
    salesUnit: input.salesUnit.trim() || input.baseUnit.trim(),
    conversionRatio: Number(input.conversionRatio) || 1,
    packaging: input.packaging.trim(),
    minimumStock: Math.max(0, Number(input.minimumStock) || 0),
    maximumStock: Math.max(0, Number(input.maximumStock) || 0),
    reorderPoint: Math.max(0, Number(input.reorderPoint) || 0),
    standardCost: Math.max(0, Math.round(Number(input.standardCost) || 0)),
    sellingPrice: cleanPrice,
    taxCategory: input.taxCategory.trim(),
    batchTracking: Boolean(input.batchTracking),
    expiryTracking: Boolean(input.expiryTracking),
    serialNumberTracking: Boolean(input.serialNumberTracking),
    temperatureRequirement: input.temperatureRequirement.trim(),
    storageCondition: input.storageCondition.trim(),
    certificateUrl: input.certificateUrl.trim(),
    datasheetUrl: input.datasheetUrl.trim(),
    companyCode: input.companyCode.trim() || 'AMS-HO',
    branchCode: input.branchCode.trim() || 'JKT-PUSAT',
    defaultWarehouseCode: input.defaultWarehouseCode.trim() || 'WH-JKT-REL',
    productStatus: input.productStatus,
    createdBy: prevOverlay?.createdBy || actorName,
    createdAt: prevOverlay?.createdAt || now,
    modifiedBy: isCreate ? undefined : actorName,
    modifiedAt: isCreate ? undefined : now,
    approvedBy: approvalStatus === 'Approved' ? actorName : prevOverlay?.approvedBy,
    approvedAt: approvalStatus === 'Approved' ? now : prevOverlay?.approvedAt,
    approvalStatus
  };

  const changes: MasterFieldChange[] = [];
  if (isCreate) {
    changes.push(
      { field: 'skuCode', label: 'SKU', oldValue: '-', newValue: cleanSku },
      { field: 'productName', label: 'Product Name', oldValue: '-', newValue: input.productName.trim() },
      { field: 'sellingPrice', label: 'Selling Price', oldValue: '-', newValue: formatRupiahDisplay(cleanPrice) }
    );
  } else {
    const comparePairs: Array<[string, string, string, string]> = [
      ['skuCode', 'SKU', existingItem.kodeSKU || '', cleanSku],
      ['productName', 'Product Name', existingItem.nama || '', input.productName.trim()],
      ['category', 'Category', existingItem.kategori || '', input.category.trim()],
      ['registrationNumber', 'NIE', existingItem.nomorIzinEdar || '', input.registrationNumber.trim()],
      ['sellingPrice', 'Selling Price', String(prevOverlay?.sellingPrice ?? parseRupiahFromDisplayPrice(existingItem.hargaTayang)), String(cleanPrice)],
      ['barcode', 'Barcode', prevOverlay?.barcode || '', input.barcode.trim()],
      ['productStatus', 'Status', prevOverlay?.productStatus || 'Active', input.productStatus]
    ];
    for (const [field, label, oldVal, newVal] of comparePairs) {
      if (oldVal !== newVal) {
        changes.push({ field, label, oldValue: oldVal || '-', newValue: newVal || '-' });
      }
    }
  }

  const updatedKatalog = isCreate
    ? [nextCatalogProduct, ...existingKatalog]
    : existingKatalog.map((item) => (item.id === productId ? nextCatalogProduct : item));

  return { productId, updatedKatalog, updatedOverlay, changes, isCreate };
}

/** Gabungkan kamus referensi bawaan, data tersimpan Master DB, serta atribut turunan dari Product Catalog, Pemasok, Pelanggan, dan Gudang. */
export function hydrateMasterCollections(params: {
  storedCollections?: Record<string, GenericMasterRecord[]> | null;
  katalog: ProdukKatalog[];
  pemasok?: PemasokAlkes[];
  pelanggan?: PelangganB2B[];
  gudang?: GudangFisik[];
}): Record<string, GenericMasterRecord[]> {
  const defaults = buildDefaultReferenceCollections();
  const stored = params.storedCollections ?? {};
  const result: Record<string, GenericMasterRecord[]> = {};

  for (const def of MASTER_SUBMENU_DEFINITIONS) {
    if (def.id === 'product-master') continue;
    const savedList = Array.isArray(stored[def.id]) ? stored[def.id] : undefined;
    result[def.id] = savedList ? [...savedList] : [...(defaults[def.id] ?? [])];
  }

  // Turunkan kategori, brand, dan UOM yang ada pada Product Catalog live agar kamus referensi 100% sinkron
  const catSet = new Set(result['product-category'].map((c) => c.name.trim().toLowerCase()));
  for (const p of params.katalog) {
    const cat = (p.kategori || '').trim();
    if (cat && !catSet.has(cat.toLowerCase())) {
      catSet.add(cat.toLowerCase());
      result['product-category'].push({
        id: `pcat-auto-${cat.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        code: `PCAT-${String(result['product-category'].length + 1).padStart(3, '0')}`,
        name: cat,
        status: 'Active',
        regulatoryGroup: 'Non Elektromedik Non Steril',
        defaultRiskClass: 'Kelas B',
        requiresNie: cat.toLowerCase() !== 'umum',
        defaultBatchTracking: true,
        defaultExpiryTracking: true,
        defaultSerialTracking: false,
        createdBy: 'Product Catalog Sync',
        createdAt: '2026-12-01T08:00:00.000Z',
        approvalStatus: 'Approved'
      });
    }

    const brand = (p.produsen || '').trim();
    const brandSet = new Set(result['product-brand'].map((b) => b.name.trim().toLowerCase()));
    if (brand && !brandSet.has(brand.toLowerCase())) {
      result['product-brand'].push({
        id: `brnd-auto-${brand.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        code: `BRND-${String(result['product-brand'].length + 1).padStart(3, '0')}`,
        name: brand,
        status: 'Active',
        manufacturerName: brand,
        originCountry: p.negaraAsal || 'Indonesia',
        principalName: brand,
        isOwnBrand: /^remedi/i.test(brand),
        createdBy: 'Product Catalog Sync',
        createdAt: '2026-12-01T08:00:00.000Z',
        approvalStatus: 'Approved'
      });
    }

    const uom = (p.satuan || p.varianSku[0]?.satuan || '').trim();
    const uomSet = new Set(result['product-uom'].map((u) => u.name.trim().toLowerCase()));
    if (uom && !uomSet.has(uom.toLowerCase())) {
      result['product-uom'].push({
        id: `uom-auto-${uom.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        code: uom.toUpperCase().slice(0, 12),
        name: uom,
        status: 'Active',
        uomType: 'Quantity',
        decimalPrecision: 0,
        lkppStandardCode: uom,
        createdBy: 'Product Catalog Sync',
        createdAt: '2026-12-01T08:00:00.000Z',
        approvalStatus: 'Approved'
      });
    }
  }

  // Selaraskan Pemasok ERP aktif ke Supplier Master bila belum tercatat
  const supNames = new Set(result['supplier-master'].map((s) => s.name.trim().toLowerCase()));
  for (const sup of params.pemasok ?? []) {
    const nama = (sup.namaPemasok || '').trim();
    if (nama && !supNames.has(nama.toLowerCase())) {
      supNames.add(nama.toLowerCase());
      result['supplier-master'].push({
        id: `sup-erp-${sup.id}`,
        code: sup.id.startsWith('SPL-') || sup.id.startsWith('SUP-') ? sup.id.slice(0, 16) : `SUP-${String(result['supplier-master'].length + 1).padStart(4, '0')}`,
        name: nama,
        status: sup.statusAuditMutu === 'Ditangguhkan' ? 'Inactive' : 'Active',
        supplierType: sup.kategori || 'Distributor Alkes Resmi (SDAK)',
        npwp: sup.npwp || '-',
        nib: '-',
        taxStatus: sup.negara && sup.negara.toLowerCase() !== 'indonesia' ? 'Overseas / Import Vendor' : 'PKP',
        businessLicense: sup.nomorIzinPenyalur || '-',
        cdakbCertificate: sup.statusAuditMutu || 'Terkualifikasi',
        contactPerson: sup.kontak || '-',
        phoneNumber: sup.kontak || '-',
        businessAddress: `${sup.negara || 'Indonesia'}`,
        paymentTerm: 'NET 30',
        creditLimit: 0,
        usedInTransactions: true,
        createdBy: 'Purchasing Sync',
        createdAt: '2026-12-01T08:00:00.000Z',
        approvalStatus: 'Approved'
      });
    }
  }

  // Selaraskan Pelanggan B2B ERP aktif ke Customer Master bila belum tercatat
  const custCodes = new Set(result['customer-master'].map((c) => c.code.trim().toLowerCase()));
  const custNames = new Set(result['customer-master'].map((c) => c.name.trim().toLowerCase()));
  for (const pel of params.pelanggan ?? []) {
    const nama = (pel.namaInstalasi || '').trim();
    const kode = (pel.kodePelanggan || pel.id || '').trim();
    if (nama && !custCodes.has(kode.toLowerCase()) && !custNames.has(nama.toLowerCase())) {
      custCodes.add(kode.toLowerCase());
      custNames.add(nama.toLowerCase());
      const mappedCategory =
        pel.tipeFasyankes === 'RS Pemerintah'
          ? 'Rumah Sakit Pemerintah'
          : pel.tipeFasyankes === 'RS Swasta'
            ? 'Rumah Sakit Swasta'
            : pel.tipeFasyankes === 'Dinas Kesehatan'
              ? 'Institusi Pemerintah'
              : pel.tipeFasyankes || 'Klinik';
      result['customer-master'].push({
        id: `cust-erp-${pel.id}`,
        code: kode || `CUST-${String(result['customer-master'].length + 1).padStart(4, '0')}`,
        name: nama,
        status: pel.statusPelanggan === 'Non-aktif' ? 'Inactive' : 'Active',
        customerCategory: mappedCategory,
        customerType: pel.tipeFasyankes === 'RS Pemerintah' ? 'B2G e-Katalog LKPP' : 'B2B Reguler Fasyankes',
        customerGroup: pel.afiliasiKeterangan || '',
        npwp: pel.npwp || '',
        customerLicense: pel.nomorIzinOperasional || pel.izinCustomer || '',
        customerTaxStatus: pel.tipeFasyankes === 'RS Pemerintah' ? 'Pemungut Bendahara Pemerintah (020)' : 'PKP (010)',
        picName: pel.kontakPerson || pel.penanggungJawabPengadaan || '-',
        phone: pel.nomorTelepon || pel.nomorWhatsapp || '-',
        email: pel.emailCustomer || '',
        province: pel.provinsi || 'DKI Jakarta',
        city: pel.kotaSurat || pel.wilayahCustomer || pel.provinsi || 'Jakarta',
        billingAddress: [pel.alamat1, pel.alamat2].filter(Boolean).join(', ') || pel.provinsi || '-',
        shippingAddress: [pel.alamat1, pel.alamat2].filter(Boolean).join(', ') || pel.provinsi || '-',
        creditLimit: pel.batasKredit ?? 0,
        paymentTerm: `NET ${pel.termsOfPaymentHari || 30}`,
        salesArea: pel.rayonDistribusi || pel.wilayahCustomer || '',
        assignedSalesPerson: pel.penanggungJawabSales || '',
        usedInTransactions: (pel.piutangBerjalan ?? 0) > 0,
        createdBy: 'CRM / Sales Sync',
        createdAt: '2026-12-01T08:00:00.000Z',
        approvalStatus: 'Approved'
      });
    }
  }

  // Selaraskan Gudang Fisik ERP ke Warehouse & Storage Zone bila belum tercatat
  const whCodes = new Set(result['warehouse-zone'].map((w) => w.code.trim().toLowerCase()));
  for (const g of params.gudang ?? []) {
    if (!whCodes.has(g.id.toLowerCase())) {
      whCodes.add(g.id.toLowerCase());
      result['warehouse-zone'].push({
        id: `wh-erp-${g.id}`,
        code: g.id,
        name: `${g.nama} (${g.tipe})`,
        status: 'Active',
        companyName: 'PT Anugrahmitra Selaras',
        branchName: g.alamat || 'Pusat Jakarta',
        warehouseName: g.nama,
        cdakbZone: g.statusZona === 'QUARANTINE' ? 'QUARANTINE (Karantina QC)' : 'RELEASED (Siap Kirim)',
        temperatureRange: 'Ruang Sejuk AC (15°C - 25°C)',
        picWarehouse: g.penanggungJawab || '-',
        usedInTransactions: true,
        createdBy: 'Warehouse Sync',
        createdAt: '2026-12-01T08:00:00.000Z',
        approvalStatus: 'Approved'
      });
    }
  }

  return result;
}

export function validateGenericMasterRecord(
  def: MasterSubmenuDefinition,
  candidate: Partial<GenericMasterRecord>,
  existingRecords: GenericMasterRecord[]
): { valid: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  const code = String(candidate.code ?? '').trim();
  const name = String(candidate.name ?? '').trim();
  if (!code) errors.push(`${def.codeFieldLabel} wajib diisi.`);
  if (!name) errors.push(`${def.nameFieldLabel} wajib diisi.`);

  if (code) {
    const dupCode = existingRecords.find(
      (r) => r.id !== candidate.id && r.code.trim().toLowerCase() === code.toLowerCase()
    );
    if (dupCode) {
      errors.push(`${def.codeFieldLabel} "${code}" sudah digunakan oleh "${dupCode.name}". Kode wajib unik.`);
    }
  }

  if (name) {
    const dupName = existingRecords.find(
      (r) =>
        r.id !== candidate.id &&
        r.name.trim().toLowerCase() === name.toLowerCase() &&
        String(r.supplierName ?? r.customerName ?? '') === String(candidate.supplierName ?? candidate.customerName ?? '')
    );
    if (dupName) {
      warnings.push(`Terdeteksi data dengan nama serupa ("${dupName.code} — ${dupName.name}"). Periksa kemungkinan duplikasi.`);
    }
  }

  for (const field of def.fields) {
    const val = candidate[field.key];
    if (field.required) {
      if (field.type === 'number' || field.type === 'currency') {
        if (val === undefined || val === null || val === '' || Number.isNaN(Number(val))) {
          errors.push(`Field wajib "${field.label}" harus berupa angka yang valid.`);
        }
      } else if (field.type !== 'boolean' && !String(val ?? '').trim()) {
        errors.push(`Field wajib "${field.label}" tidak boleh kosong.`);
      }
    }
    if (field.unique && String(val ?? '').trim()) {
      const target = String(val).trim().toLowerCase();
      const conflict = existingRecords.find(
        (r) => r.id !== candidate.id && String(r[field.key] ?? '').trim().toLowerCase() === target
      );
      if (conflict) {
        errors.push(`${field.label} "${String(val).trim()}" sudah terdaftar pada kode ${conflict.code}.`);
      }
    }
    if (field.type === 'email' && String(val ?? '').trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val).trim())) {
        errors.push(`Format email pada "${field.label}" tidak valid.`);
      }
    }
    if ((field.type === 'number' || field.type === 'currency') && val !== undefined && val !== '' && Number(val) < 0) {
      errors.push(`Nilai "${field.label}" tidak boleh negatif.`);
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

/** Cek referential integrity & pemakaian transaksi sebelum mengizinkan penghapusan permanen (Business Rule #11). */
export function checkMasterDeletionGuard(params: {
  submenuId: MasterSubmenuId;
  record: { id: string; code: string; name: string; usedInTransactions?: boolean };
  products: MasterProductUnified[];
  collections: Record<string, GenericMasterRecord[]>;
}): { allowed: boolean; reason?: string } {
  const { submenuId, record, products, collections } = params;
  if (record.usedInTransactions) {
    return {
      allowed: false,
      reason: `Master "${record.code} — ${record.name}" sudah digunakan dalam transaksi operasional / publikasi aktif. Sesuai kebijakan audit, gunakan fitur Archive atau ubah status menjadi Inactive.`
    };
  }
  const targetName = record.name.trim().toLowerCase();
  const targetCode = record.code.trim().toLowerCase();

  if (submenuId === 'product-category') {
    const usedByProd = products.some((p) => p.category.trim().toLowerCase() === targetName);
    const usedBySub = (collections['product-sub-category'] ?? []).some(
      (s) => String(s.parentCategory || '').trim().toLowerCase() === targetName
    );
    if (usedByProd || usedBySub) {
      return {
        allowed: false,
        reason: `Kategori "${record.name}" masih direferensikan oleh Master Product atau Sub Category. Gunakan status Inactive/Archived.`
      };
    }
  }
  if (submenuId === 'product-brand' && products.some((p) => p.brand.trim().toLowerCase() === targetName)) {
    return {
      allowed: false,
      reason: `Brand "${record.name}" masih direferensikan oleh Master Product. Gunakan status Inactive/Archived.`
    };
  }
  if (
    submenuId === 'product-uom' &&
    products.some(
      (p) =>
        p.baseUnit.trim().toLowerCase() === targetName ||
        p.baseUnit.trim().toLowerCase() === targetCode
    )
  ) {
    return {
      allowed: false,
      reason: `Satuan UOM "${record.name}" masih menjadi Base Unit pada Master Product. Gunakan status Inactive/Archived.`
    };
  }
  if (submenuId === 'supplier-master') {
    const hasChild = ['supplier-contact', 'supplier-bank-account', 'supplier-address', 'supplier-document', 'supplier-contract'].some(
      (childKey) =>
        (collections[childKey] ?? []).some(
          (c) => String(c.supplierName || '').trim().toLowerCase() === targetName
        )
    );
    if (hasChild || products.some((p) => p.supplierName.trim().toLowerCase() === targetName)) {
      return {
        allowed: false,
        reason: `Supplier "${record.name}" masih memiliki relasi kontak/rekening/kontrak/produk. Gunakan fitur Archive / Inactive.`
      };
    }
  }
  if (submenuId === 'customer-master') {
    const hasChild = [
      'customer-contact',
      'customer-address',
      'customer-billing-address',
      'customer-shipping-address',
      'customer-tax-profile',
      'customer-credit-limit',
      'customer-documents'
    ].some((childKey) =>
      (collections[childKey] ?? []).some(
        (c) => String(c.customerName || '').trim().toLowerCase() === targetName
      )
    );
    if (hasChild) {
      return {
        allowed: false,
        reason: `Customer "${record.name}" masih direferensikan oleh alamat kirim, kontak, pajak, atau plafon kredit. Gunakan fitur Archive / Inactive.`
      };
    }
  }

  return { allowed: true };
}

export interface DashboardMetricsSummary {
  totalProducts: number;
  totalPrincipals: number;
  totalSuppliers: number;
  totalCustomers: number;
  totalWarehouses: number;
  totalDocuments: number;
  totalActiveMasters: number;
  totalInactiveMasters: number;
  pendingApprovalsCount: number;
  nieExpiringOrExpiredCount: number;
  productsWithoutBarcodeCount: number;
  productsWithoutNieCount: number;
  incompleteMasterCount: number;
  cmsSyncedProductsCount: number;
  websiteLiveProductsCount: number;
  productByCategory: Array<{ label: string; count: number }>;
  customerByCategory: Array<{ label: string; count: number }>;
  supplierByStatus: Array<{ label: string; count: number; tone: string }>;
  creationTrend: Array<{ month: string; count: number }>;
  completenessOverview: Array<{ domain: string; completePct: number; detail: string }>;
}

export function computeMasterDashboardMetrics(params: {
  products: MasterProductUnified[];
  collections: Record<string, GenericMasterRecord[]>;
  documentsCount: number;
  referenceDate?: Date;
}): DashboardMetricsSummary {
  const refDate = params.referenceDate ?? new Date();
  const { products, collections, documentsCount } = params;
  const principals = collections['principal-master'] ?? [];
  const suppliers = collections['supplier-master'] ?? [];
  const customers = collections['customer-master'] ?? [];
  const warehouses = collections['warehouse-zone'] ?? [];

  const allGenericRecords = Object.values(collections).flat();
  const activeProducts = products.filter((p) => p.productStatus === 'Active').length;
  const inactiveProducts = products.length - activeProducts;
  const activeGeneric = allGenericRecords.filter((r) => r.status === 'Active').length;
  const inactiveGeneric = allGenericRecords.length - activeGeneric;

  const pendingApprovalsCount =
    products.filter((p) => p.approvalStatus === 'Pending Approval').length +
    allGenericRecords.filter((r) => r.approvalStatus === 'Pending Approval').length;

  let nieExpiringOrExpiredCount = 0;
  let productsWithoutBarcodeCount = 0;
  let productsWithoutNieCount = 0;
  let incompleteProductCount = 0;

  for (const prod of products) {
    const nieStatus = evaluateNieCompliance(prod, refDate);
    if (nieStatus.health === 'expired' || nieStatus.health === 'expiring_soon') {
      nieExpiringOrExpiredCount += 1;
    }
    if (nieStatus.health === 'missing_nie') {
      productsWithoutNieCount += 1;
    }
    if (!prod.barcode.trim()) {
      productsWithoutBarcodeCount += 1;
    }
    if (
      !prod.skuCode.trim() ||
      !prod.brand.trim() ||
      prod.sellingPrice <= 0 ||
      (prod.requiresNie && !prod.registrationNumber.trim())
    ) {
      incompleteProductCount += 1;
    }
  }

  const incompleteSuppliers = suppliers.filter(
    (s) => !String(s.npwp || '').trim() || String(s.npwp) === '-' || !String(s.businessLicense || '').trim()
  ).length;
  const incompleteCustomers = customers.filter(
    (c) => !String(c.npwp || '').trim() || !String(c.customerLicense || '').trim()
  ).length;

  const incompleteMasterCount = incompleteProductCount + incompleteSuppliers + incompleteCustomers;

  // 1. Product by Category
  const prodCatCounts = new Map<string, number>();
  for (const p of products) {
    const cat = p.category || 'Lainnya';
    prodCatCounts.set(cat, (prodCatCounts.get(cat) ?? 0) + 1);
  }
  const productByCategory = Array.from(prodCatCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);

  // 2. Customer by Category
  const custCatCounts = new Map<string, number>();
  for (const c of customers) {
    const cat = String(c.customerCategory || 'Lainnya');
    custCatCounts.set(cat, (custCatCounts.get(cat) ?? 0) + 1);
  }
  const customerByCategory = Array.from(custCatCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);

  // 3. Supplier by Status
  const supActive = suppliers.filter((s) => s.status === 'Active').length;
  const supInactive = suppliers.filter((s) => s.status === 'Inactive').length;
  const supArchived = suppliers.filter((s) => s.status === 'Archived' || s.status === 'Discontinued').length;
  const supplierByStatus = [
    { label: 'Active & Qualified', count: supActive, tone: 'emerald' },
    { label: 'Inactive / On-Hold', count: supInactive, tone: 'amber' },
    { label: 'Archived', count: supArchived, tone: 'slate' }
  ];

  // 4. Master Data Creation Trend (6 bulan terakhir hingga bulan acuan)
  const monthBuckets: Array<{ key: string; label: string; count: number }> = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(refDate.getFullYear(), refDate.getMonth() - offset, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = `${monthNames[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(-2)}`;
    monthBuckets.push({ key, label, count: 0 });
  }
  const bucketMap = new Map(monthBuckets.map((b) => [b.key, b]));
  for (const ts of [
    ...products.map((p) => p.createdAt),
    ...allGenericRecords.map((r) => r.createdAt)
  ]) {
    const ym = (ts || '').slice(0, 7);
    const hit = bucketMap.get(ym);
    if (hit) hit.count += 1;
  }

  // 5. Data Completeness Overview
  const pct = (complete: number, total: number) =>
    total <= 0 ? 100 : Math.max(0, Math.min(100, Math.round((complete / total) * 100)));

  const completenessOverview = [
    {
      domain: 'Master Product & SKU',
      completePct: pct(products.length - incompleteProductCount, Math.max(products.length, 1)),
      detail: `${Math.max(0, products.length - incompleteProductCount)}/${products.length} SKU lengkap harga, merek & atribut wajib`
    },
    {
      domain: 'Registrasi NIE (AKL/AKD)',
      completePct: pct(products.length - productsWithoutNieCount, Math.max(products.length, 1)),
      detail: `${Math.max(0, products.length - productsWithoutNieCount)}/${products.length} produk patuh persyaratan NIE`
    },
    {
      domain: 'Principal & Supplier CDAKB',
      completePct: pct(suppliers.length - incompleteSuppliers, Math.max(suppliers.length, 1)),
      detail: `${Math.max(0, suppliers.length - incompleteSuppliers)}/${suppliers.length} pemasok lengkap NPWP & SDAK`
    },
    {
      domain: 'Customer & Izin Fasyankes',
      completePct: pct(customers.length - incompleteCustomers, Math.max(customers.length, 1)),
      detail: `${Math.max(0, customers.length - incompleteCustomers)}/${customers.length} pelanggan lengkap izin & pajak`
    }
  ];

  return {
    totalProducts: products.length,
    totalPrincipals: principals.length,
    totalSuppliers: suppliers.length,
    totalCustomers: customers.length,
    totalWarehouses: warehouses.length,
    totalDocuments: documentsCount,
    totalActiveMasters: activeProducts + activeGeneric,
    totalInactiveMasters: inactiveProducts + inactiveGeneric,
    pendingApprovalsCount,
    nieExpiringOrExpiredCount,
    productsWithoutBarcodeCount,
    productsWithoutNieCount,
    incompleteMasterCount,
    cmsSyncedProductsCount: products.length,
    websiteLiveProductsCount: products.filter((p) => p.publishedOnWebsite).length,
    productByCategory,
    customerByCategory,
    supplierByStatus,
    creationTrend: monthBuckets.map((b) => ({ month: b.label, count: b.count })),
    completenessOverview
  };
}

/* ==================== IMPORT / EXPORT HELPERS (CSV, EXCEL XML, PDF) ==================== */

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n;]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function buildCsvContent(
  columns: Array<{ key: string; label: string }>,
  rows: Array<Record<string, unknown>>
): string {
  const header = columns.map((c) => escapeCsvCell(c.label)).join(',');
  const body = rows.map((row) => columns.map((c) => escapeCsvCell(row[c.key])).join(','));
  return `\uFEFF${[header, ...body].join('\r\n')}`;
}

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Menghasilkan berkas SpreadsheetML (.xls) asli yang dibuka langsung oleh Microsoft Excel dengan format tabel rapi. */
export function buildExcelSpreadsheetXml(
  sheetTitle: string,
  columns: Array<{ key: string; label: string }>,
  rows: Array<Record<string, unknown>>
): string {
  const safeSheet = escapeXml(sheetTitle.replace(/[\\/?*[\]:]/g, ' ').slice(0, 30) || 'MasterData');
  const headerCells = columns
    .map((col) => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${escapeXml(col.label)}</Data></Cell>`)
    .join('');
  const dataRows = rows
    .map((row) => {
      const cells = columns
        .map((col) => {
          const val = row[col.key];
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<Cell><Data ss:Type="Number">${val}</Data></Cell>`;
          }
          if (typeof val === 'boolean') {
            return `<Cell><Data ss:Type="String">${val ? 'Yes' : 'No'}</Data></Cell>`;
          }
          return `<Cell><Data ss:Type="String">${escapeXml(val)}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="hdr">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#1D4ED8" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${safeSheet}">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;
}

/** Parser CSV / TSV / SpreadsheetML (.xls) untuk fitur Import Excel Master Data. */
export function parseImportedSpreadsheetText(rawText: string): Array<Record<string, string>> {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  // Dukungan bila pengguna mengunggah ulang berkas SpreadsheetML (.xls) template sistem
  if (cleaned.startsWith('<?xml') && cleaned.includes('<Workbook')) {
    const rowMatches = [...cleaned.matchAll(/<Row[^>]*>([\s\S]*?)<\/Row>/gi)];
    if (rowMatches.length < 2) return [];
    const extractCells = (rowXml: string) =>
      [...rowXml.matchAll(/<Data[^>]*>([\s\S]*?)<\/Data>/gi)].map((m) =>
        m[1]
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .replace(/&amp;/g, '&')
          .trim()
      );
    const headers = extractCells(rowMatches[0][1]);
    return rowMatches
      .slice(1)
      .map((r) => {
        const vals = extractCells(r[1]);
        const rec: Record<string, string> = {};
        headers.forEach((h, i) => {
          if (h) rec[h] = vals[i] ?? '';
        });
        return rec;
      })
      .filter((r) => Object.values(r).some((v) => v !== ''));
  }

  // Parser RFC-4180 CSV / semicolon / tab
  const firstLine = cleaned.split(/\r?\n/)[0] || '';
  const delimiter = firstLine.includes('\t')
    ? '\t'
    : firstLine.split(';').length > firstLine.split(',').length
      ? ';'
      : ',';

  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && cleaned[i + 1] === '\n') i += 1;
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell !== '')) matrix.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }
  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell !== '')) matrix.push(currentRow);

  if (matrix.length < 2) return [];
  const headers = matrix[0];
  return matrix.slice(1).map((vals) => {
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) rec[h] = vals[idx] ?? '';
    });
    return rec;
  });
}

export function triggerBrowserDownload(filename: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportMasterReportPdf(params: {
  title: string;
  subtitle: string;
  printedBy: string;
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, unknown>>;
  filename: string;
}): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;

  const drawHeader = (pageNum: number) => {
    doc.setFillColor(29, 78, 216);
    doc.rect(margin, 10, pageWidth - margin * 2, 16, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`PT ANUGRAHMITRA SELARAS — MASTER DATABASE (${params.title})`, margin + 4, 17);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      `${params.subtitle}  |  Dicetak oleh: ${params.printedBy}  |  Tanggal: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}  |  Hal. ${pageNum}`,
      margin + 4,
      23
    );
  };

  let page = 1;
  drawHeader(page);

  const cols = params.columns.slice(0, 8);
  const usableWidth = pageWidth - margin * 2;
  const colWidth = usableWidth / Math.max(cols.length, 1);

  const drawTableHeader = (yPos: number) => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, yPos, usableWidth, 8, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    cols.forEach((col, i) => {
      doc.text(col.label.slice(0, 26), margin + i * colWidth + 2, yPos + 5.3);
    });
    return yPos + 8;
  };

  let y = drawTableHeader(30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);

  params.rows.forEach((row, rowIdx) => {
    if (y + 7 > pageHeight - 14) {
      doc.addPage();
      page += 1;
      drawHeader(page);
      y = drawTableHeader(30);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
    }
    if (rowIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, usableWidth, 6.5, 'F');
    }
    doc.setTextColor(30, 41, 59);
    cols.forEach((col, i) => {
      const raw = row[col.key];
      const text =
        typeof raw === 'boolean'
          ? raw
            ? 'Yes'
            : 'No'
          : String(raw ?? '-').replace(/\s+/g, ' ');
      doc.text(text.slice(0, 32), margin + i * colWidth + 2, y + 4.5);
    });
    y += 6.5;
  });

  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Total Rekaman: ${params.rows.length} baris · Standar Kepatuhan Distribusi Alat Kesehatan CDAKB Permenkes RI 4/2014 & ISO 13485:2016`,
    margin,
    pageHeight - 6
  );
  doc.save(params.filename);
}
