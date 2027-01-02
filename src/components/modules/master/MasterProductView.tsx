import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowUpDown,
  Barcode,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Globe,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  X,
  XCircle
} from 'lucide-react';
import type { ProdukKatalog } from '../../../types';
import type {
  GenericMasterRecord,
  MasterApprovalStatus,
  MasterAuditEntry,
  MasterCodeFormatRule,
  MasterProductErpOverlay,
  MasterProductUnified,
  MasterRecordStatus
} from '../../../types/masterDatabase';
import {
  buildCsvContent,
  buildExcelSpreadsheetXml,
  buildUpdatedCatalogAndOverlay,
  evaluateNieCompliance,
  exportMasterReportPdf,
  formatRupiahDisplay,
  generateNextUniqueCode,
  triggerBrowserDownload,
  validateMasterProductInput,
  type MasterProductFormValues
} from '../../../utils/masterDatabase';
import {
  KELAS_RISIKO_ALKES,
  REGULASI_KATEGORI_ALKES,
  SUHU_SIMPAN_CDAKB
} from '../../../utils/masterDatabaseSchemas';
import { selesaikanGambar } from '../../../utils/website';
import { MedanGambarBanyak } from '../website/editor/medanEditor';
import { Modal, inputClass, labelClass } from '../../ui';
import { EXCEL_FORMAT_LABEL, readImportedSpreadsheetFile, SPREADSHEET_FILE_ACCEPT } from '../../../utils/spreadsheetImport';

interface MasterProductViewProps {
  products: MasterProductUnified[];
  katalog: ProdukKatalog[];
  overlays: Record<string, MasterProductErpOverlay>;
  collections: Record<string, GenericMasterRecord[]>;
  codeRule: MasterCodeFormatRule;
  auditLogs: MasterAuditEntry[];
  presetFilter?: string;
  actorName: string;
  actorRole: string;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canExport: boolean;
  canManageWebsite: boolean;
  onCommitCatalogAndOverlays: (params: {
    nextKatalog: ProdukKatalog[];
    nextOverlays: Record<string, MasterProductErpOverlay>;
    audit: Omit<MasterAuditEntry, 'id' | 'timestamp'>;
    nextSequenceAfter?: number;
    toggleCmsDraftVisibility?: { productId: string; visible: boolean };
  }) => void;
  onImportFromNieRegistry: () => { added: number; message: string };
  onOpenWebsiteCms?: () => void;
}

function ProductThumb({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  const resolved = selesaikanGambar(src);
  useEffect(() => {
    setFailed(false);
  }, [resolved]);
  if (!resolved || failed) {
    return <Tag className="h-4 w-4 text-slate-300" />;
  }
  return <img src={resolved} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />;
}

export default function MasterProductView({
  products,
  katalog,
  overlays,
  collections,
  codeRule,
  auditLogs,
  presetFilter,
  actorName,
  actorRole,
  canCreate,
  canUpdate,
  canDelete,
  canApprove,
  canExport,
  canManageWebsite,
  onCommitCatalogAndOverlays,
  onImportFromNieRegistry,
  onOpenWebsiteCms
}: MasterProductViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MasterRecordStatus | 'PENDING_APPROVAL'>('ALL');
  const [complianceFilter, setComplianceFilter] = useState<
    'ALL' | 'nie_alert' | 'no_nie' | 'no_barcode' | 'website_live' | 'cms_draft'
  >('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [sortBy, setSortBy] = useState<'productIdCode' | 'skuCode' | 'productName' | 'category' | 'sellingPrice' | 'registrationExpiryDate'>('productIdCode');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null);
  const [formValues, setFormValues] = useState<MasterProductFormValues | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [formWarnings, setFormWarnings] = useState<string[]>([]);
  const [detailProduct, setDetailProduct] = useState<MasterProductUnified | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!presetFilter) return;
    if (presetFilter === 'inactive') {
      setStatusFilter('Inactive');
      setComplianceFilter('ALL');
    } else if (presetFilter === 'nie_alert' || presetFilter === 'no_nie' || presetFilter === 'no_barcode') {
      setComplianceFilter(presetFilter);
      setStatusFilter('ALL');
    }
    setPage(1);
  }, [presetFilter]);

  const categoryOptions = useMemo(() => {
    const fromMaster = (collections['product-category'] ?? []).filter((r) => r.status === 'Active').map((r) => r.name);
    const fromProducts = products.map((p) => p.category);
    return Array.from(new Set([...fromMaster, ...fromProducts, 'BMHP', 'Instrumen', 'Alat', 'General'])).filter(Boolean);
  }, [collections, products]);

  const subCategoryOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...(collections['product-sub-category'] ?? []).filter((r) => r.status === 'Active').map((r) => r.name),
          'UGD',
          'Operasi',
          'ICU',
          'Radiologi',
          'Laboratorium',
          'Umum'
        ])
      ),
    [collections]
  );

  const brandOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...(collections['product-brand'] ?? []).filter((r) => r.status === 'Active').map((r) => r.name),
          ...products.map((p) => p.brand)
        ])
      ).filter(Boolean),
    [collections, products]
  );

  const uomOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...(collections['product-uom'] ?? []).filter((r) => r.status === 'Active').map((r) => r.name),
          'Unit',
          'box',
          'pack',
          'pcs',
          'set',
          'roll'
        ])
      ),
    [collections]
  );

  const typeOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...(collections['product-type'] ?? []).filter((r) => r.status === 'Active').map((r) => r.name),
          'BMHP / Disposable Medis',
          'Unit Elektromedik & Modalitas',
          'Instrumen Bedah Reusable'
        ])
      ),
    [collections]
  );

  const taxOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...(collections['product-tax-category'] ?? []).filter((r) => r.status === 'Active').map((r) => r.name),
          'PPN 11% Standar Alkes',
          'Fasilitas Dibebaskan PPN (SKB Alkes Tertentu)'
        ])
      ),
    [collections]
  );

  const principalOptions = useMemo(
    () => (collections['principal-master'] ?? []).filter((r) => r.status === 'Active').map((r) => r.name),
    [collections]
  );

  const supplierOptions = useMemo(
    () => (collections['supplier-master'] ?? []).filter((r) => r.status === 'Active').map((r) => r.name),
    [collections]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (statusFilter === 'PENDING_APPROVAL') {
        if (p.approvalStatus !== 'Pending Approval') return false;
      } else if (statusFilter !== 'ALL' && p.productStatus !== statusFilter) {
        return false;
      }
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (brandFilter !== 'ALL' && p.brand !== brandFilter) return false;

      if (complianceFilter !== 'ALL') {
        const nie = evaluateNieCompliance(p);
        if (complianceFilter === 'nie_alert' && nie.health !== 'expired' && nie.health !== 'expiring_soon') return false;
        if (complianceFilter === 'no_nie' && nie.health !== 'missing_nie') return false;
        if (complianceFilter === 'no_barcode' && Boolean(p.barcode.trim())) return false;
        if (complianceFilter === 'website_live' && !p.publishedOnWebsite) return false;
        if (complianceFilter === 'cms_draft' && !p.cmsVisible) return false;
      }

      if (!q) return true;
      return [
        p.productIdCode,
        p.skuCode,
        p.productName,
        p.brand,
        p.manufacturer,
        p.category,
        p.subCategory,
        p.registrationNumber,
        p.kfaCode,
        p.barcode,
        p.productDescription
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    return [...list].sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av ?? '').localeCompare(String(bv ?? ''), 'id', { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [products, search, statusFilter, categoryFilter, brandFilter, complianceFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredProducts.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: typeof sortBy) => {
    if (sortBy === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(key);
      setSortDir('asc');
    }
  };

  const openCreate = () => {
    const { code } = generateNextUniqueCode(
      codeRule,
      products.map((p) => p.productIdCode)
    );
    setFormValues({
      productIdCode: code,
      skuCode: '',
      productName: '',
      productDescription: '',
      category: categoryOptions[0] || 'BMHP',
      subCategory: '',
      brand: '',
      productType: typeOptions[0] || 'BMHP / Disposable Medis',
      regulatoryCategory: REGULASI_KATEGORI_ALKES[2],
      riskClass: 'Kelas B',
      manufacturer: '',
      originCountry: 'Indonesia',
      principalName: '',
      supplierName: '',
      requiresNie: true,
      nieType: 'AKL',
      registrationNumber: '',
      nieHolderName: 'PT Anugrahmitra Selaras',
      registrationStatus: 'Aktif',
      registrationIssueDate: '',
      registrationExpiryDate: '',
      kfaCode: '',
      barcode: '',
      baseUnit: 'Unit',
      purchaseUnit: 'Unit',
      salesUnit: 'Unit',
      conversionRatio: 1,
      packaging: '1 Unit',
      minimumStock: 10,
      maximumStock: 500,
      reorderPoint: 25,
      standardCost: 0,
      sellingPrice: 0,
      taxCategory: taxOptions[0] || 'PPN 11% Standar Alkes',
      batchTracking: true,
      expiryTracking: true,
      serialNumberTracking: false,
      temperatureRequirement: SUHU_SIMPAN_CDAKB[2],
      storageCondition: 'Simpan di ruang bersih & kering (< 30°C) sesuai standar CDAKB.',
      productImageUrl: '',
      galleryImageUrls: [],
      datasheetUrl: '',
      certificateUrl: '',
      tkdn: '',
      lkppUrl: '',
      companyCode: 'AMS-HO',
      branchCode: 'JKT-PUSAT',
      defaultWarehouseCode: 'WH-JKT-REL',
      productStatus: 'Active',
      cmsVisible: false
    });
    setFormErrors([]);
    setFormWarnings([]);
    setFormMode('create');
  };

  const openEdit = (prod: MasterProductUnified) => {
    setFormValues({
      id: prod.id,
      productIdCode: prod.productIdCode,
      skuCode: prod.skuCode,
      productName: prod.productName,
      productDescription: prod.productDescription,
      category: prod.category,
      subCategory: prod.subCategory,
      brand: prod.brand,
      productType: prod.productType,
      regulatoryCategory: prod.regulatoryCategory,
      riskClass: prod.riskClass,
      manufacturer: prod.manufacturer,
      originCountry: prod.originCountry,
      principalName: prod.principalName,
      supplierName: prod.supplierName,
      requiresNie: prod.requiresNie,
      nieType: prod.nieType,
      registrationNumber: prod.registrationNumber,
      nieHolderName: prod.nieHolderName,
      registrationStatus: prod.registrationStatus,
      registrationIssueDate: prod.registrationIssueDate,
      registrationExpiryDate: prod.registrationExpiryDate,
      kfaCode: prod.kfaCode,
      barcode: prod.barcode,
      baseUnit: prod.baseUnit,
      purchaseUnit: prod.purchaseUnit,
      salesUnit: prod.salesUnit,
      conversionRatio: prod.conversionRatio,
      packaging: prod.packaging,
      minimumStock: prod.minimumStock,
      maximumStock: prod.maximumStock,
      reorderPoint: prod.reorderPoint,
      standardCost: prod.standardCost,
      sellingPrice: prod.sellingPrice,
      taxCategory: prod.taxCategory,
      batchTracking: prod.batchTracking,
      expiryTracking: prod.expiryTracking,
      serialNumberTracking: prod.serialNumberTracking,
      temperatureRequirement: prod.temperatureRequirement,
      storageCondition: prod.storageCondition,
      productImageUrl: prod.productImageUrl,
      galleryImageUrls: prod.galleryImageUrls,
      datasheetUrl: prod.datasheetUrl,
      certificateUrl: prod.certificateUrl,
      tkdn: prod.tkdn,
      lkppUrl: prod.lkppUrl,
      companyCode: prod.companyCode,
      branchCode: prod.branchCode,
      defaultWarehouseCode: prod.defaultWarehouseCode,
      productStatus: prod.productStatus,
      cmsVisible: prod.cmsVisible
    });
    setFormErrors([]);
    setFormWarnings([]);
    setFormMode('edit');
  };

  // Saat kategori dipilih pada form, terapkan default kebijakan NIE/Batch/Expiry/Serial dari Master Category
  const handleCategoryChange = (catName: string) => {
    if (!formValues) return;
    const catMaster = (collections['product-category'] ?? []).find(
      (c) => c.name.trim().toLowerCase() === catName.trim().toLowerCase()
    );
    if (catMaster) {
      setFormValues({
        ...formValues,
        category: catName,
        regulatoryCategory: String(catMaster.regulatoryGroup || formValues.regulatoryCategory),
        riskClass: String(catMaster.defaultRiskClass || formValues.riskClass),
        requiresNie: Boolean(catMaster.requiresNie),
        batchTracking: Boolean(catMaster.defaultBatchTracking ?? formValues.batchTracking),
        expiryTracking: Boolean(catMaster.defaultExpiryTracking ?? formValues.expiryTracking),
        serialNumberTracking: Boolean(catMaster.defaultSerialTracking ?? formValues.serialNumberTracking)
      });
    } else {
      setFormValues({ ...formValues, category: catName });
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!formValues) return;
    const isNew = formMode === 'create';
    const check = validateMasterProductInput(
      formValues,
      products,
      katalog,
      collections['product-barcode'] ?? [],
      isNew
    );
    setFormErrors(check.errors);
    setFormWarnings(check.warnings);
    if (!check.valid) return;

    const autoApprove = !codeRule.requiresApproval || canApprove;
    const { productId, updatedKatalog, updatedOverlay, changes, isCreate } = buildUpdatedCatalogAndOverlay({
      input: formValues,
      existingKatalog: katalog,
      existingOverlays: overlays,
      actorName,
      autoApprove
    });

    const nextOverlays = { ...overlays, [productId]: updatedOverlay };
    const nextSeq = isCreate
      ? generateNextUniqueCode(codeRule, products.map((p) => p.productIdCode)).nextSequenceAfter
      : undefined;

    const effectiveVisible =
      formValues.productStatus !== 'Active' ? false : Boolean(formValues.cmsVisible);

    onCommitCatalogAndOverlays({
      nextKatalog: updatedKatalog,
      nextOverlays,
      audit: {
        submenuId: 'product-master',
        submenuLabel: 'Product Master',
        recordId: productId,
        recordCode: formValues.skuCode.trim(),
        recordName: formValues.productName.trim(),
        action: isCreate ? 'CREATE' : 'UPDATE',
        actorName,
        actorRole,
        changes
      },
      nextSequenceAfter: nextSeq,
      toggleCmsDraftVisibility: canManageWebsite
        ? { productId, visible: effectiveVisible }
        : undefined
    });

    setFormMode(null);
    setFormValues(null);
    setBanner({
      tone: 'ok',
      text: `Master Product "${formValues.skuCode.trim()} — ${formValues.productName.trim()}" tersimpan ke Product Catalog & otomatis diselaraskan dengan Katalog Produk CMS Website.`
    });
  };

  const handleArchiveStatus = (prod: MasterProductUnified, nextStatus: MasterRecordStatus) => {
    const now = new Date().toISOString();
    const prevOverlay = overlays[prod.id];
    const nextOverlay: MasterProductErpOverlay = {
      ...(prevOverlay ?? {
        catalogProductId: prod.id,
        productIdCode: prod.productIdCode,
        skuCode: prod.skuCode,
        subCategory: prod.subCategory,
        brand: prod.brand,
        productType: prod.productType,
        principalName: prod.principalName,
        supplierName: prod.supplierName,
        requiresNie: prod.requiresNie,
        nieType: prod.nieType,
        nieHolderName: prod.nieHolderName,
        registrationIssueDate: prod.registrationIssueDate,
        registrationExpiryDate: prod.registrationExpiryDate,
        kfaCode: prod.kfaCode,
        barcode: prod.barcode,
        baseUnit: prod.baseUnit,
        purchaseUnit: prod.purchaseUnit,
        salesUnit: prod.salesUnit,
        conversionRatio: prod.conversionRatio,
        packaging: prod.packaging,
        minimumStock: prod.minimumStock,
        maximumStock: prod.maximumStock,
        reorderPoint: prod.reorderPoint,
        standardCost: prod.standardCost,
        sellingPrice: prod.sellingPrice,
        taxCategory: prod.taxCategory,
        batchTracking: prod.batchTracking,
        expiryTracking: prod.expiryTracking,
        serialNumberTracking: prod.serialNumberTracking,
        temperatureRequirement: prod.temperatureRequirement,
        storageCondition: prod.storageCondition,
        certificateUrl: prod.certificateUrl,
        datasheetUrl: prod.datasheetUrl,
        companyCode: prod.companyCode,
        branchCode: prod.branchCode,
        defaultWarehouseCode: prod.defaultWarehouseCode,
        createdBy: prod.createdBy,
        createdAt: prod.createdAt,
        approvalStatus: prod.approvalStatus
      }),
      productStatus: nextStatus,
      modifiedBy: actorName,
      modifiedAt: now
    };

    onCommitCatalogAndOverlays({
      nextKatalog: katalog,
      nextOverlays: { ...overlays, [prod.id]: nextOverlay },
      audit: {
        submenuId: 'product-master',
        submenuLabel: 'Product Master',
        recordId: prod.id,
        recordCode: prod.skuCode,
        recordName: prod.productName,
        action: nextStatus === 'Archived' ? 'ARCHIVE' : 'RESTORE',
        actorName,
        actorRole,
        changes: [{ field: 'productStatus', label: 'Product Status', oldValue: prod.productStatus, newValue: nextStatus }]
      }
    });
    setBanner({
      tone: 'ok',
      text: `Status produk "${prod.skuCode}" diubah menjadi ${nextStatus}. Data pada Product Catalog & histori transaksi tetap utuh.`
    });
  };

  const handleDeleteProduct = (prod: MasterProductUnified) => {
    if (prod.usedInTransactions || prod.publishedOnWebsite) {
      setBanner({
        tone: 'err',
        text: `Penghapusan ditolak: Produk "${prod.skuCode}" sedang digunakan pada ${prod.transactionRefs.join(', ') || 'Website Publik'}. Gunakan status Inactive atau Archive sesuai Business Rule #11.`
      });
      return;
    }
    if (typeof window !== 'undefined' && !window.confirm(`Hapus permanen produk "${prod.skuCode} — ${prod.productName}" dari Master Product & Product Catalog?`)) {
      return;
    }
    const nextOverlays = { ...overlays };
    delete nextOverlays[prod.id];
    onCommitCatalogAndOverlays({
      nextKatalog: katalog.filter((p) => p.id !== prod.id),
      nextOverlays,
      audit: {
        submenuId: 'product-master',
        submenuLabel: 'Product Master',
        recordId: prod.id,
        recordCode: prod.skuCode,
        recordName: prod.productName,
        action: 'DELETE',
        actorName,
        actorRole,
        changes: [{ field: 'record', label: 'Delete Unused Product', oldValue: prod.skuCode, newValue: 'DELETED' }]
      }
    });
    setDetailProduct(null);
    setBanner({ tone: 'ok', text: `Produk "${prod.skuCode}" berhasil dihapus.` });
  };

  const handleBulkStatus = (nextStatus: MasterRecordStatus | 'APPROVE') => {
    if (selectedIds.size === 0) return;
    const now = new Date().toISOString();
    const nextOverlays = { ...overlays };
    for (const prod of products) {
      if (!selectedIds.has(prod.id)) continue;
      const prev = nextOverlays[prod.id];
      const base: MasterProductErpOverlay = prev ?? {
        catalogProductId: prod.id,
        productIdCode: prod.productIdCode,
        skuCode: prod.skuCode,
        subCategory: prod.subCategory,
        brand: prod.brand,
        productType: prod.productType,
        principalName: prod.principalName,
        supplierName: prod.supplierName,
        requiresNie: prod.requiresNie,
        nieType: prod.nieType,
        nieHolderName: prod.nieHolderName,
        registrationIssueDate: prod.registrationIssueDate,
        registrationExpiryDate: prod.registrationExpiryDate,
        kfaCode: prod.kfaCode,
        barcode: prod.barcode,
        baseUnit: prod.baseUnit,
        purchaseUnit: prod.purchaseUnit,
        salesUnit: prod.salesUnit,
        conversionRatio: prod.conversionRatio,
        packaging: prod.packaging,
        minimumStock: prod.minimumStock,
        maximumStock: prod.maximumStock,
        reorderPoint: prod.reorderPoint,
        standardCost: prod.standardCost,
        sellingPrice: prod.sellingPrice,
        taxCategory: prod.taxCategory,
        batchTracking: prod.batchTracking,
        expiryTracking: prod.expiryTracking,
        serialNumberTracking: prod.serialNumberTracking,
        temperatureRequirement: prod.temperatureRequirement,
        storageCondition: prod.storageCondition,
        certificateUrl: prod.certificateUrl,
        datasheetUrl: prod.datasheetUrl,
        companyCode: prod.companyCode,
        branchCode: prod.branchCode,
        defaultWarehouseCode: prod.defaultWarehouseCode,
        productStatus: prod.productStatus,
        createdBy: prod.createdBy,
        createdAt: prod.createdAt,
        approvalStatus: prod.approvalStatus
      };
      nextOverlays[prod.id] =
        nextStatus === 'APPROVE'
          ? { ...base, approvalStatus: 'Approved', approvedBy: actorName, approvedAt: now }
          : { ...base, productStatus: nextStatus, modifiedBy: actorName, modifiedAt: now };
    }
    const count = selectedIds.size;
    onCommitCatalogAndOverlays({
      nextKatalog: katalog,
      nextOverlays,
      audit: {
        submenuId: 'product-master',
        submenuLabel: 'Product Master',
        recordId: 'BULK',
        recordCode: `${count} SKU`,
        recordName: `Bulk ${nextStatus}`,
        action: 'BULK_UPDATE',
        actorName,
        actorRole,
        changes: [{ field: 'bulk', label: 'Bulk Update', oldValue: `${count} SKU`, newValue: nextStatus }]
      }
    });
    setSelectedIds(new Set());
    setBanner({ tone: 'ok', text: `Bulk update "${nextStatus}" berhasil diterapkan pada ${count} produk.` });
  };

  const exportColumns = [
    { key: 'productIdCode', label: 'Product ID' },
    { key: 'skuCode', label: 'SKU' },
    { key: 'productName', label: 'Product Name' },
    { key: 'category', label: 'Category' },
    { key: 'subCategory', label: 'Sub Category' },
    { key: 'brand', label: 'Brand' },
    { key: 'manufacturer', label: 'Manufacturer' },
    { key: 'registrationNumber', label: 'NIE (AKL/AKD)' },
    { key: 'registrationExpiryDate', label: 'NIE Expiry Date' },
    { key: 'kfaCode', label: 'KFA Code' },
    { key: 'barcode', label: 'Barcode' },
    { key: 'baseUnit', label: 'Base Unit' },
    { key: 'standardCost', label: 'Standard Cost' },
    { key: 'sellingPrice', label: 'Selling Price' },
    { key: 'batchTracking', label: 'Batch Tracking' },
    { key: 'expiryTracking', label: 'Expiry Tracking' },
    { key: 'serialNumberTracking', label: 'Serial Tracking' },
    { key: 'temperatureRequirement', label: 'Temperature Storage' },
    { key: 'productStatus', label: 'Product Status' }
  ];

  const handleExportExcel = () => {
    const xml = buildExcelSpreadsheetXml(
      'Master Product',
      exportColumns,
      filteredProducts as unknown as Array<Record<string, unknown>>
    );
    triggerBrowserDownload(`master-product-${new Date().toISOString().slice(0, 10)}.xls`, xml, 'application/vnd.ms-excel');
  };

  const handleDownloadTemplate = () => {
    const sample = [
      {
        productIdCode: '',
        skuCode: 'ALK-NEW-001',
        productName: 'Contoh Infusion Pump Volumetric',
        category: 'Alat',
        subCategory: 'ICU',
        brand: 'Remedi',
        manufacturer: 'PT Anugrahmitra Selaras',
        registrationNumber: 'KEMENKES RI AKD 20902210099',
        registrationExpiryDate: '2030-12-31',
        kfaCode: '93001122',
        barcode: '8997026990011',
        baseUnit: 'Unit',
        standardCost: 8500000,
        sellingPrice: 12500000,
        batchTracking: 'Yes',
        expiryTracking: 'No',
        serialNumberTracking: 'Yes',
        temperatureRequirement: 'Ruang Sejuk AC (15°C - 25°C)',
        productStatus: 'Active'
      }
    ];
    const csv = buildCsvContent(exportColumns, sample);
    triggerBrowserDownload('template-import-master-product.csv', csv, 'text/csv;charset=utf-8');
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let rows: Array<Record<string, string>>;
    try {
      rows = await readImportedSpreadsheetFile(file);
    } catch (error) {
      setBanner({ tone: 'err', text: error instanceof Error ? error.message : 'File Excel gagal dibaca.' });
      return;
    }
    if (rows.length === 0) {
      setBanner({ tone: 'err', text: 'File kosong atau kolom tidak dikenali. Gunakan template resmi.' });
      return;
    }

    let workingKatalog = [...katalog];
    let workingOverlays = { ...overlays };
    let currentRule = { ...codeRule };
    let imported = 0;
    const rowErrors: string[] = [];

    rows.forEach((r, i) => {
      const get = (key: string, label: string) => (r[label] ?? r[key] ?? '').trim();
      const existingProds = products;
      let pid = get('productIdCode', 'Product ID');
      if (!pid) {
        const gen = generateNextUniqueCode(currentRule, existingProds.map((p) => p.productIdCode));
        pid = gen.code;
        currentRule = { ...currentRule, nextSequence: gen.nextSequenceAfter };
      }

      const candidate: MasterProductFormValues = {
        productIdCode: pid,
        skuCode: get('skuCode', 'SKU'),
        productName: get('productName', 'Product Name'),
        productDescription: '',
        category: get('category', 'Category') || 'BMHP',
        subCategory: get('subCategory', 'Sub Category'),
        brand: get('brand', 'Brand'),
        productType: 'BMHP / Disposable Medis',
        regulatoryCategory: 'Non Elektromedik Steril',
        riskClass: 'Kelas B',
        manufacturer: get('manufacturer', 'Manufacturer') || get('brand', 'Brand'),
        originCountry: 'Indonesia',
        principalName: get('brand', 'Brand'),
        supplierName: get('manufacturer', 'Manufacturer'),
        requiresNie: Boolean(get('registrationNumber', 'NIE (AKL/AKD)')),
        nieType: get('registrationNumber', 'NIE (AKL/AKD)').includes('AKD') ? 'AKD' : 'AKL',
        registrationNumber: get('registrationNumber', 'NIE (AKL/AKD)'),
        nieHolderName: 'PT Anugrahmitra Selaras',
        registrationStatus: get('registrationNumber', 'NIE (AKL/AKD)') ? 'Aktif' : 'Verifikasi Register RA',
        registrationIssueDate: '',
        registrationExpiryDate: get('registrationExpiryDate', 'NIE Expiry Date'),
        kfaCode: get('kfaCode', 'KFA Code'),
        barcode: get('barcode', 'Barcode'),
        baseUnit: get('baseUnit', 'Base Unit') || 'Unit',
        purchaseUnit: get('baseUnit', 'Base Unit') || 'Unit',
        salesUnit: get('baseUnit', 'Base Unit') || 'Unit',
        conversionRatio: 1,
        packaging: `1 ${get('baseUnit', 'Base Unit') || 'Unit'}`,
        minimumStock: 10,
        maximumStock: 500,
        reorderPoint: 25,
        standardCost: Number(get('standardCost', 'Standard Cost').replace(/[^0-9]/g, '')) || 0,
        sellingPrice: Number(get('sellingPrice', 'Selling Price').replace(/[^0-9]/g, '')) || 0,
        taxCategory: 'PPN 11% Standar Alkes',
        batchTracking: !/^(no|false|0|tidak)$/i.test(get('batchTracking', 'Batch Tracking')),
        expiryTracking: !/^(no|false|0|tidak)$/i.test(get('expiryTracking', 'Expiry Tracking')),
        serialNumberTracking: /^(yes|true|1|ya)$/i.test(get('serialNumberTracking', 'Serial Tracking')),
        temperatureRequirement: get('temperatureRequirement', 'Temperature Storage') || SUHU_SIMPAN_CDAKB[2],
        storageCondition: 'Sesuai pedoman CDAKB',
        productImageUrl: '',
        galleryImageUrls: [],
        datasheetUrl: '',
        certificateUrl: '',
        tkdn: '',
        lkppUrl: '',
        companyCode: 'AMS-HO',
        branchCode: 'JKT-PUSAT',
        defaultWarehouseCode: 'WH-JKT-REL',
        productStatus: (get('productStatus', 'Product Status') as MasterRecordStatus) || 'Active'
      };

      const v = validateMasterProductInput(candidate, products, workingKatalog, collections['product-barcode'] ?? [], true);
      if (!v.valid) {
        rowErrors.push(`Baris ${i + 2}: ${v.errors[0]}`);
      } else {
        const res = buildUpdatedCatalogAndOverlay({
          input: candidate,
          existingKatalog: workingKatalog,
          existingOverlays: workingOverlays,
          actorName,
          autoApprove: !codeRule.requiresApproval || canApprove
        });
        workingKatalog = res.updatedKatalog;
        workingOverlays = { ...workingOverlays, [res.productId]: res.updatedOverlay };
        imported += 1;
      }
    });

    if (imported > 0) {
      onCommitCatalogAndOverlays({
        nextKatalog: workingKatalog,
        nextOverlays: workingOverlays,
        audit: {
          submenuId: 'product-master',
          submenuLabel: 'Product Master',
          recordId: 'IMPORT',
          recordCode: `${imported} SKU`,
          recordName: file.name,
          action: 'IMPORT',
          actorName,
          actorRole,
          changes: [{ field: 'import', label: 'Import Master Product', oldValue: String(katalog.length), newValue: String(workingKatalog.length) }]
        },
        nextSequenceAfter: currentRule.nextSequence
      });
      setImportOpen(false);
    }

    setBanner({
      tone: imported > 0 ? 'ok' : 'err',
      text:
        rowErrors.length > 0
          ? `${imported} produk berhasil diimpor ke Master Product & CMS Website; ${rowErrors.length} dilewati (${rowErrors[0]}).`
          : `Berhasil mengimpor ${imported} produk baru ke Master Product & CMS Website.`
    });
  };

  const detailLogs = useMemo(
    () =>
      detailProduct
        ? auditLogs.filter((l) => l.recordId === detailProduct.id || l.recordCode === detailProduct.skuCode)
        : [],
    [detailProduct, auditLogs]
  );

  const allPageSelected = pageItems.length > 0 && pageItems.every((p) => selectedIds.has(p.id));

  return (
    <div className="space-y-4">
      {/* Header & CMS Website Integration Status */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-2xs font-bold text-blue-700">
                A.1 · master_db.mst_products
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-2xs font-semibold text-emerald-800">
                <Globe className="h-3 w-3" /> Terintegrasi Product Catalog &amp; CMS Website ({products.filter((p) => p.publishedOnWebsite).length} Tayang Live)
              </span>
            </div>
            <h2 className="mt-1.5 text-lg sm:text-xl font-bold text-slate-900">
              Product Master — Katalog Induk Alat Kesehatan
            </h2>
            <p className="mt-0.5 max-w-3xl text-xs text-slate-600">
              Seluruh data awal dimuat dari <strong>Product Catalog</strong> dan tetap tersinkronisasi dua arah dengan <strong>CMS Website</strong>, Quotation, Purchasing PO, dan Kartu Stok FEFO Gudang.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenWebsiteCms && (
              <button
                type="button"
                onClick={onOpenWebsiteCms}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                <Globe className="h-3.5 w-3.5" /> Pengaturan Tayang CMS
              </button>
            )}
            {canCreate && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const res = onImportFromNieRegistry();
                    setBanner({ tone: res.added > 0 ? 'ok' : 'err', text: res.message });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-blue-600" /> Sinkron Register NIE
                </button>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-blue-600" /> Import Excel
                </button>
              </>
            )}
            {canExport && (
              <>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Export Excel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void exportMasterReportPdf({
                      title: 'Product Master Alkes',
                      subtitle: `Total ${filteredProducts.length} SKU · Terintegrasi CMS Website`,
                      printedBy: actorName,
                      columns: exportColumns.slice(0, 8),
                      rows: filteredProducts as unknown as Array<Record<string, unknown>>,
                      filename: 'master-product-alkes.pdf'
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 text-rose-600" /> Export PDF
                </button>
              </>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 shadow-xs cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Add Product
              </button>
            )}
          </div>
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            banner.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="p-1 opacity-70 hover:opacity-100 cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Search, Quick Compliance Chips, Advanced Filter & Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari SKU, Nama Produk, Merek, NIE AKL/AKD, Barcode, atau KFA..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['ALL', `Semua (${products.length})`],
                ['website_live', `Live Website (${products.filter((p) => p.publishedOnWebsite).length})`],
                ['nie_alert', 'NIE Akan Habis'],
                ['no_nie', 'Tanpa NIE'],
                ['no_barcode', 'Tanpa Barcode']
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setComplianceFilter(key);
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  complianceFilter === key
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                showAdvanced ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Filter className="h-3.5 w-3.5" /> Advanced Filter
            </button>
          </div>
        </div>

        {showAdvanced && (
          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
            <div>
              <label className="block text-2xs font-semibold text-slate-500 mb-1">Filter Kategori</label>
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">Semua Kategori</option>
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-2xs font-semibold text-slate-500 mb-1">Filter Brand / Prinsipal</label>
              <select
                value={brandFilter}
                onChange={(e) => {
                  setBrandFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">Semua Brand</option>
                {brandOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-2xs font-semibold text-slate-500 mb-1">Filter Status Produk</label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as typeof statusFilter);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">Semua Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Discontinued">Discontinued</option>
                <option value="Archived">Archived</option>
                <option value="PENDING_APPROVAL">Pending Maker-Checker</option>
              </select>
            </div>
          </div>
        )}

        {selectedIds.size > 0 && canUpdate && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2 text-xs">
            <span className="font-semibold text-blue-900">{selectedIds.size} produk dipilih:</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleBulkStatus('Active')}
                className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                Set Active
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus('Inactive')}
                className="rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                Set Inactive
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus('Discontinued')}
                className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Set Discontinued
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus('Archived')}
                className="rounded-lg bg-slate-700 px-2.5 py-1 font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Archive
              </button>
              {canApprove && (
                <button
                  type="button"
                  onClick={() => handleBulkStatus('APPROVE')}
                  className="rounded-lg bg-blue-600 px-2.5 py-1 font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  Approve Selected
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-slate-600 cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <th className="w-9 px-3 py-3">
                  <input
                    type="checkbox"
                    aria-label="Pilih halaman"
                    checked={allPageSelected}
                    onChange={(e) => {
                      const next = new Set(selectedIds);
                      if (e.target.checked) pageItems.forEach((p) => next.add(p.id));
                      else pageItems.forEach((p) => next.delete(p.id));
                      setSelectedIds(next);
                    }}
                  />
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => toggleSort('skuCode')} className="inline-flex items-center gap-1 font-bold hover:text-blue-700 cursor-pointer">
                    ID &amp; SKU <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => toggleSort('productName')} className="inline-flex items-center gap-1 font-bold hover:text-blue-700 cursor-pointer">
                    Produk &amp; Brand <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => toggleSort('category')} className="inline-flex items-center gap-1 font-bold hover:text-blue-700 cursor-pointer">
                    Kategori &amp; UOM <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => toggleSort('registrationExpiryDate')} className="inline-flex items-center gap-1 font-bold hover:text-blue-700 cursor-pointer">
                    Regulasi NIE &amp; Lacak <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => toggleSort('sellingPrice')} className="inline-flex items-center gap-1 font-bold hover:text-blue-700 cursor-pointer">
                    Harga Jual <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </button>
                </th>
                <th className="px-3 py-3 font-bold">CMS Website</th>
                <th className="px-3 py-3 font-bold">Status</th>
                <th className="px-3 py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.map((prod) => {
                const nie = evaluateNieCompliance(prod);
                const nieBadgeCls =
                  nie.tone === 'emerald'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : nie.tone === 'rose'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : nie.tone === 'amber'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200';
                return (
                  <tr key={prod.id} className="hover:bg-blue-50/30 transition-colors align-top">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(prod.id)}
                        onChange={(e) => {
                          const next = new Set(selectedIds);
                          if (e.target.checked) next.add(prod.id);
                          else next.delete(prod.id);
                          setSelectedIds(next);
                        }}
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span className="block font-mono text-2xs font-semibold text-slate-400">{prod.productIdCode}</span>
                      <span className="font-mono text-xs font-bold text-blue-700">{prod.skuCode || '—'}</span>
                      {prod.barcode && (
                        <span className="mt-0.5 flex items-center gap-1 font-mono text-2xs text-slate-500">
                          <Barcode className="h-3 w-3" /> {prod.barcode}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 max-w-xs">
                      <div className="flex items-start gap-2.5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                          <ProductThumb src={prod.productImageUrl} />
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setDetailProduct(prod)}
                            className="font-bold text-slate-900 hover:text-blue-700 text-left line-clamp-2 cursor-pointer"
                          >
                            {prod.productName}
                          </button>
                          <p className="mt-0.5 text-2xs text-slate-500 truncate">
                            {prod.brand || prod.manufacturer || 'Merek belum diisi'} · {prod.variantCount} Varian SKU
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-2xs font-bold text-slate-700">
                        {prod.category}
                      </span>
                      <span className="mt-1 block text-2xs text-slate-500">
                        Base: <strong>{prod.baseUnit}</strong>
                        {prod.conversionRatio > 1 ? ` (1:${prod.conversionRatio})` : ''}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-semibold ${nieBadgeCls}`}>
                        {(nie.health === 'expired' || nie.health === 'expiring_soon') && <AlertTriangle className="h-3 w-3" />}
                        {nie.label}
                      </span>
                      {prod.registrationNumber && (
                        <span className="mt-0.5 block font-mono text-2xs text-slate-600 truncate max-w-[180px]">
                          {prod.registrationNumber}
                        </span>
                      )}
                      <div className="mt-1 flex flex-wrap gap-1">
                        {prod.batchTracking && <span className="rounded bg-blue-50 px-1.5 py-0.5 text-2xs font-medium text-blue-700">Batch</span>}
                        {prod.expiryTracking && <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-2xs font-medium text-indigo-700">FEFO</span>}
                        {prod.serialNumberTracking && <span className="rounded bg-purple-50 px-1.5 py-0.5 text-2xs font-medium text-purple-700">Serial</span>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span className="font-mono font-bold text-slate-900">
                        {prod.sellingPrice > 0 ? formatRupiahDisplay(prod.sellingPrice) : prod.displayPrice}
                      </span>
                      {prod.tkdn && (
                        <span className="mt-0.5 block text-2xs font-semibold text-emerald-700">TKDN: {prod.tkdn}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {prod.publishedOnWebsite ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-2xs font-bold text-emerald-700">
                          <Globe className="h-3 w-3" /> Tayang Live
                        </span>
                      ) : prod.cmsVisible ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-2xs font-semibold text-blue-700">
                          Aktif di Draf CMS
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-2xs text-slate-500">
                          Tersinkron (Non-Tayang)
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-2xs font-bold ${
                          prod.productStatus === 'Active'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : prod.productStatus === 'Discontinued'
                              ? 'border-rose-200 bg-rose-50 text-rose-700'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {prod.productStatus}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailProduct(prod)}
                          title="Detail Produk & Audit"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => openEdit(prod)}
                            title="Edit Master Product"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canUpdate &&
                          (prod.productStatus === 'Archived' ? (
                            <button
                              type="button"
                              onClick={() => handleArchiveStatus(prod, 'Active')}
                              title="Pulihkan ke Active"
                              className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleArchiveStatus(prod, 'Archived')}
                              title="Archive Produk"
                              className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50 cursor-pointer"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          ))}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(prod)}
                            title="Hapus jika belum dipakai transaksi"
                            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pageItems.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-xs text-slate-500">
                    Tidak ada produk yang sesuai filter pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>
              Menampilkan{' '}
              <strong>
                {filteredProducts.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredProducts.length)}
              </strong>{' '}
              dari <strong>{filteredProducts.length}</strong> produk
            </span>
            <select
              aria-label="Jumlah produk per halaman"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
            >
              {[10, 25, 50, 100].map((s) => (
                <option key={s} value={s}>
                  {s} / hal
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-semibold disabled:opacity-40 cursor-pointer"
            >
              Sebelumnya
            </button>
            <span className="px-2 font-medium">
              Hal. {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-semibold disabled:opacity-40 cursor-pointer"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>

      {/* Create / Edit Full Enterprise Product Modal */}
      {formMode && formValues && (
        <Modal
          judul={formMode === 'create' ? 'Tambah Master Product Baru' : `Edit Master Product — ${formValues.skuCode}`}
          keterangan="Tersinkronisasi otomatis ke Product Catalog, CMS Website, Quotation, Purchasing, dan Gudang CDAKB."
          onClose={() => {
            setFormMode(null);
            setFormValues(null);
          }}
        >
          <form onSubmit={handleSubmit} className="space-y-5 text-xs">
            {formErrors.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800 space-y-1">
                {formErrors.map((err) => (
                  <p key={err}>• {err}</p>
                ))}
              </div>
            )}
            {formWarnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900 space-y-1">
                {formWarnings.map((w) => (
                  <p key={w}>• {w}</p>
                ))}
              </div>
            )}

            {/* 1. Identitas & Klasifikasi */}
            <section className="space-y-3">
              <h4 className="font-bold uppercase tracking-wider text-blue-700">1. Identitas &amp; Klasifikasi Produk</h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>Product ID (Auto)</label>
                  <input
                    value={formValues.productIdCode}
                    onChange={(e) => setFormValues({ ...formValues, productIdCode: e.target.value })}
                    className={`${inputClass} font-mono font-bold`}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    Product Code / SKU <span className="text-rose-600">*</span>
                  </label>
                  <input
                    required
                    value={formValues.skuCode}
                    onChange={(e) => setFormValues({ ...formValues, skuCode: e.target.value })}
                    placeholder="Mis. ALK-RMD-001"
                    className={`${inputClass} font-mono font-bold`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Product Status</label>
                  <select
                    value={formValues.productStatus}
                    onChange={(e) => setFormValues({ ...formValues, productStatus: e.target.value as MasterRecordStatus })}
                    className={inputClass}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Discontinued">Discontinued</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className={labelClass}>
                    Product Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    required
                    value={formValues.productName}
                    onChange={(e) => setFormValues({ ...formValues, productName: e.target.value })}
                    placeholder="Nama resmi alat kesehatan sesuai NIE / Katalog"
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={labelClass}>Product Description &amp; Spesifikasi Teknis</label>
                  <textarea
                    rows={2}
                    value={formValues.productDescription}
                    onChange={(e) => setFormValues({ ...formValues, productDescription: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    Product Category <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={formValues.category}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className={inputClass}
                  >
                    {categoryOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Sub Category / Peruntukan</label>
                  <input
                    list="master-subcat-list"
                    value={formValues.subCategory}
                    onChange={(e) => setFormValues({ ...formValues, subCategory: e.target.value })}
                    className={inputClass}
                  />
                  <datalist id="master-subcat-list">
                    {subCategoryOptions.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className={labelClass}>Product Type</label>
                  <select
                    value={formValues.productType}
                    onChange={(e) => setFormValues({ ...formValues, productType: e.target.value })}
                    className={inputClass}
                  >
                    {typeOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Brand</label>
                  <input
                    list="master-brand-list"
                    value={formValues.brand}
                    onChange={(e) => setFormValues({ ...formValues, brand: e.target.value })}
                    className={inputClass}
                  />
                  <datalist id="master-brand-list">
                    {brandOptions.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className={labelClass}>Manufacturer</label>
                  <input
                    value={formValues.manufacturer}
                    onChange={(e) => setFormValues({ ...formValues, manufacturer: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Principal / Supplier</label>
                  <input
                    list="master-supplier-list"
                    value={formValues.supplierName}
                    onChange={(e) => setFormValues({ ...formValues, supplierName: e.target.value, principalName: e.target.value })}
                    className={inputClass}
                  />
                  <datalist id="master-supplier-list">
                    {[...principalOptions, ...supplierOptions].map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
              </div>
            </section>

            {/* 2. Regulasi Alkes Indonesia */}
            <section className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold uppercase tracking-wider text-blue-700">
                  2. Regulatory Compliance Alat Kesehatan Indonesia (NIE AKL/AKD &amp; KFA)
                </h4>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formValues.requiresNie}
                    onChange={(e) => setFormValues({ ...formValues, requiresNie: e.target.checked })}
                  />
                  Produk Wajib Izin Edar (NIE)
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>Jenis Registrasi</label>
                  <select
                    value={formValues.nieType}
                    onChange={(e) => setFormValues({ ...formValues, nieType: e.target.value as MasterProductFormValues['nieType'] })}
                    className={inputClass}
                  >
                    <option value="AKL">KEMENKES RI AKL (Impor)</option>
                    <option value="AKD">KEMENKES RI AKD (Dalam Negeri)</option>
                    <option value="PKRT">PKRT</option>
                    <option value="Non-Alkes / Tidak Wajib NIE">Non-Alkes / Tidak Wajib NIE</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>
                    Product Registration Number (NIE AKL / AKD) {formValues.requiresNie && <span className="text-rose-600">*</span>}
                  </label>
                  <input
                    value={formValues.registrationNumber}
                    onChange={(e) => setFormValues({ ...formValues, registrationNumber: e.target.value })}
                    placeholder="KEMENKES RI AKL / AKD ..."
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Registration Expiry Date</label>
                  <input
                    type="date"
                    value={formValues.registrationExpiryDate}
                    onChange={(e) => setFormValues({ ...formValues, registrationExpiryDate: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>KFA Code (SatuSehat)</label>
                  <input
                    value={formValues.kfaCode}
                    onChange={(e) => setFormValues({ ...formValues, kfaCode: e.target.value })}
                    placeholder="Kode KFA Kemenkes (jika relevan)"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Kelas Risiko &amp; Regulasi</label>
                  <select
                    value={formValues.riskClass}
                    onChange={(e) => setFormValues({ ...formValues, riskClass: e.target.value })}
                    className={inputClass}
                  >
                    <option value="">— Pilih Kelas Risiko —</option>
                    {KELAS_RISIKO_ALKES.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Pemilik Izin Edar</label>
                  <input
                    value={formValues.nieHolderName}
                    onChange={(e) => setFormValues({ ...formValues, nieHolderName: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>TKDN / PDN</label>
                  <input
                    value={formValues.tkdn}
                    onChange={(e) => setFormValues({ ...formValues, tkdn: e.target.value })}
                    placeholder="Mis. 42,50% / PDN"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Tautan e-Katalog LKPP</label>
                  <input
                    value={formValues.lkppUrl}
                    onChange={(e) => setFormValues({ ...formValues, lkppUrl: e.target.value })}
                    placeholder="https://e-katalog.lkpp.go.id/..."
                    className={inputClass}
                  />
                </div>
              </div>
            </section>

            {/* 3. UOM, Konversi, Kemasan & Barcode */}
            <section className="space-y-3 border-t border-slate-100 pt-4">
              <h4 className="font-bold uppercase tracking-wider text-blue-700">
                3. Satuan (UOM), Konversi, Kemasan &amp; Barcode Unik
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>Barcode (GS1 / EAN / UDI)</label>
                  <input
                    value={formValues.barcode}
                    onChange={(e) => setFormValues({ ...formValues, barcode: e.target.value })}
                    placeholder="Unik per SKU"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    Base Unit <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={formValues.baseUnit}
                    onChange={(e) => setFormValues({ ...formValues, baseUnit: e.target.value })}
                    className={inputClass}
                  >
                    {uomOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Purchase Unit</label>
                  <select
                    value={formValues.purchaseUnit}
                    onChange={(e) => setFormValues({ ...formValues, purchaseUnit: e.target.value })}
                    className={inputClass}
                  >
                    {uomOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Sales Unit</label>
                  <select
                    value={formValues.salesUnit}
                    onChange={(e) => setFormValues({ ...formValues, salesUnit: e.target.value })}
                    className={inputClass}
                  >
                    {uomOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Conversion Ratio</label>
                  <input
                    type="number"
                    min={0.0001}
                    step="any"
                    value={formValues.conversionRatio}
                    onChange={(e) => setFormValues({ ...formValues, conversionRatio: Number(e.target.value) || 1 })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Packaging</label>
                  <input
                    value={formValues.packaging}
                    onChange={(e) => setFormValues({ ...formValues, packaging: e.target.value })}
                    placeholder="Mis. Box @ 50 Pcs"
                    className={inputClass}
                  />
                </div>
              </div>
            </section>

            {/* 4. Stok, Harga, Pajak & Kontrol Penyimpanan CDAKB */}
            <section className="space-y-3 border-t border-slate-100 pt-4">
              <h4 className="font-bold uppercase tracking-wider text-blue-700">
                4. Parameter Stok, Harga, Pajak &amp; Traceability CDAKB
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>Minimum Stock</label>
                  <input
                    type="number"
                    min={0}
                    value={formValues.minimumStock}
                    onChange={(e) => setFormValues({ ...formValues, minimumStock: Number(e.target.value) || 0 })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Maximum Stock</label>
                  <input
                    type="number"
                    min={0}
                    value={formValues.maximumStock}
                    onChange={(e) => setFormValues({ ...formValues, maximumStock: Number(e.target.value) || 0 })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Reorder Point (ROP)</label>
                  <input
                    type="number"
                    min={0}
                    value={formValues.reorderPoint}
                    onChange={(e) => setFormValues({ ...formValues, reorderPoint: Number(e.target.value) || 0 })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Standard Cost (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={formValues.standardCost}
                    onChange={(e) => setFormValues({ ...formValues, standardCost: Number(e.target.value) || 0 })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Selling Price / Harga Katalog (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={formValues.sellingPrice}
                    onChange={(e) => setFormValues({ ...formValues, sellingPrice: Number(e.target.value) || 0 })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Tax Category</label>
                  <select
                    value={formValues.taxCategory}
                    onChange={(e) => setFormValues({ ...formValues, taxCategory: e.target.value })}
                    className={inputClass}
                  >
                    {taxOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formValues.batchTracking}
                    onChange={(e) => setFormValues({ ...formValues, batchTracking: e.target.checked })}
                  />
                  Batch Tracking (Yes/No)
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formValues.expiryTracking}
                    onChange={(e) => setFormValues({ ...formValues, expiryTracking: e.target.checked })}
                  />
                  Expiry Tracking / FEFO (Yes/No)
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formValues.serialNumberTracking}
                    onChange={(e) => setFormValues({ ...formValues, serialNumberTracking: e.target.checked })}
                  />
                  Serial Number Tracking (Yes/No)
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Temperature Storage Requirement</label>
                  <select
                    value={formValues.temperatureRequirement}
                    onChange={(e) => setFormValues({ ...formValues, temperatureRequirement: e.target.value })}
                    className={inputClass}
                  >
                    {SUHU_SIMPAN_CDAKB.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Storage Condition</label>
                  <input
                    value={formValues.storageCondition}
                    onChange={(e) => setFormValues({ ...formValues, storageCondition: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
            </section>

            {/* 5. Media, Dokumen & Integrasi CMS Website */}
            <section className="space-y-3 border-t border-slate-100 pt-4">
              <h4 className="font-bold uppercase tracking-wider text-blue-700">
                5. Product Image, Datasheet, Certificate &amp; CMS Website Sync
              </h4>
              <MedanGambarBanyak
                nilai={formValues.galleryImageUrls}
                onChange={(urls) =>
                  setFormValues({
                    ...formValues,
                    galleryImageUrls: urls,
                    productImageUrl: urls[0] || ''
                  })
                }
                petunjuk="Foto pertama menjadi foto utama produk di Master Product & Katalog Website Publik."
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Product Datasheet / Brochure URL</label>
                  <input
                    value={formValues.datasheetUrl}
                    onChange={(e) => setFormValues({ ...formValues, datasheetUrl: e.target.value })}
                    placeholder="https://..."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Product Certificate (CoA / ISO / NIE PDF) URL</label>
                  <input
                    value={formValues.certificateUrl}
                    onChange={(e) => setFormValues({ ...formValues, certificateUrl: e.target.value })}
                    placeholder="https://..."
                    className={inputClass}
                  />
                </div>
              </div>

              {canManageWebsite && (
                <label className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3 font-semibold text-blue-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(formValues.cmsVisible) && formValues.productStatus === 'Active'}
                    disabled={formValues.productStatus !== 'Active'}
                    onChange={(e) => setFormValues({ ...formValues, cmsVisible: e.target.checked })}
                  />
                  <span>
                    Aktifkan penayangan produk ini pada Draf Katalog CMS Website (pengaturan harga e-commerce &amp; publikasi final tetap terjaga di modul Website CMS)
                  </span>
                </label>
              )}
            </section>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => {
                  setFormMode(null);
                  setFormValues(null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Check className="h-4 w-4" /> Simpan &amp; Sinkronkan Katalog
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Detail 360° Product Dossier Modal */}
      {detailProduct && (
        <Modal
          judul={`${detailProduct.skuCode} — ${detailProduct.productName}`}
          keterangan={`Product ID: ${detailProduct.productIdCode} · Kategori: ${detailProduct.category}`}
          onClose={() => setDetailProduct(null)}
        >
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-2xs font-bold text-white">
                  {detailProduct.productStatus}
                </span>
                <span className="rounded-full border border-blue-200 bg-white px-2.5 py-0.5 text-2xs font-semibold text-blue-700">
                  {detailProduct.approvalStatus}
                </span>
                {detailProduct.publishedOnWebsite && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-2xs font-bold text-emerald-800">
                    <Globe className="h-3 w-3" /> Tayang di Website Publik
                  </span>
                )}
              </div>
              {canUpdate && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailProduct;
                    setDetailProduct(null);
                    openEdit(target);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit Produk
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {[
                ['Manufacturer / Brand', `${detailProduct.manufacturer || '-'} (${detailProduct.brand || '-'})`],
                ['Principal / Supplier', detailProduct.supplierName || '-'],
                ['NIE (AKL/AKD)', detailProduct.registrationNumber || 'Belum diisi'],
                ['NIE Expiry Date', detailProduct.registrationExpiryDate || '-'],
                ['KFA Code', detailProduct.kfaCode || '-'],
                ['Barcode', detailProduct.barcode || '-'],
                ['UOM (Base / Buy / Sell)', `${detailProduct.baseUnit} / ${detailProduct.purchaseUnit} / ${detailProduct.salesUnit}`],
                ['Min / Max / ROP Stock', `${detailProduct.minimumStock} / ${detailProduct.maximumStock} / ${detailProduct.reorderPoint}`],
                ['Selling Price', detailProduct.sellingPrice > 0 ? formatRupiahDisplay(detailProduct.sellingPrice) : detailProduct.displayPrice],
                ['Standard Cost', formatRupiahDisplay(detailProduct.standardCost)],
                ['Storage Temperature', detailProduct.temperatureRequirement],
                ['Traceability Controls', [detailProduct.batchTracking && 'Batch', detailProduct.expiryTracking && 'Expiry FEFO', detailProduct.serialNumberTracking && 'Serial'].filter(Boolean).join(', ') || 'None']
              ].map(([lbl, val]) => (
                <div key={lbl} className="rounded-lg border border-slate-100 bg-white p-2.5">
                  <p className="text-2xs font-semibold text-slate-400">{lbl}</p>
                  <p className="mt-0.5 font-semibold text-slate-900 break-words">{val}</p>
                </div>
              ))}
            </div>

            {detailProduct.usedInTransactions && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <p className="font-bold">Proteksi Referential Integrity Aktif:</p>
                <p className="mt-0.5">
                  Produk ini terhubung pada: <strong>{detailProduct.transactionRefs.join(', ')}</strong>. Penghapusan permanen dikunci otomatis; gunakan status <em>Inactive</em> atau <em>Archived</em> bila produk tidak lagi diedarkan.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
              <div>
                <p className="text-2xs font-semibold text-slate-400">Created By / Date</p>
                <p className="font-semibold text-slate-800">{detailProduct.createdBy}</p>
                <p className="font-mono text-2xs text-slate-500">{detailProduct.createdAt.slice(0, 16).replace('T', ' ')}</p>
              </div>
              <div>
                <p className="text-2xs font-semibold text-slate-400">Modified By / Date</p>
                <p className="font-semibold text-slate-800">{detailProduct.modifiedBy || '—'}</p>
                <p className="font-mono text-2xs text-slate-500">
                  {detailProduct.modifiedAt ? detailProduct.modifiedAt.slice(0, 16).replace('T', ' ') : '—'}
                </p>
              </div>
              <div>
                <p className="text-2xs font-semibold text-slate-400">Approved By / Date</p>
                <p className="font-semibold text-slate-800">{detailProduct.approvedBy || '—'}</p>
                <p className="font-mono text-2xs text-slate-500">
                  {detailProduct.approvedAt ? detailProduct.approvedAt.slice(0, 16).replace('T', ' ') : '—'}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-900">Product Change History ({detailLogs.length})</h4>
              <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                {detailLogs.map((l) => (
                  <div key={l.id} className="p-2.5 text-2xs">
                    <div className="flex justify-between font-semibold text-slate-800">
                      <span>{l.action} · {l.actorName}</span>
                      <span className="font-mono text-slate-400">{l.timestamp.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    {l.changes.length > 0 && (
                      <p className="mt-0.5 text-slate-600">
                        {l.changes.map((c) => `${c.label}: ${c.oldValue} → ${c.newValue}`).join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
                {detailLogs.length === 0 && (
                  <p className="p-3 text-center text-2xs text-slate-400">Belum ada perubahan manual pada SKU ini.</p>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Import Modal */}
      {importOpen && (
        <Modal
          judul="Import Excel / CSV — Master Product"
          keterangan="Seluruh produk yang diimpor divalidasi keunikan SKU & Barcode lalu otomatis disinkronkan ke Product Catalog & CMS Website."
          onClose={() => setImportOpen(false)}
        >
          <div className="space-y-4 text-xs">
            <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-blue-900">
              Unduh template CSV/Excel di bawah, isi daftar SKU baru (nama produk, kategori, satuan dasar, NIE, barcode, dan harga jual), lalu unggah kembali.
              {' '}Format: {EXCEL_FORMAT_LABEL}, .csv, .tsv, .txt. Maksimal 10 MB; sheet pertama dibaca, macro tidak dijalankan.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-300 bg-white px-3.5 py-2 font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Download Template (.csv)
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept={SPREADSHEET_FILE_ACCEPT}
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" /> Pilih File Excel / CSV
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
