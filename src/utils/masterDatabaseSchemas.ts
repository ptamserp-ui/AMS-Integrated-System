import type {
  GenericMasterRecord,
  MasterGroupId,
  MasterSubmenuDefinition,
  MasterSubmenuId
} from '../types/masterDatabase';

export const CUSTOMER_CATEGORIES_ALKES = [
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
] as const;

export const REGULASI_KATEGORI_ALKES = [
  'Elektromedik Radiasi',
  'Elektromedik Non Radiasi',
  'Non Elektromedik Steril',
  'Non Elektromedik Non Steril',
  'Diagnostik In Vitro',
  'PKRT / Non-Alkes Pendukung'
] as const;

export const KELAS_RISIKO_ALKES = [
  'Kelas A',
  'Kelas B',
  'Kelas C',
  'Kelas D',
  'Non-Alkes'
] as const;

export const SUHU_SIMPAN_CDAKB = [
  'Cold Chain (2°C - 8°C)',
  'Ruang Sejuk AC (15°C - 25°C)',
  'Suhu Kamar (< 30°C)',
  'Freezer (-20°C s/d -10°C)'
] as const;

export const MASTER_GROUPS: ReadonlyArray<{
  id: MasterGroupId;
  label: string;
  shortLabel: string;
  badge?: string;
}> = [
  { id: 'overview', label: 'Overview & Analytics', shortLabel: 'Dashboard' },
  { id: 'master-product', label: 'A. Master Product', shortLabel: 'Product', badge: '15 Sub' },
  { id: 'master-supplier', label: 'B. Master Principal / Supplier', shortLabel: 'Supplier', badge: '9 Sub' },
  { id: 'master-customer', label: 'C. Master Customer', shortLabel: 'Customer', badge: '11 Sub' },
  { id: 'master-documents', label: 'D. Master Documents', shortLabel: 'Documents', badge: 'CDAKB' },
  { id: 'master-governance', label: 'E. Warehouse, Governance & ERD', shortLabel: 'Governance' }
];

export const MASTER_SUBMENU_DEFINITIONS: readonly MasterSubmenuDefinition[] = [
  // ==================== A. MASTER PRODUCT (15) ====================
  {
    id: 'product-master',
    groupId: 'master-product',
    numberLabel: 'A.1',
    label: 'Product Master',
    shortLabel: 'Product Master',
    description: 'Data induk produk alat kesehatan & SKU yang terintegrasi langsung dengan Product Catalog, CMS Website, Quotation, Purchasing, dan Gudang CDAKB.',
    dbTableName: 'master_db.mst_products',
    apiEndpoint: '/api/sync/keys/product_catalog',
    defaultPrefix: 'PRD',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Product ID',
    nameFieldLabel: 'Product Name',
    fields: []
  },
  {
    id: 'product-category',
    groupId: 'master-product',
    numberLabel: 'A.2',
    label: 'Product Category',
    shortLabel: 'Category',
    description: 'Klasifikasi kategori produk alkes beserta kebijakan kewajiban NIE AKL/AKD, pelacakan batch, kedaluwarsa, dan serial number.',
    dbTableName: 'master_db.mst_product_categories',
    apiEndpoint: '/api/master/product-categories',
    defaultPrefix: 'PCAT',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Category Code',
    nameFieldLabel: 'Category Name',
    fields: [
      { key: 'regulatoryGroup', label: 'Klasifikasi Regulasi Kemenkes', type: 'select', required: true, options: [...REGULASI_KATEGORI_ALKES], section: 'Regulasi Alkes', showInTable: true },
      { key: 'defaultRiskClass', label: 'Kelas Risiko Default', type: 'select', required: true, options: [...KELAS_RISIKO_ALKES], section: 'Regulasi Alkes', showInTable: true },
      { key: 'requiresNie', label: 'Wajib Izin Edar (NIE AKL/AKD)', type: 'boolean', section: 'Regulasi Alkes', showInTable: true },
      { key: 'defaultBatchTracking', label: 'Default Batch Tracking', type: 'boolean', section: 'Kontrol Gudang', showInTable: true },
      { key: 'defaultExpiryTracking', label: 'Default Expiry Tracking (FEFO)', type: 'boolean', section: 'Kontrol Gudang', showInTable: false },
      { key: 'defaultSerialTracking', label: 'Default Serial Number Tracking', type: 'boolean', section: 'Kontrol Gudang', showInTable: false },
      { key: 'description', label: 'Deskripsi & Cakupan Klinis', type: 'textarea', section: 'Informasi Umum', showInTable: false }
    ]
  },
  {
    id: 'product-sub-category',
    groupId: 'master-product',
    numberLabel: 'A.3',
    label: 'Product Sub Category',
    shortLabel: 'Sub Category',
    description: 'Sub-kategori produk per spesialisasi medis dan instalasi rumah sakit (ICU, UGD, Bedah, Radiologi, Laboratorium).',
    dbTableName: 'master_db.mst_product_sub_categories',
    apiEndpoint: '/api/master/product-sub-categories',
    defaultPrefix: 'PSUB',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Sub Category Code',
    nameFieldLabel: 'Sub Category Name',
    fields: [
      { key: 'parentCategory', label: 'Parent Category', type: 'select', required: true, optionsFromSubmenu: 'product-category', options: ['BMHP', 'Instrumen', 'Alat', 'General', 'Laboratory', 'X-Ray System'], section: 'Relasi Kategori', showInTable: true },
      { key: 'clinicalDepartment', label: 'Instalasi / Departemen Klinis', type: 'select', options: ['UGD & Triase', 'ICU / NICU', 'OK / Bedah Sentral', 'Radiologi', 'Laboratorium Klinik', 'Rawat Inap / Umum', 'CSSD & Sterilisasi'], section: 'Relasi Kategori', showInTable: true },
      { key: 'description', label: 'Keterangan Teknis', type: 'textarea', section: 'Informasi Umum', showInTable: true }
    ]
  },
  {
    id: 'product-brand',
    groupId: 'master-product',
    numberLabel: 'A.4',
    label: 'Product Brand',
    shortLabel: 'Brand',
    description: 'Daftar merek dagang produk alkes (merek prinsipal global maupun private brand resmi perusahaan).',
    dbTableName: 'master_db.mst_product_brands',
    apiEndpoint: '/api/master/product-brands',
    defaultPrefix: 'BRND',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Brand Code',
    nameFieldLabel: 'Brand Name',
    fields: [
      { key: 'manufacturerName', label: 'Manufacturer / Pabrikan', type: 'text', required: true, section: 'Identitas Merek', showInTable: true },
      { key: 'originCountry', label: 'Negara Asal', type: 'text', required: true, placeholder: 'Indonesia, Jerman, Korea Selatan...', section: 'Identitas Merek', showInTable: true },
      { key: 'principalName', label: 'Principal Pemegang Merek', type: 'select', optionsFromSubmenu: 'principal-master', options: ['PT Anugrahmitra Selaras (Remedi)', 'Dongmun Co., Ltd.', 'Avner Medical', 'Scientz Biotechnology'], section: 'Identitas Merek', showInTable: true },
      { key: 'isOwnBrand', label: 'Private / Own Brand (OEM/OBL)', type: 'boolean', section: 'Identitas Merek', showInTable: true },
      { key: 'logoUrl', label: 'URL Logo Brand', type: 'url', placeholder: '/brand/remedi-brand.jpg', section: 'Media', showInTable: false }
    ]
  },
  {
    id: 'product-type',
    groupId: 'master-product',
    numberLabel: 'A.5',
    label: 'Product Type',
    shortLabel: 'Product Type',
    description: 'Tipe operasional barang untuk pemisahan alur inventaris Dual-Track (BMHP FEFO vs Unit Elektromedik Berserial).',
    dbTableName: 'master_db.mst_product_types',
    apiEndpoint: '/api/master/product-types',
    defaultPrefix: 'PTYP',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Type Code',
    nameFieldLabel: 'Product Type Name',
    fields: [
      { key: 'inventoryTrack', label: 'Jalur Inventaris Gudang', type: 'select', required: true, options: ['Track A — Habis Pakai (Batch & FEFO)', 'Track B — Alat Berat / Elektromedik (Serial & Kalibrasi)'], section: 'Klasifikasi Operasional', showInTable: true },
      { key: 'requiresNie', label: 'Wajib Registrasi NIE', type: 'boolean', section: 'Kepatuhan Regulasi', showInTable: true },
      { key: 'requiresCalibration', label: 'Wajib Uji Fungsi & Kalibrasi Berkala', type: 'boolean', section: 'Purna Jual', showInTable: true },
      { key: 'description', label: 'Catatan Penanganan', type: 'textarea', section: 'Klasifikasi Operasional', showInTable: false }
    ]
  },
  {
    id: 'product-specification',
    groupId: 'master-product',
    numberLabel: 'A.6',
    label: 'Product Specification',
    shortLabel: 'Specification',
    description: 'Parameter spesifikasi teknis terstruktur per produk untuk lembar teknis tender LKPP, brosur, dan inspeksi QC.',
    dbTableName: 'master_db.mst_product_specifications',
    apiEndpoint: '/api/master/product-specifications',
    defaultPrefix: 'SPEC',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Spec Code',
    nameFieldLabel: 'Parameter Name',
    fields: [
      { key: 'productSku', label: 'Product SKU / Nama Produk', type: 'text', required: true, placeholder: 'Mis. REF-DH-V6-001 — Surgical Mask', section: 'Produk Terkait', showInTable: true },
      { key: 'parameterValue', label: 'Nilai Spesifikasi', type: 'text', required: true, placeholder: 'Mis. BFE >= 99%, 3-Ply Hydrophilic', section: 'Detail Parameter', showInTable: true },
      { key: 'unitLabel', label: 'Satuan Teknis', type: 'text', placeholder: 'mm, mAs, %, °C, kV', section: 'Detail Parameter', showInTable: true },
      { key: 'standardRef', label: 'Standar Acuan Uji', type: 'text', placeholder: 'ISO 13485 / IEC 60601 / EN 14683', section: 'Detail Parameter', showInTable: true }
    ]
  },
  {
    id: 'product-uom',
    groupId: 'master-product',
    numberLabel: 'A.7',
    label: 'Product Unit of Measure (UOM)',
    shortLabel: 'UOM',
    description: 'Satuan ukur dasar, pembelian, dan penjualan produk alat kesehatan.',
    dbTableName: 'master_db.mst_uoms',
    apiEndpoint: '/api/master/uoms',
    defaultPrefix: 'UOM',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'UOM Code',
    nameFieldLabel: 'UOM Name',
    fields: [
      { key: 'uomType', label: 'Kelompok Satuan', type: 'select', required: true, options: ['Quantity', 'Packaging', 'Set / Kit', 'Volume', 'Weight'], section: 'Definisi Satuan', showInTable: true },
      { key: 'decimalPrecision', label: 'Presisi Desimal', type: 'number', required: true, placeholder: '0', section: 'Definisi Satuan', showInTable: true },
      { key: 'lkppStandardCode', label: 'Padanan Satuan e-Katalog LKPP', type: 'text', placeholder: 'Unit / Box / Pcs / Set', section: 'Definisi Satuan', showInTable: true }
    ]
  },
  {
    id: 'product-conversion',
    groupId: 'master-product',
    numberLabel: 'A.8',
    label: 'Product Conversion',
    shortLabel: 'Conversion',
    description: 'Rasio konversi antar satuan (mis. 1 Master Carton = 20 Box = 1.000 Pcs) untuk penerimaan PO dan pengeluaran penjualan.',
    dbTableName: 'master_db.mst_product_uom_conversions',
    apiEndpoint: '/api/master/product-conversions',
    defaultPrefix: 'CONV',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Conversion Code',
    nameFieldLabel: 'Judul Konversi Produk',
    fields: [
      { key: 'productSku', label: 'Product SKU', type: 'text', required: true, placeholder: 'SKU Produk', section: 'Relasi Produk', showInTable: true },
      { key: 'fromUom', label: 'Dari Satuan (Besar)', type: 'select', required: true, optionsFromSubmenu: 'product-uom', options: ['Carton', 'Box', 'Pack', 'Set', 'Unit'], section: 'Rumus Konversi', showInTable: true },
      { key: 'toUom', label: 'Ke Satuan Dasar (Kecil)', type: 'select', required: true, optionsFromSubmenu: 'product-uom', options: ['Box', 'Pack', 'Pcs', 'Unit', 'Vial'], section: 'Rumus Konversi', showInTable: true },
      { key: 'conversionFactor', label: 'Faktor Rasio Konversi', type: 'number', required: true, placeholder: '50', section: 'Rumus Konversi', showInTable: true },
      { key: 'appliesTo', label: 'Berlaku Untuk', type: 'select', options: ['Purchase & Sales', 'Purchase Only', 'Sales Only'], section: 'Rumus Konversi', showInTable: false }
    ]
  },
  {
    id: 'product-barcode',
    groupId: 'master-product',
    numberLabel: 'A.9',
    label: 'Product Barcode',
    shortLabel: 'Barcode',
    description: 'Registri barcode unik produk (GS1-128 / UDI-DI, EAN-13, QR Internal) untuk pemindaian inbound, picking FEFO, dan stock opname.',
    dbTableName: 'master_db.mst_product_barcodes',
    apiEndpoint: '/api/master/product-barcodes',
    defaultPrefix: 'BCOD',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Registry Code',
    nameFieldLabel: 'Nilai Barcode / GTIN / UDI',
    fields: [
      { key: 'productSku', label: 'Product SKU', type: 'text', required: true, section: 'Penautan SKU', showInTable: true },
      { key: 'barcodeType', label: 'Standar Barcode', type: 'select', required: true, options: ['GS1-128 / UDI', 'EAN-13', 'Code-128', 'HIBCC', 'QR Internal'], section: 'Penautan SKU', showInTable: true },
      { key: 'uomCode', label: 'Level Satuan Kemasan', type: 'select', optionsFromSubmenu: 'product-uom', options: ['Unit', 'Box', 'Pack', 'Carton', 'Pcs'], section: 'Penautan SKU', showInTable: true },
      { key: 'isPrimary', label: 'Barcode Utama SKU', type: 'boolean', section: 'Penautan SKU', showInTable: true }
    ]
  },
  {
    id: 'product-packaging',
    groupId: 'master-product',
    numberLabel: 'A.10',
    label: 'Product Packaging',
    shortLabel: 'Packaging',
    description: 'Spesifikasi hierarki kemasan (Primary, Inner Box, Master Carton), dimensi volumetrik, berat kotor, dan penanda kemasan steril.',
    dbTableName: 'master_db.mst_product_packagings',
    apiEndpoint: '/api/master/product-packagings',
    defaultPrefix: 'PKG',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Packaging Code',
    nameFieldLabel: 'Deskripsi Kemasan',
    fields: [
      { key: 'productSku', label: 'Product SKU', type: 'text', required: true, section: 'Identitas Kemasan', showInTable: true },
      { key: 'packagingLevel', label: 'Hierarki Kemasan', type: 'select', required: true, options: ['Primary', 'Secondary / Inner Box', 'Master Carton', 'Wooden Crate / Pallet'], section: 'Identitas Kemasan', showInTable: true },
      { key: 'qtyPerPack', label: 'Isi per Kemasan', type: 'number', required: true, section: 'Ukuran & Berat', showInTable: true },
      { key: 'dimensionsCm', label: 'Dimensi P × L × T (cm)', type: 'text', placeholder: '40 x 30 x 25 cm', section: 'Ukuran & Berat', showInTable: true },
      { key: 'grossWeightGram', label: 'Berat Kotor (gram)', type: 'number', placeholder: '1200', section: 'Ukuran & Berat', showInTable: true },
      { key: 'sterileBarrier', label: 'Kemasan Sterile Barrier', type: 'boolean', section: 'Kepatuhan Mutu', showInTable: false }
    ]
  },
  {
    id: 'product-batch-config',
    groupId: 'master-product',
    numberLabel: 'A.11',
    label: 'Product Batch / Lot Configuration',
    shortLabel: 'Batch / Lot Config',
    description: 'Aturan pengendalian nomor batch/lot pada penerimaan barang (GRN), pengeluaran Surat Jalan (DO), dan kewajiban Certificate of Analysis (CoA).',
    dbTableName: 'master_db.mst_product_batch_configs',
    apiEndpoint: '/api/master/product-batch-configs',
    defaultPrefix: 'BCH',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Config Code',
    nameFieldLabel: 'Nama Aturan Batch / Produk',
    fields: [
      { key: 'productSku', label: 'Product SKU / Kategori Berlaku', type: 'text', required: true, section: 'Target Produk', showInTable: true },
      { key: 'batchFormatPattern', label: 'Pola Format Nomor Batch/Lot', type: 'text', placeholder: 'LOT-YYYYMM-XXXX', section: 'Aturan Batch', showInTable: true },
      { key: 'mandatoryOnGrn', label: 'Wajib Input Batch saat Inbound (GRN)', type: 'boolean', section: 'Aturan Batch', showInTable: true },
      { key: 'mandatoryOnDo', label: 'Wajib Catat Batch saat Outbound (DO)', type: 'boolean', section: 'Aturan Batch', showInTable: true },
      { key: 'coaRequired', label: 'Wajib Lampiran CoA per Batch', type: 'boolean', section: 'Kepatuhan QC', showInTable: true }
    ]
  },
  {
    id: 'product-expiry-config',
    groupId: 'master-product',
    numberLabel: 'A.12',
    label: 'Product Expiry Configuration',
    shortLabel: 'Expiry Config',
    description: 'Kebijakan FEFO, batas minimal sisa umur simpan saat penerimaan dari prinsipal maupun pengiriman ke fasyankes, serta kunci otomatis pra-ED.',
    dbTableName: 'master_db.mst_product_expiry_configs',
    apiEndpoint: '/api/master/product-expiry-configs',
    defaultPrefix: 'EXP',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Expiry Rule Code',
    nameFieldLabel: 'Nama Kebijakan Kedaluwarsa',
    fields: [
      { key: 'productSku', label: 'Product SKU / Kelompok Produk', type: 'text', required: true, section: 'Lingkup Produk', showInTable: true },
      { key: 'allocationMethod', label: 'Metode Alokasi Stok', type: 'select', required: true, options: ['FEFO (First Expired First Out)', 'FIFO (First In First Out)', 'Non-Expiry (Unit/Sparepart)'], section: 'Parameter FEFO', showInTable: true },
      { key: 'minMonthsInbound', label: 'Min. Sisa ED saat Terima (Bulan)', type: 'number', required: true, placeholder: '12', section: 'Parameter FEFO', showInTable: true },
      { key: 'minMonthsOutbound', label: 'Min. Sisa ED saat Kirim RS (Bulan)', type: 'number', required: true, placeholder: '6', section: 'Parameter FEFO', showInTable: true },
      { key: 'autoLockDaysBeforeEd', label: 'Auto-Lock Karantina Sebelum ED (Hari)', type: 'number', required: true, placeholder: '30', section: 'Parameter FEFO', showInTable: true }
    ]
  },
  {
    id: 'product-serial-config',
    groupId: 'master-product',
    numberLabel: 'A.13',
    label: 'Product Serial Number Configuration',
    shortLabel: 'Serial Config',
    description: 'Pengaturan pencatatan nomor seri unit elektromedik, masa garansi purna jual, jadwal kalibrasi berkala, dan kewajiban BAST uji fungsi.',
    dbTableName: 'master_db.mst_product_serial_configs',
    apiEndpoint: '/api/master/product-serial-configs',
    defaultPrefix: 'SER',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Serial Rule Code',
    nameFieldLabel: 'Nama Konfigurasi Serial Unit',
    fields: [
      { key: 'productSku', label: 'Product SKU Elektromedik', type: 'text', required: true, section: 'Target Unit', showInTable: true },
      { key: 'captureStage', label: 'Titik Tangkap Serial Number', type: 'select', required: true, options: ['Inbound GRN & Outbound DO', 'Outbound DO & Instalasi', 'Saat Perakitan Manufaktur CPAKB'], section: 'Siklus Hidup Unit', showInTable: true },
      { key: 'warrantyMonths', label: 'Masa Garansi Resmi (Bulan)', type: 'number', required: true, placeholder: '12', section: 'Purna Jual & Kalibrasi', showInTable: true },
      { key: 'calibrationMonths', label: 'Interval Kalibrasi Wajib (Bulan)', type: 'number', required: true, placeholder: '12', section: 'Purna Jual & Kalibrasi', showInTable: true },
      { key: 'requiresBast', label: 'Wajib BAST Instalasi & Uji Fungsi Teknisi Ber-STR', type: 'boolean', section: 'Purna Jual & Kalibrasi', showInTable: true }
    ]
  },
  {
    id: 'product-tax-category',
    groupId: 'master-product',
    numberLabel: 'A.14',
    label: 'Product Tax Category',
    shortLabel: 'Tax Category',
    description: 'Skema perpajakan produk alkes di Indonesia (PPN 11%, Fasilitas Dibebaskan PPN Alkes Tertentu, dan pemungutan Bendahara Pemerintah).',
    dbTableName: 'master_db.mst_tax_categories',
    apiEndpoint: '/api/master/product-tax-categories',
    defaultPrefix: 'TAX',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Tax Code',
    nameFieldLabel: 'Nama Kategori Pajak',
    fields: [
      { key: 'vatRatePct', label: 'Tarif PPN Efektif (%)', type: 'number', required: true, placeholder: '11', section: 'Tarif Pajak', showInTable: true },
      { key: 'pph22RatePct', label: 'PPh Pasal 22 Bendahara / Alkes (%)', type: 'number', placeholder: '1.5', section: 'Tarif Pajak', showInTable: true },
      { key: 'efakturPrefix', label: 'Kode Transaksi e-Faktur Default', type: 'select', required: true, options: ['010 — Penyerahan Umum PKP', '020 — Pemungut Bendahara Pemerintah', '030 — Pemungut BUMN', '070 — PPN Tidak Dipungut', '080 — Dibebaskan PPN'], section: 'Tarif Pajak', showInTable: true },
      { key: 'regulationRef', label: 'Dasar Regulasi Pajak', type: 'text', placeholder: 'UU HPP / PMK Alkes', section: 'Dasar Hukum', showInTable: false }
    ]
  },
  {
    id: 'product-status',
    groupId: 'master-product',
    numberLabel: 'A.15',
    label: 'Product Status',
    shortLabel: 'Product Status',
    description: 'Definisi status siklus hidup master produk beserta kontrol otomatis izin pembelian PO, penjualan SO, dan penayangan website.',
    dbTableName: 'master_db.mst_product_statuses',
    apiEndpoint: '/api/master/product-statuses',
    defaultPrefix: 'PSTS',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Status Code',
    nameFieldLabel: 'Nama Status Produk',
    fields: [
      { key: 'allowPurchase', label: 'Izinkan Pembuatan PO', type: 'boolean', section: 'Gerbang Transaksi', showInTable: true },
      { key: 'allowSales', label: 'Izinkan Quotation & Sales Order', type: 'boolean', section: 'Gerbang Transaksi', showInTable: true },
      { key: 'allowWebsiteDisplay', label: 'Izinkan Tayang di Website', type: 'boolean', section: 'Gerbang Transaksi', showInTable: true },
      { key: 'description', label: 'Keterangan Kebijakan Status', type: 'textarea', section: 'Gerbang Transaksi', showInTable: false }
    ]
  },

  // ==================== B. MASTER PRINCIPAL / SUPPLIER (9) ====================
  {
    id: 'principal-master',
    groupId: 'master-supplier',
    numberLabel: 'B.1',
    label: 'Principal Master',
    shortLabel: 'Principal Master',
    description: 'Data induk pabrikan (Manufacturer), pemilik izin edar, dan prinsipal resmi pemegang Letter of Authorization (LoA) distribusi alkes.',
    dbTableName: 'master_db.mst_principals',
    apiEndpoint: '/api/master/principals',
    defaultPrefix: 'PRN',
    requiresApprovalByDefault: true,
    codeFieldLabel: 'Principal Code',
    nameFieldLabel: 'Principal / Manufacturer Name',
    fields: [
      { key: 'principalType', label: 'Tipe Prinsipal', type: 'select', required: true, options: ['Global Manufacturer (Impor AKL)', 'Domestic Manufacturer CPAKB (AKD)', 'Pemilik Izin Edar Nasional', 'Exclusive Brand Principal'], section: 'Identitas Prinsipal', showInTable: true },
      { key: 'originCountry', label: 'Negara Asal', type: 'text', required: true, placeholder: 'Indonesia, Korea Selatan, Tiongkok, Jerman...', section: 'Identitas Prinsipal', showInTable: true },
      { key: 'isoCertNo', label: 'No. Sertifikat ISO 13485 / CPAKB', type: 'text', required: true, section: 'Legalitas & Mutu', showInTable: true },
      { key: 'loaNumber', label: 'Nomor Letter of Authorization (LoA)', type: 'text', section: 'Legalitas & Mutu', showInTable: false },
      { key: 'loaExpiryDate', label: 'Masa Berlaku LoA', type: 'date', section: 'Legalitas & Mutu', showInTable: true },
      { key: 'contactPerson', label: 'PIC Regulatory / Export Manager', type: 'text', section: 'Kontak', showInTable: false },
      { key: 'email', label: 'Email Resmi', type: 'email', section: 'Kontak', showInTable: true },
      { key: 'website', label: 'Website Prinsipal', type: 'url', section: 'Kontak', showInTable: false }
    ]
  },
  {
    id: 'supplier-master',
    groupId: 'master-supplier',
    numberLabel: 'B.2',
    label: 'Supplier Master',
    shortLabel: 'Supplier Master',
    description: 'Master pemasok terkualifikasi lengkap dengan NPWP, NIB, SDAK, Sertifikat CDAKB, rekening bank, limit kredit pembelian, dan masa kontrak.',
    dbTableName: 'master_db.mst_suppliers',
    apiEndpoint: '/api/master/suppliers',
    defaultPrefix: 'SUP',
    requiresApprovalByDefault: true,
    codeFieldLabel: 'Supplier Code',
    nameFieldLabel: 'Supplier Name',
    fields: [
      { key: 'supplierType', label: 'Supplier Type', type: 'select', required: true, optionsFromSubmenu: 'supplier-category', options: ['Prinsipal Resmi Luar Negeri', 'Pabrikan Dalam Negeri (CPAKB)', 'Distributor Alkes Resmi (SDAK)', 'Vendor Bahan Baku & Kemasan', 'Vendor Jasa Kalibrasi KAN'], section: 'Klasifikasi Pemasok', showInTable: true },
      { key: 'npwp', label: 'NPWP (16 Digit / NITKU)', type: 'text', required: true, placeholder: '01.234.567.8-901.000', section: 'Legalitas & Pajak', showInTable: true },
      { key: 'nib', label: 'Nomor Induk Berusaha (NIB)', type: 'text', placeholder: '13 digit NIB OSS-RBA', section: 'Legalitas & Pajak', showInTable: false },
      { key: 'taxStatus', label: 'Tax Status', type: 'select', required: true, options: ['PKP', 'Non-PKP', 'Overseas / Import Vendor'], section: 'Legalitas & Pajak', showInTable: false },
      { key: 'businessLicense', label: 'Business License (SDAK / Izin Penyalur)', type: 'text', required: true, placeholder: 'SDAK-KEMENKES-...', section: 'Regulasi Alkes', showInTable: true },
      { key: 'cdakbCertificate', label: 'CDAKB / ISO 13485 Certificate', type: 'text', placeholder: 'CDAKB-... (jika berlaku)', section: 'Regulasi Alkes', showInTable: true },
      { key: 'contactPerson', label: 'Contact Person', type: 'text', required: true, section: 'Kontak & Alamat', showInTable: true },
      { key: 'phoneNumber', label: 'Phone Number', type: 'phone', required: true, section: 'Kontak & Alamat', showInTable: true },
      { key: 'email', label: 'Email', type: 'email', section: 'Kontak & Alamat', showInTable: false },
      { key: 'website', label: 'Website', type: 'url', section: 'Kontak & Alamat', showInTable: false },
      { key: 'businessAddress', label: 'Business Address', type: 'textarea', required: true, section: 'Kontak & Alamat', showInTable: false },
      { key: 'billingAddress', label: 'Billing Address', type: 'textarea', section: 'Kontak & Alamat', showInTable: false },
      { key: 'bankName', label: 'Bank Name', type: 'text', placeholder: 'BCA / Mandiri / BNI', section: 'Rekening & Termin', showInTable: false },
      { key: 'bankAccountNumber', label: 'Bank Account Number', type: 'text', section: 'Rekening & Termin', showInTable: false },
      { key: 'accountHolder', label: 'Account Holder', type: 'text', section: 'Rekening & Termin', showInTable: false },
      { key: 'paymentTerm', label: 'Payment Term', type: 'select', optionsFromSubmenu: 'supplier-payment-term', options: ['NET 30', 'NET 45', 'NET 60', 'COD / CBD', 'TT 30% DP - 70% Shipment'], section: 'Rekening & Termin', showInTable: true },
      { key: 'creditLimit', label: 'Credit Limit (Rp)', type: 'currency', section: 'Rekening & Termin', showInTable: false },
      { key: 'contractStartDate', label: 'Contract Start Date', type: 'date', section: 'Kontrak Distribusi', showInTable: false },
      { key: 'contractEndDate', label: 'Contract End Date', type: 'date', section: 'Kontrak Distribusi', showInTable: false }
    ]
  },
  {
    id: 'supplier-category',
    groupId: 'master-supplier',
    numberLabel: 'B.3',
    label: 'Supplier Category',
    shortLabel: 'Supplier Category',
    description: 'Pengelompokan kategori pemasok beserta persyaratan sertifikasi mutu CDAKB/ISO 13485 dan siklus re-evaluasi vendor.',
    dbTableName: 'master_db.mst_supplier_categories',
    apiEndpoint: '/api/master/supplier-categories',
    defaultPrefix: 'SCAT',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Category Code',
    nameFieldLabel: 'Supplier Category Name',
    fields: [
      { key: 'requiresCdakbOrIso', label: 'Wajib Sertifikat CDAKB / ISO 13485', type: 'boolean', section: 'Kualifikasi Mutu', showInTable: true },
      { key: 'auditCycleMonths', label: 'Siklus Evaluasi Mutu (Bulan)', type: 'number', required: true, placeholder: '12', section: 'Kualifikasi Mutu', showInTable: true },
      { key: 'description', label: 'Kriteria Kualifikasi', type: 'textarea', section: 'Kualifikasi Mutu', showInTable: true }
    ]
  },
  {
    id: 'supplier-contact',
    groupId: 'master-supplier',
    numberLabel: 'B.4',
    label: 'Supplier Contact',
    shortLabel: 'Supplier Contact',
    description: 'Daftar multi-kontak per pemasok (Key Account, Regulatory/PJT Pemasok, Finance AP, Logistik Pengiriman).',
    dbTableName: 'master_db.mst_supplier_contacts',
    apiEndpoint: '/api/master/supplier-contacts',
    defaultPrefix: 'SCON',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Contact Code',
    nameFieldLabel: 'Nama Kontak Person',
    fields: [
      { key: 'supplierName', label: 'Supplier', type: 'select', required: true, optionsFromSubmenu: 'supplier-master', options: [], section: 'Relasi Supplier', showInTable: true },
      { key: 'roleTitle', label: 'Jabatan / Fungsi', type: 'select', required: true, options: ['Key Account Manager', 'Penanggung Jawab Teknis (PJT)', 'Regulatory Affairs', 'Finance & Billing', 'Logistics & Dispatch', 'Technical Support'], section: 'Detail Kontak', showInTable: true },
      { key: 'phone', label: 'Nomor Telepon / HP', type: 'phone', required: true, section: 'Detail Kontak', showInTable: true },
      { key: 'email', label: 'Email', type: 'email', required: true, section: 'Detail Kontak', showInTable: true },
      { key: 'isPrimary', label: 'Kontak Utama', type: 'boolean', section: 'Detail Kontak', showInTable: true }
    ]
  },
  {
    id: 'supplier-bank-account',
    groupId: 'master-supplier',
    numberLabel: 'B.5',
    label: 'Supplier Bank Account',
    shortLabel: 'Bank Account',
    description: 'Rekening bank terverifikasi milik pemasok dengan otorisasi Maker-Checker untuk mencegah salah bayar pengadaan.',
    dbTableName: 'master_db.mst_supplier_bank_accounts',
    apiEndpoint: '/api/master/supplier-bank-accounts',
    defaultPrefix: 'SBNK',
    requiresApprovalByDefault: true,
    codeFieldLabel: 'Bank Ref Code',
    nameFieldLabel: 'Account Holder (Atas Nama)',
    fields: [
      { key: 'supplierName', label: 'Supplier', type: 'select', required: true, optionsFromSubmenu: 'supplier-master', options: [], section: 'Pemilik Rekening', showInTable: true },
      { key: 'bankName', label: 'Nama Bank', type: 'text', required: true, placeholder: 'Bank Mandiri / BCA / HSBC...', section: 'Detail Bank', showInTable: true },
      { key: 'accountNumber', label: 'Nomor Rekening / IBAN', type: 'text', required: true, unique: true, section: 'Detail Bank', showInTable: true },
      { key: 'currency', label: 'Mata Uang', type: 'select', required: true, options: ['IDR', 'USD', 'EUR', 'CNY', 'KRW'], section: 'Detail Bank', showInTable: true },
      { key: 'swiftCode', label: 'Kode Cabang / SWIFT', type: 'text', section: 'Detail Bank', showInTable: false },
      { key: 'isPrimary', label: 'Rekening Pembayaran Utama', type: 'boolean', section: 'Detail Bank', showInTable: true }
    ]
  },
  {
    id: 'supplier-address',
    groupId: 'master-supplier',
    numberLabel: 'B.6',
    label: 'Supplier Address',
    shortLabel: 'Supplier Address',
    description: 'Alamat kantor pusat, penagihan, pabrik manufaktur, dan gudang titik muat pemasok.',
    dbTableName: 'master_db.mst_supplier_addresses',
    apiEndpoint: '/api/master/supplier-addresses',
    defaultPrefix: 'SADR',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Address Code',
    nameFieldLabel: 'Label Lokasi Pemasok',
    fields: [
      { key: 'supplierName', label: 'Supplier', type: 'select', required: true, optionsFromSubmenu: 'supplier-master', options: [], section: 'Relasi Supplier', showInTable: true },
      { key: 'addressType', label: 'Tipe Alamat', type: 'select', required: true, options: ['Business Address', 'Billing Address', 'Factory / Plant', 'Warehouse Pickup'], section: 'Detail Alamat', showInTable: true },
      { key: 'country', label: 'Negara', type: 'text', required: true, placeholder: 'Indonesia', section: 'Detail Alamat', showInTable: true },
      { key: 'city', label: 'Kota / Provinsi', type: 'text', required: true, section: 'Detail Alamat', showInTable: true },
      { key: 'fullAddress', label: 'Alamat Lengkap', type: 'textarea', required: true, section: 'Detail Alamat', showInTable: true }
    ]
  },
  {
    id: 'supplier-document',
    groupId: 'master-supplier',
    numberLabel: 'B.7',
    label: 'Supplier Document',
    shortLabel: 'Supplier Document',
    description: 'Arsip dokumen legalitas prinsipal & pemasok (SDAK, Sertifikat CDAKB, ISO 13485, CPAKB, NIB, NPWP, LoA) beserta masa berlakunya.',
    dbTableName: 'master_db.mst_supplier_documents',
    apiEndpoint: '/api/master/supplier-documents',
    defaultPrefix: 'SDOC',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Doc Code',
    nameFieldLabel: 'Nomor Dokumen / Sertifikat',
    fields: [
      { key: 'supplierName', label: 'Principal / Supplier', type: 'select', required: true, optionsFromSubmenu: 'supplier-master', options: [], section: 'Pemilik Dokumen', showInTable: true },
      { key: 'docType', label: 'Jenis Dokumen Legalitas', type: 'select', required: true, options: ['SDAK / Izin Penyalur Alkes', 'Sertifikat CDAKB', 'ISO 13485:2016', 'Sertifikat CPAKB', 'Letter of Authorization (LoA)', 'NIB OSS-RBA', 'NPWP & SPPKP'], section: 'Detail Legalitas', showInTable: true },
      { key: 'issuedBy', label: 'Instansi Penerbit', type: 'text', placeholder: 'Kemenkes RI / OSS-RBA / TÜV SÜD', section: 'Detail Legalitas', showInTable: true },
      { key: 'expiryDate', label: 'Tanggal Kedaluwarsa', type: 'date', section: 'Masa Berlaku', showInTable: true },
      { key: 'fileUrl', label: 'Tautan Dokumen Digital', type: 'url', placeholder: 'https://...', section: 'Lampiran', showInTable: false }
    ]
  },
  {
    id: 'supplier-contract',
    groupId: 'master-supplier',
    numberLabel: 'B.8',
    label: 'Supplier Contract',
    shortLabel: 'Supplier Contract',
    description: 'Kontrak keagenan, perjanjian pasokan tahunan, lead time pengiriman, dan SLA jaminan suku cadang purna jual.',
    dbTableName: 'master_db.mst_supplier_contracts',
    apiEndpoint: '/api/master/supplier-contracts',
    defaultPrefix: 'SCTR',
    requiresApprovalByDefault: true,
    codeFieldLabel: 'Contract Code',
    nameFieldLabel: 'Judul Perjanjian / Kontrak',
    fields: [
      { key: 'supplierName', label: 'Principal / Supplier', type: 'select', required: true, optionsFromSubmenu: 'supplier-master', options: [], section: 'Pihak Kontrak', showInTable: true },
      { key: 'contractType', label: 'Jenis Kontrak', type: 'select', required: true, options: ['Exclusive Distributorship', 'Authorized Sub-Distributor', 'Annual Supply Agreement', 'KSO / Consignment', 'After-Sales Sparepart SLA'], section: 'Ketentuan Kontrak', showInTable: true },
      { key: 'startDate', label: 'Tanggal Mulai', type: 'date', required: true, section: 'Periode Berlaku', showInTable: true },
      { key: 'endDate', label: 'Tanggal Berakhir', type: 'date', required: true, section: 'Periode Berlaku', showInTable: true },
      { key: 'leadTimeDays', label: 'Lead Time Standar (Hari)', type: 'number', placeholder: '14', section: 'Ketentuan Kontrak', showInTable: true },
      { key: 'targetValue', label: 'Komitmen Pembelian Tahunan (Rp)', type: 'currency', section: 'Ketentuan Kontrak', showInTable: false }
    ]
  },
  {
    id: 'supplier-payment-term',
    groupId: 'master-supplier',
    numberLabel: 'B.9',
    label: 'Supplier Payment Term',
    shortLabel: 'Payment Term',
    description: 'Termin pembayaran pengadaan ke prinsipal dan pemasok (CBD, COD, NET 30, NET 45, NET 60, LC/SKBDN).',
    dbTableName: 'master_db.mst_payment_terms',
    apiEndpoint: '/api/master/supplier-payment-terms',
    defaultPrefix: 'SPTM',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Term Code',
    nameFieldLabel: 'Nama Payment Term',
    fields: [
      { key: 'netDays', label: 'Jatuh Tempo (Hari Kalender)', type: 'number', required: true, placeholder: '30', section: 'Parameter Termin', showInTable: true },
      { key: 'earlyDiscountPct', label: 'Diskon Pelunasan Cepat (%)', type: 'number', placeholder: '0', section: 'Parameter Termin', showInTable: true },
      { key: 'paymentMethodNote', label: 'Metode Pembayaran Standar', type: 'select', options: ['Transfer Bank (GIRO/RTGS)', 'Cash Before Delivery (CBD)', 'TT Import', 'SKBDN / Letter of Credit'], section: 'Parameter Termin', showInTable: true },
      { key: 'description', label: 'Keterangan Syarat Tagihan', type: 'textarea', section: 'Parameter Termin', showInTable: false }
    ]
  },

  // ==================== C. MASTER CUSTOMER (11) ====================
  {
    id: 'customer-master',
    groupId: 'master-customer',
    numberLabel: 'C.1',
    label: 'Customer Master',
    shortLabel: 'Customer Master',
    description: 'Pusat data induk seluruh pelanggan distributor alat kesehatan (11 kategori fasyankes & institusi) terhubung ke Quotation, Sales Order, dan Pengiriman CDAKB.',
    dbTableName: 'master_db.mst_customers',
    apiEndpoint: '/api/master/customers',
    defaultPrefix: 'CUST',
    requiresApprovalByDefault: true,
    codeFieldLabel: 'Customer Code',
    nameFieldLabel: 'Customer Name',
    fields: [
      { key: 'customerCategory', label: 'Customer Category', type: 'select', required: true, optionsFromSubmenu: 'customer-category', options: [...CUSTOMER_CATEGORIES_ALKES], section: 'Klasifikasi Pelanggan', showInTable: true },
      { key: 'customerType', label: 'Customer Type', type: 'select', required: true, optionsFromSubmenu: 'customer-type', options: ['B2G e-Katalog LKPP', 'B2B Reguler Fasyankes', 'B2B KSO / Kontrak Payung', 'Sub-Distributor Resmi', 'Direct / End User'], section: 'Klasifikasi Pelanggan', showInTable: true },
      { key: 'customerGroup', label: 'Customer Group / Afiliasi', type: 'text', placeholder: 'Kemenkes Vertikal / Grup RS Swasta / Mandiri', section: 'Klasifikasi Pelanggan', showInTable: false },
      { key: 'npwp', label: 'NPWP', type: 'text', placeholder: '16 digit NPWP / NITKU', section: 'Legalitas & Izin Sarana', showInTable: true },
      { key: 'nib', label: 'NIB', type: 'text', placeholder: 'Nomor Induk Berusaha', section: 'Legalitas & Izin Sarana', showInTable: false },
      { key: 'customerLicense', label: 'Customer License (Izin RS / Klinik / SIPA / IDAK)', type: 'text', placeholder: 'Nomor izin sarana (jika relevan)', section: 'Legalitas & Izin Sarana', showInTable: true },
      { key: 'customerTaxStatus', label: 'Customer Tax Status', type: 'select', required: true, options: ['PKP (010)', 'Pemungut Bendahara Pemerintah (020)', 'Pemungut BUMN (030)', 'Non-PKP'], section: 'Legalitas & Izin Sarana', showInTable: false },
      { key: 'picName', label: 'PIC / Contact Person', type: 'text', required: true, section: 'Kontak Utama', showInTable: true },
      { key: 'phone', label: 'Phone', type: 'phone', required: true, section: 'Kontak Utama', showInTable: true },
      { key: 'email', label: 'Email', type: 'email', section: 'Kontak Utama', showInTable: false },
      { key: 'province', label: 'Province', type: 'text', required: true, placeholder: 'DKI Jakarta, Jawa Barat...', section: 'Wilayah & Alamat', showInTable: true },
      { key: 'city', label: 'City', type: 'text', required: true, placeholder: 'Jakarta Pusat, Bandung...', section: 'Wilayah & Alamat', showInTable: true },
      { key: 'district', label: 'District (Kecamatan)', type: 'text', section: 'Wilayah & Alamat', showInTable: false },
      { key: 'postalCode', label: 'Postal Code', type: 'text', section: 'Wilayah & Alamat', showInTable: false },
      { key: 'billingAddress', label: 'Billing Address', type: 'textarea', required: true, section: 'Wilayah & Alamat', showInTable: false },
      { key: 'shippingAddress', label: 'Shipping Address Utama', type: 'textarea', required: true, section: 'Wilayah & Alamat', showInTable: false },
      { key: 'creditLimit', label: 'Credit Limit (Rp)', type: 'currency', required: true, section: 'Komersial & Sales', showInTable: true },
      { key: 'paymentTerm', label: 'Payment Term', type: 'select', required: true, optionsFromSubmenu: 'customer-payment-term', options: ['NET 30', 'NET 45', 'NET 60', 'NET 14', 'COD / CBD'], section: 'Komersial & Sales', showInTable: true },
      { key: 'salesArea', label: 'Sales Area', type: 'text', placeholder: 'Jabodetabek 1 / Jawa Timur / Sumatera', section: 'Komersial & Sales', showInTable: false },
      { key: 'assignedSalesPerson', label: 'Assigned Sales Person', type: 'text', placeholder: 'Nama Sales / MedRep', section: 'Komersial & Sales', showInTable: false }
    ]
  },
  {
    id: 'customer-category',
    groupId: 'master-customer',
    numberLabel: 'C.2',
    label: 'Customer Category',
    shortLabel: 'Customer Category',
    description: '11 kategori resmi pelanggan distributor alat kesehatan beserta aturan verifikasi izin sarana penyaluran CDAKB.',
    dbTableName: 'master_db.mst_customer_categories',
    apiEndpoint: '/api/master/customer-categories',
    defaultPrefix: 'CCAT',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Category Code',
    nameFieldLabel: 'Customer Category Name',
    fields: [
      { key: 'requiresFacilityLicense', label: 'Wajib Verifikasi Izin Sarana / SIPA / IDAK', type: 'boolean', section: 'Kepatuhan Penyaluran Alkes', showInTable: true },
      { key: 'allowedRestrictedAlkes', label: 'Boleh Membeli Alkes Kelas C/D & Elektromedik', type: 'boolean', section: 'Kepatuhan Penyaluran Alkes', showInTable: true },
      { key: 'defaultEfakturCode', label: 'Kode Faktur Pajak Default', type: 'select', required: true, options: ['010', '020', '030', '070', '080'], section: 'Pajak', showInTable: true }
    ]
  },
  {
    id: 'customer-type',
    groupId: 'master-customer',
    numberLabel: 'C.3',
    label: 'Customer Type',
    shortLabel: 'Customer Type',
    description: 'Klasifikasi jalur transaksi pelanggan (B2G e-Katalog LKPP, B2B Swasta, KSO, Sub-Distributor, Direct/End User).',
    dbTableName: 'master_db.mst_customer_types',
    apiEndpoint: '/api/master/customer-types',
    defaultPrefix: 'CTYP',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Type Code',
    nameFieldLabel: 'Customer Type Name',
    fields: [
      { key: 'pricingTier', label: 'Level Skema Harga', type: 'select', required: true, options: ['e-Katalog LKPP Nasional', 'Hospital Tier 1 (VIP)', 'Hospital Standard', 'Distributor / Reseller', 'Retail / List Price'], section: 'Komersial', showInTable: true },
      { key: 'requiresContract', label: 'Wajib Surat Pesanan / Kontrak Payung', type: 'boolean', section: 'Komersial', showInTable: true },
      { key: 'description', label: 'Deskripsi Jalur Komersial', type: 'textarea', section: 'Komersial', showInTable: true }
    ]
  },
  {
    id: 'customer-contact',
    groupId: 'master-customer',
    numberLabel: 'C.4',
    label: 'Customer Contact',
    shortLabel: 'Customer Contact',
    description: 'Daftar kontak person pelanggan (Pejabat Pengadaan/PPK, Kepala Instalasi Farmasi, IPSRS/Elektromedis, Keuangan).',
    dbTableName: 'master_db.mst_customer_contacts',
    apiEndpoint: '/api/master/customer-contacts',
    defaultPrefix: 'CCON',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Contact Code',
    nameFieldLabel: 'Nama Kontak Person',
    fields: [
      { key: 'customerName', label: 'Customer', type: 'select', required: true, optionsFromSubmenu: 'customer-master', options: [], section: 'Pelanggan', showInTable: true },
      { key: 'departmentRole', label: 'Bagian / Jabatan', type: 'select', required: true, options: ['Pejabat Pembuat Komitmen (PPK) / ULP', 'Kepala Instalasi Farmasi', 'IPSRS / Teknisi Elektromedis', 'Bagian Keuangan / Tukar Faktur', 'Dokter Spesialis / User Klinis', 'Purchasing Manager'], section: 'Detail Kontak', showInTable: true },
      { key: 'phone', label: 'Phone / WhatsApp', type: 'phone', required: true, section: 'Detail Kontak', showInTable: true },
      { key: 'email', label: 'Email', type: 'email', section: 'Detail Kontak', showInTable: true },
      { key: 'isPrimary', label: 'PIC Utama', type: 'boolean', section: 'Detail Kontak', showInTable: true }
    ]
  },
  {
    id: 'customer-address',
    groupId: 'master-customer',
    numberLabel: 'C.5',
    label: 'Customer Address',
    shortLabel: 'Customer Address',
    description: 'Alamat domisili resmi badan hukum dan kantor manajemen pelanggan.',
    dbTableName: 'master_db.mst_customer_addresses',
    apiEndpoint: '/api/master/customer-addresses',
    defaultPrefix: 'CADR',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Address Code',
    nameFieldLabel: 'Label Alamat Domisili',
    fields: [
      { key: 'customerName', label: 'Customer', type: 'select', required: true, optionsFromSubmenu: 'customer-master', options: [], section: 'Pelanggan', showInTable: true },
      { key: 'province', label: 'Province', type: 'text', required: true, section: 'Wilayah', showInTable: true },
      { key: 'city', label: 'City', type: 'text', required: true, section: 'Wilayah', showInTable: true },
      { key: 'district', label: 'District', type: 'text', section: 'Wilayah', showInTable: false },
      { key: 'postalCode', label: 'Postal Code', type: 'text', section: 'Wilayah', showInTable: false },
      { key: 'fullAddress', label: 'Alamat Lengkap', type: 'textarea', required: true, section: 'Wilayah', showInTable: true }
    ]
  },
  {
    id: 'customer-billing-address',
    groupId: 'master-customer',
    numberLabel: 'C.6',
    label: 'Customer Billing Address',
    shortLabel: 'Billing Address',
    description: 'Alamat penagihan invoice, pengiriman e-Faktur, dan jadwal tukar faktur bagian keuangan pelanggan.',
    dbTableName: 'master_db.mst_customer_billing_addresses',
    apiEndpoint: '/api/master/customer-billing-addresses',
    defaultPrefix: 'CBIL',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Billing Code',
    nameFieldLabel: 'Label Lokasi Penagihan',
    fields: [
      { key: 'customerName', label: 'Customer', type: 'select', required: true, optionsFromSubmenu: 'customer-master', options: [], section: 'Pelanggan', showInTable: true },
      { key: 'recipientFinancePic', label: 'PIC Keuangan / Verifikator Tagihan', type: 'text', required: true, section: 'Kontak Penagihan', showInTable: true },
      { key: 'billingEmail', label: 'Email Pengiriman Invoice & e-Faktur', type: 'email', section: 'Kontak Penagihan', showInTable: true },
      { key: 'invoiceExchangeSchedule', label: 'Jadwal Tukar Faktur', type: 'text', placeholder: 'Selasa & Kamis 09:00-14:00', section: 'Kontak Penagihan', showInTable: true },
      { key: 'fullAddress', label: 'Alamat Penagihan Lengkap', type: 'textarea', required: true, section: 'Alamat', showInTable: false }
    ]
  },
  {
    id: 'customer-shipping-address',
    groupId: 'master-customer',
    numberLabel: 'C.7',
    label: 'Customer Shipping Address',
    shortLabel: 'Shipping Address',
    description: 'Multi-alamat pengiriman barang & lokasi instalasi per pelanggan (Gudang Farmasi, Ruang Radiologi, Lab Klinik, Cabang Satelit).',
    dbTableName: 'master_db.mst_customer_shipping_addresses',
    apiEndpoint: '/api/master/customer-shipping-addresses',
    defaultPrefix: 'CSHP',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Shipping Code',
    nameFieldLabel: 'Titik Bongkar / Instalasi Tujuan',
    fields: [
      { key: 'customerName', label: 'Customer', type: 'select', required: true, optionsFromSubmenu: 'customer-master', options: [], section: 'Pelanggan', showInTable: true },
      { key: 'receivingPic', label: 'PIC Penerima Barang / Gudang Farmasi', type: 'text', required: true, section: 'Penerima', showInTable: true },
      { key: 'receivingPhone', label: 'No. Telepon Penerima', type: 'phone', required: true, section: 'Penerima', showInTable: true },
      { key: 'city', label: 'Kota / Provinsi', type: 'text', required: true, section: 'Lokasi Kirim', showInTable: true },
      { key: 'fullAddress', label: 'Alamat Pengiriman Lengkap', type: 'textarea', required: true, section: 'Lokasi Kirim', showInTable: false },
      { key: 'coldChainReady', label: 'Fasilitas Penerima Cold Chain (2–8°C) Siap', type: 'boolean', section: 'Kesiapan CDAKB', showInTable: true },
      { key: 'isDefault', label: 'Alamat Kirim Utama', type: 'boolean', section: 'Lokasi Kirim', showInTable: false }
    ]
  },
  {
    id: 'customer-tax-profile',
    groupId: 'master-customer',
    numberLabel: 'C.8',
    label: 'Customer Tax Profile',
    shortLabel: 'Tax Profile',
    description: 'Profil perpajakan pelanggan (NPWP 16 digit / NITKU, Nama & Alamat PKP, Kode Transaksi Faktur Pajak, dan SKB PPN).',
    dbTableName: 'master_db.mst_customer_tax_profiles',
    apiEndpoint: '/api/master/customer-tax-profiles',
    defaultPrefix: 'CTAX',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Tax Profile Code',
    nameFieldLabel: 'Nama Wajib Pajak Terdaftar',
    fields: [
      { key: 'customerName', label: 'Customer', type: 'select', required: true, optionsFromSubmenu: 'customer-master', options: [], section: 'Pelanggan', showInTable: true },
      { key: 'npwp16', label: 'NPWP 16 Digit / NITKU', type: 'text', required: true, unique: true, section: 'Identitas Pajak', showInTable: true },
      { key: 'pkpStatus', label: 'Status PKP', type: 'select', required: true, options: ['PKP', 'Pemungut Bendahara Pemerintah', 'Pemungut BUMN', 'Non-PKP / NIK'], section: 'Identitas Pajak', showInTable: true },
      { key: 'efakturCode', label: 'Kode Transaksi e-Faktur', type: 'select', required: true, options: ['010', '020', '030', '070', '080'], section: 'Identitas Pajak', showInTable: true },
      { key: 'taxRegisteredAddress', label: 'Alamat Sesuai SKT / SPPKP', type: 'textarea', required: true, section: 'Identitas Pajak', showInTable: false }
    ]
  },
  {
    id: 'customer-credit-limit',
    groupId: 'master-customer',
    numberLabel: 'C.9',
    label: 'Customer Credit Limit',
    shortLabel: 'Credit Limit',
    description: 'Plafon kredit piutang pelanggan, batas toleransi keterlambatan (overdue), dan kontrol blokir SO otomatis dengan persetujuan Maker-Checker.',
    dbTableName: 'master_db.mst_customer_credit_limits',
    apiEndpoint: '/api/master/customer-credit-limits',
    defaultPrefix: 'CCRD',
    requiresApprovalByDefault: true,
    codeFieldLabel: 'Credit Policy Code',
    nameFieldLabel: 'Nama Kebijakan Plafon Pelanggan',
    fields: [
      { key: 'customerName', label: 'Customer', type: 'select', required: true, optionsFromSubmenu: 'customer-master', options: [], section: 'Pelanggan', showInTable: true },
      { key: 'approvedCreditLimit', label: 'Plafon Kredit Disetujui (Rp)', type: 'currency', required: true, section: 'Plafon & Eksposur', showInTable: true },
      { key: 'currentExposure', label: 'Piutang Berjalan Saat Ini (Rp)', type: 'currency', section: 'Plafon & Eksposur', showInTable: true },
      { key: 'maxOverdueDays', label: 'Maks. Toleransi Overdue (Hari)', type: 'number', required: true, placeholder: '14', section: 'Kontrol Risiko', showInTable: true },
      { key: 'holdOnExceed', label: 'Auto-Hold Sales Order Saat Overlimit', type: 'boolean', section: 'Kontrol Risiko', showInTable: true }
    ]
  },
  {
    id: 'customer-payment-term',
    groupId: 'master-customer',
    numberLabel: 'C.10',
    label: 'Customer Payment Term',
    shortLabel: 'Payment Term',
    description: 'Termin jatuh tempo piutang pelanggan berdasarkan kanal penjualan (e-Katalog LKPP, Tender APBN/APBD, Reguler Swasta, COD).',
    dbTableName: 'master_db.mst_payment_terms',
    apiEndpoint: '/api/master/customer-payment-terms',
    defaultPrefix: 'CPTM',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Term Code',
    nameFieldLabel: 'Nama Termin Pembayaran Pelanggan',
    fields: [
      { key: 'netDays', label: 'Jatuh Tempo (Hari)', type: 'number', required: true, placeholder: '30', section: 'Ketentuan Termin', showInTable: true },
      { key: 'channelScope', label: 'Jalur Transaksi Berlaku', type: 'select', required: true, options: ['Semua Kanal Penjualan', 'e-Katalog LKPP / Pemerintah', 'Rumah Sakit Swasta Reguler', 'Klinik / Apotek / Retail'], section: 'Ketentuan Termin', showInTable: true },
      { key: 'gracePeriodDays', label: 'Masa Tenggang / Grace Period (Hari)', type: 'number', placeholder: '7', section: 'Ketentuan Termin', showInTable: true },
      { key: 'description', label: 'Catatan Dokumen Tagihan (BAST/Faktur)', type: 'textarea', section: 'Ketentuan Termin', showInTable: false }
    ]
  },
  {
    id: 'customer-documents',
    groupId: 'master-customer',
    numberLabel: 'C.11',
    label: 'Customer Documents',
    shortLabel: 'Customer Documents',
    description: 'Dokumen kualifikasi pelanggan alkes (Izin Operasional RS/Klinik, SIPA Apoteker, IDAK Distributor, SPPKP, Spesimen TTD).',
    dbTableName: 'master_db.mst_customer_documents',
    apiEndpoint: '/api/master/customer-documents',
    defaultPrefix: 'CDOC',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Doc Code',
    nameFieldLabel: 'Nomor Izin / Dokumen Pelanggan',
    fields: [
      { key: 'customerName', label: 'Customer', type: 'select', required: true, optionsFromSubmenu: 'customer-master', options: [], section: 'Pelanggan', showInTable: true },
      { key: 'docType', label: 'Jenis Dokumen Kualifikasi', type: 'select', required: true, options: ['Izin Operasional RS / Klinik', 'SIPA Apoteker Penanggung Jawab', 'IDAK / Izin Toko Alkes', 'NPWP & SPPKP', 'NIB OSS-RBA', 'Kontrak KSO / MOU', 'Spesimen Tanda Tangan & Stempel'], section: 'Detail Dokumen', showInTable: true },
      { key: 'expiryDate', label: 'Masa Berlaku Izin', type: 'date', section: 'Detail Dokumen', showInTable: true },
      { key: 'verificationStatus', label: 'Status Verifikasi PJT', type: 'select', required: true, options: ['Terverifikasi PJT', 'Menunggu Verifikasi', 'Mendekati Kedaluwarsa', 'Kedaluwarsa'], section: 'Detail Dokumen', showInTable: true },
      { key: 'fileUrl', label: 'Tautan Berkas Digital', type: 'url', section: 'Lampiran', showInTable: false }
    ]
  },

  // ==================== E.1 MASTER WAREHOUSE & STORAGE ZONE ====================
  {
    id: 'warehouse-zone',
    groupId: 'master-governance',
    numberLabel: 'E.1',
    label: 'Master Warehouse & Storage Zone',
    shortLabel: 'Warehouse & Zone',
    description: 'Konfigurasi Multi-Company, Multi-Branch, Multi-Warehouse, dan Storage Zone suhu CDAKB (Released, Cold Chain, Quarantine, Recall).',
    dbTableName: 'master_db.mst_warehouse_zones',
    apiEndpoint: '/api/master/warehouse-zones',
    defaultPrefix: 'WHZ',
    requiresApprovalByDefault: false,
    codeFieldLabel: 'Warehouse / Zone Code',
    nameFieldLabel: 'Nama Gudang & Storage Zone',
    fields: [
      { key: 'companyName', label: 'Company Entity', type: 'text', required: true, placeholder: 'PT Anugrahmitra Selaras', section: 'Struktur Multi-Entity', showInTable: true },
      { key: 'branchName', label: 'Branch / Cabang', type: 'text', required: true, placeholder: 'Pusat Jakarta / Cabang Surabaya', section: 'Struktur Multi-Entity', showInTable: true },
      { key: 'warehouseName', label: 'Nama Gudang Fisik', type: 'text', required: true, placeholder: 'Gudang Distribusi Utama CDAKB', section: 'Zona Gudang', showInTable: true },
      { key: 'cdakbZone', label: 'Status Zona CDAKB', type: 'select', required: true, options: ['RELEASED (Siap Kirim)', 'COLD CHAIN 2°C - 8°C', 'QUARANTINE (Karantina QC)', 'RETURN (Produk Kembalian)', 'REJECT / RECALL (Terkunci)'], section: 'Zona Gudang', showInTable: true },
      { key: 'temperatureRange', label: ' Ketentuan Suhu Penyimpanan', type: 'select', required: true, options: [...SUHU_SIMPAN_CDAKB], section: 'Zona Gudang', showInTable: true },
      { key: 'picWarehouse', label: 'Kepala Gudang / PJT Lokasi', type: 'text', section: 'Zona Gudang', showInTable: false }
    ]
  }
];

export interface RelationalTableSummary {
  tableName: string;
  domain: string;
  primaryKey: string;
  foreignKeys: string[];
  uniqueConstraints: string[];
  keyColumns: string[];
  complianceFeatures: string[];
}

export const MASTER_DB_RELATIONAL_SCHEMA: readonly RelationalTableSummary[] = [
  {
    tableName: 'master_db.mst_companies',
    domain: 'Multi-Entity & Governance',
    primaryKey: 'id (UUID)',
    foreignKeys: [],
    uniqueConstraints: ['company_code'],
    keyColumns: ['company_code', 'company_name', 'npwp', 'nib', 'sdak_license_no', 'cdakb_certificate_no', 'deleted_at'],
    complianceFeatures: ['Multi-Company Root', 'Soft Delete', 'SDAK/CDAKB Identity']
  },
  {
    tableName: 'master_db.mst_branches',
    domain: 'Multi-Entity & Governance',
    primaryKey: 'id (UUID)',
    foreignKeys: ['company_id -> mst_companies.id (RESTRICT)'],
    uniqueConstraints: ['(company_id, branch_code)'],
    keyColumns: ['branch_code', 'branch_name', 'province', 'city', 'pjt_name', 'status', 'deleted_at'],
    complianceFeatures: ['Multi-Branch Isolation', 'PJT Cabang', 'Soft Delete']
  },
  {
    tableName: 'master_db.mst_warehouses & mst_warehouse_zones',
    domain: 'Multi-Warehouse & CDAKB',
    primaryKey: 'id (UUID)',
    foreignKeys: ['company_id -> mst_companies.id', 'branch_id -> mst_branches.id', 'warehouse_id -> mst_warehouses.id'],
    uniqueConstraints: ['(company_id, warehouse_code)', '(warehouse_id, zone_code)'],
    keyColumns: ['warehouse_code', 'zone_code', 'cdakb_zone_status', 'temp_min_c', 'temp_max_c', 'allow_picking'],
    complianceFeatures: ['Multi-Zone Storage', 'Cold Chain Bounds', 'Quarantine/Recall Lock']
  },
  {
    tableName: 'master_db.mst_products',
    domain: 'Master Product',
    primaryKey: 'id (UUID)',
    foreignKeys: [
      'category_id -> mst_product_categories.id',
      'sub_category_id -> mst_product_sub_categories.id',
      'brand_id -> mst_product_brands.id',
      'product_type_id -> mst_product_types.id',
      'principal_id -> mst_principals.id',
      'supplier_id -> mst_suppliers.id',
      'base_uom_id / purchase_uom_id / sales_uom_id -> mst_uoms.id',
      'tax_category_id -> mst_tax_categories.id'
    ],
    uniqueConstraints: ['product_code (SKU)', 'primary_barcode', 'catalog_product_id'],
    keyColumns: ['product_code', 'product_name', 'registration_number', 'registration_expiry_date', 'kfa_code', 'batch_tracking', 'expiry_tracking', 'serial_number_tracking', 'selling_price', 'cms_sync_enabled', 'approval_status'],
    complianceFeatures: ['2-Way CMS Website Sync', 'NIE AKL/AKD & KFA', 'Maker-Checker', 'ON DELETE RESTRICT']
  },
  {
    tableName: 'master_db.mst_product_categories .. mst_product_serial_configs (14 Tabel)',
    domain: 'Master Product Sub-Entities',
    primaryKey: 'id (UUID)',
    foreignKeys: ['product_id -> mst_products.id (RESTRICT)', 'uom_id -> mst_uoms.id (RESTRICT)'],
    uniqueConstraints: ['category_code', 'brand_code', 'uom_code', 'barcode_value', '(product_id, from_uom_id, to_uom_id)'],
    keyColumns: ['requires_nie', 'conversion_factor', 'barcode_value', 'batch_format_pattern', 'allocation_method', 'calibration_interval_months'],
    complianceFeatures: ['Normalized 3NF (No Giant Single Table)', 'Per-Category Regulatory Rules']
  },
  {
    tableName: 'master_db.mst_principals & mst_suppliers (+ 7 Tabel Pendukung)',
    domain: 'Master Principal / Supplier',
    primaryKey: 'id (UUID)',
    foreignKeys: ['category_id -> mst_supplier_categories.id', 'principal_id -> mst_principals.id', 'payment_term_id -> mst_payment_terms.id', 'supplier_id -> mst_suppliers.id'],
    uniqueConstraints: ['principal_code', 'supplier_code', '(supplier_id, bank_name, account_number)', 'doc_code', 'contract_code'],
    keyColumns: ['supplier_code', 'npwp', 'nib', 'business_license_no', 'cdakb_certificate_no', 'credit_limit', 'approval_status'],
    complianceFeatures: ['Multi-Contact Vendor', 'Maker-Checker Bank Account', 'CDAKB/ISO 13485 Legal Docs']
  },
  {
    tableName: 'master_db.mst_customers (+ 10 Tabel Pendukung)',
    domain: 'Master Customer',
    primaryKey: 'id (UUID)',
    foreignKeys: ['customer_category_id -> mst_customer_categories.id', 'customer_type_id -> mst_customer_types.id', 'payment_term_id -> mst_payment_terms.id', 'customer_id -> mst_customers.id'],
    uniqueConstraints: ['customer_code', 'npwp_16_nitku', '(customer_id, payment_term_id, channel_scope)'],
    keyColumns: ['customer_code', 'customer_name', 'customer_license_no', 'credit_limit', 'sales_area', 'assigned_sales_person', 'cold_chain_ready'],
    complianceFeatures: ['11 Kategori Pelanggan Alkes', 'Multi-Shipping Address', 'Maker-Checker Credit Limit']
  },
  {
    tableName: 'master_db.mst_controlled_documents & mst_audit_logs',
    domain: 'Master Documents & Audit Trail',
    primaryKey: 'id (UUID)',
    foreignKeys: ['customer_id -> mst_customers.id', 'supplier_id -> mst_suppliers.id'],
    uniqueConstraints: ['document_number'],
    keyColumns: ['document_number', 'document_type', 'workflow_status', 'verification_hash', 'changed_fields', 'actor_username'],
    complianceFeatures: ['QR Verification Hash', 'Immutable Field-Level Audit Trail', 'Maker-Checker History']
  }
];

const DEFAULT_AUDIT = {
  createdBy: 'System Seed CDAKB',
  createdAt: '2026-12-01T08:00:00.000Z',
  approvedBy: 'apt. Dewi Kartika - PJT Alkes',
  approvedAt: '2026-12-01T08:00:00.000Z',
  approvalStatus: 'Approved' as const
};

/** Data referensi standar (selalu tersedia sebagai kamus master sistem). */
export function buildDefaultReferenceCollections(): Record<string, GenericMasterRecord[]> {
  const customerCategories: GenericMasterRecord[] = CUSTOMER_CATEGORIES_ALKES.map((catName, idx) => ({
    id: `ccat-${idx + 1}`,
    code: `CCAT-${String(idx + 1).padStart(3, '0')}`,
    name: catName,
    status: 'Active',
    requiresFacilityLicense: catName !== 'Perusahaan Swasta' && catName !== 'End User',
    allowedRestrictedAlkes: !['Apotek', 'Toko Alat Kesehatan', 'Perusahaan Swasta', 'End User'].includes(catName),
    defaultEfakturCode:
      catName === 'Rumah Sakit Pemerintah' || catName === 'Puskesmas' || catName === 'Institusi Pemerintah'
        ? '020'
        : '010',
    ...DEFAULT_AUDIT
  }));

  return {
    'product-category': [
      {
        id: 'pcat-bmhp',
        code: 'PCAT-001',
        name: 'BMHP',
        status: 'Active',
        regulatoryGroup: 'Non Elektromedik Steril',
        defaultRiskClass: 'Kelas B',
        requiresNie: true,
        defaultBatchTracking: true,
        defaultExpiryTracking: true,
        defaultSerialTracking: false,
        description: 'Bahan Medis Habis Pakai steril & non-steril dengan kontrol FEFO ketat.',
        ...DEFAULT_AUDIT
      },
      {
        id: 'pcat-instrumen',
        code: 'PCAT-002',
        name: 'Instrumen',
        status: 'Active',
        regulatoryGroup: 'Non Elektromedik Non Steril',
        defaultRiskClass: 'Kelas A',
        requiresNie: true,
        defaultBatchTracking: true,
        defaultExpiryTracking: false,
        defaultSerialTracking: false,
        description: 'Instrumen bedah dan diagnostik medis presisi.',
        ...DEFAULT_AUDIT
      },
      {
        id: 'pcat-alat',
        code: 'PCAT-003',
        name: 'Alat',
        status: 'Active',
        regulatoryGroup: 'Elektromedik Non Radiasi',
        defaultRiskClass: 'Kelas C',
        requiresNie: true,
        defaultBatchTracking: true,
        defaultExpiryTracking: false,
        defaultSerialTracking: true,
        description: 'Unit peralatan elektromedik & penunjang diagnostik berserial.',
        ...DEFAULT_AUDIT
      },
      {
        id: 'pcat-umum',
        code: 'PCAT-004',
        name: 'Umum',
        status: 'Active',
        regulatoryGroup: 'PKRT / Non-Alkes Pendukung',
        defaultRiskClass: 'Non-Alkes',
        requiresNie: false,
        defaultBatchTracking: true,
        defaultExpiryTracking: false,
        defaultSerialTracking: false,
        description: 'Aksesori pendukung operasional fasyankes & suku cadang umum.',
        ...DEFAULT_AUDIT
      }
    ],
    'product-sub-category': [
      { id: 'psub-1', code: 'PSUB-001', name: 'Infusion & Vascular Access', status: 'Active', parentCategory: 'BMHP', clinicalDepartment: 'Rawat Inap / Umum', description: 'IV Catheter, Infusion Set, Syringe, Three-way Stopcock', ...DEFAULT_AUDIT },
      { id: 'psub-2', code: 'PSUB-002', name: 'Surgical & Wound Care', status: 'Active', parentCategory: 'BMHP', clinicalDepartment: 'OK / Bedah Sentral', description: 'Benang bedah, kasa steril, masker medis, surgical gown', ...DEFAULT_AUDIT },
      { id: 'psub-3', code: 'PSUB-003', name: 'Radiology & Digital Imaging', status: 'Active', parentCategory: 'Alat', clinicalDepartment: 'Radiologi', description: 'Mobile X-Ray, Flat Panel Detector, Thermal Ablation', ...DEFAULT_AUDIT },
      { id: 'psub-4', code: 'PSUB-004', name: 'Cold Chain & Laboratory Equipment', status: 'Active', parentCategory: 'Alat', clinicalDepartment: 'Laboratorium Klinik', description: 'Medical Refrigerator, Ultra-Low Freezer, Ultrasonic Homogenizer', ...DEFAULT_AUDIT }
    ],
    'product-type': [
      { id: 'ptyp-1', code: 'PTYP-001', name: 'BMHP / Disposable Medis', status: 'Active', inventoryTrack: 'Track A — Habis Pakai (Batch & FEFO)', requiresNie: true, requiresCalibration: false, ...DEFAULT_AUDIT },
      { id: 'ptyp-2', code: 'PTYP-002', name: 'Unit Elektromedik & Modalitas', status: 'Active', inventoryTrack: 'Track B — Alat Berat / Elektromedik (Serial & Kalibrasi)', requiresNie: true, requiresCalibration: true, ...DEFAULT_AUDIT },
      { id: 'ptyp-3', code: 'PTYP-003', name: 'Instrumen Bedah Reusable', status: 'Active', inventoryTrack: 'Track A — Habis Pakai (Batch & FEFO)', requiresNie: true, requiresCalibration: false, ...DEFAULT_AUDIT },
      { id: 'ptyp-4', code: 'PTYP-004', name: 'Sparepart & Aksesori Non-NIE', status: 'Active', inventoryTrack: 'Track B — Alat Berat / Elektromedik (Serial & Kalibrasi)', requiresNie: false, requiresCalibration: false, ...DEFAULT_AUDIT }
    ],
    'product-uom': [
      { id: 'uom-unit', code: 'UNIT', name: 'Unit', status: 'Active', uomType: 'Quantity', decimalPrecision: 0, lkppStandardCode: 'Unit', ...DEFAULT_AUDIT },
      { id: 'uom-box', code: 'BOX', name: 'box', status: 'Active', uomType: 'Packaging', decimalPrecision: 0, lkppStandardCode: 'Box', ...DEFAULT_AUDIT },
      { id: 'uom-pack', code: 'PACK', name: 'pack', status: 'Active', uomType: 'Packaging', decimalPrecision: 0, lkppStandardCode: 'Pack', ...DEFAULT_AUDIT },
      { id: 'uom-pcs', code: 'PCS', name: 'pcs', status: 'Active', uomType: 'Quantity', decimalPrecision: 0, lkppStandardCode: 'Pcs', ...DEFAULT_AUDIT },
      { id: 'uom-set', code: 'SET', name: 'set', status: 'Active', uomType: 'Set / Kit', decimalPrecision: 0, lkppStandardCode: 'Set', ...DEFAULT_AUDIT },
      { id: 'uom-roll', code: 'ROLL', name: 'roll', status: 'Active', uomType: 'Packaging', decimalPrecision: 0, lkppStandardCode: 'Roll', ...DEFAULT_AUDIT }
    ],
    'product-tax-category': [
      { id: 'tax-ppn11', code: 'TAX-PPN11', name: 'PPN 11% Standar Alkes', status: 'Active', vatRatePct: 11, pph22RatePct: 0, efakturPrefix: '010 — Penyerahan Umum PKP', regulationRef: 'UU HPP Pasal 7', ...DEFAULT_AUDIT },
      { id: 'tax-wapu020', code: 'TAX-WAPU020', name: 'PPN 11% Pemungut Bendahara RS Pemerintah', status: 'Active', vatRatePct: 11, pph22RatePct: 1.5, efakturPrefix: '020 — Pemungut Bendahara Pemerintah', regulationRef: 'PMK 59/PMK.03/2022', ...DEFAULT_AUDIT },
      { id: 'tax-bebas080', code: 'TAX-BEBAS080', name: 'Fasilitas Dibebaskan PPN (SKB Alkes Tertentu)', status: 'Active', vatRatePct: 0, pph22RatePct: 0, efakturPrefix: '080 — Dibebaskan PPN', regulationRef: 'PP 49 Tahun 2022', ...DEFAULT_AUDIT }
    ],
    'product-status': [
      { id: 'psts-active', code: 'ACTIVE', name: 'Active', status: 'Active', allowPurchase: true, allowSales: true, allowWebsiteDisplay: true, description: 'Produk aktif dan diizinkan untuk seluruh transaksi serta katalog website.', ...DEFAULT_AUDIT },
      { id: 'psts-inactive', code: 'INACTIVE', name: 'Inactive', status: 'Active', allowPurchase: false, allowSales: false, allowWebsiteDisplay: false, description: 'Produk dinonaktifkan sementara; histori transaksi tetap tersimpan.', ...DEFAULT_AUDIT },
      { id: 'psts-disc', code: 'DISCONTINUED', name: 'Discontinued', status: 'Active', allowPurchase: false, allowSales: false, allowWebsiteDisplay: false, description: 'Produk dihentikan produksi oleh prinsipal / NIE tidak diperpanjang.', ...DEFAULT_AUDIT }
    ],
    'supplier-category': [
      { id: 'scat-1', code: 'SCAT-001', name: 'Prinsipal Resmi Luar Negeri', status: 'Active', requiresCdakbOrIso: true, auditCycleMonths: 12, description: 'Manufacturer global ber-ISO 13485:2016 pemegang LoA resmi.', ...DEFAULT_AUDIT },
      { id: 'scat-2', code: 'SCAT-002', name: 'Pabrikan Dalam Negeri (CPAKB)', status: 'Active', requiresCdakbOrIso: true, auditCycleMonths: 12, description: 'Produsen alkes domestik ber-sertifikat CPAKB Kemenkes RI & TKDN.', ...DEFAULT_AUDIT },
      { id: 'scat-3', code: 'SCAT-003', name: 'Distributor Alkes Resmi (SDAK)', status: 'Active', requiresCdakbOrIso: true, auditCycleMonths: 12, description: 'Penyalur alkes resmi pemilik SDAK & Sertifikat CDAKB.', ...DEFAULT_AUDIT }
    ],
    'supplier-payment-term': [
      { id: 'sptm-cbd', code: 'PT-CBD', name: 'CBD / COD', status: 'Active', netDays: 0, earlyDiscountPct: 0, paymentMethodNote: 'Cash Before Delivery (CBD)', ...DEFAULT_AUDIT },
      { id: 'sptm-30', code: 'PT-NET30', name: 'NET 30', status: 'Active', netDays: 30, earlyDiscountPct: 0, paymentMethodNote: 'Transfer Bank (GIRO/RTGS)', ...DEFAULT_AUDIT },
      { id: 'sptm-45', code: 'PT-NET45', name: 'NET 45', status: 'Active', netDays: 45, earlyDiscountPct: 0, paymentMethodNote: 'Transfer Bank (GIRO/RTGS)', ...DEFAULT_AUDIT },
      { id: 'sptm-60', code: 'PT-NET60', name: 'NET 60', status: 'Active', netDays: 60, earlyDiscountPct: 0, paymentMethodNote: 'TT Import', ...DEFAULT_AUDIT }
    ],
    'customer-category': customerCategories,
    'customer-type': [
      { id: 'ctyp-1', code: 'CTYP-LKPP', name: 'B2G e-Katalog LKPP', status: 'Active', pricingTier: 'e-Katalog LKPP Nasional', requiresContract: true, description: 'Pengadaan pemerintah melalui e-Purchasing Katalog Elektronik LKPP.', ...DEFAULT_AUDIT },
      { id: 'ctyp-2', code: 'CTYP-B2B', name: 'B2B Reguler Fasyankes', status: 'Active', pricingTier: 'Hospital Standard', requiresContract: false, description: 'Penjualan reguler ke RS Swasta, Klinik, dan Laboratorium.', ...DEFAULT_AUDIT },
      { id: 'ctyp-3', code: 'CTYP-KSO', name: 'B2B KSO / Kontrak Payung', status: 'Active', pricingTier: 'Hospital Tier 1 (VIP)', requiresContract: true, description: 'Kerja Sama Operasional penempatan alat & komitmen reagen/BMHP.', ...DEFAULT_AUDIT },
      { id: 'ctyp-4', code: 'CTYP-DIST', name: 'Sub-Distributor Resmi', status: 'Active', pricingTier: 'Distributor / Reseller', requiresContract: true, description: 'Penyaluran B2B ke distributor daerah pemilik SDAK/IDAK.', ...DEFAULT_AUDIT }
    ],
    'customer-payment-term': [
      { id: 'cptm-cod', code: 'TOP-COD', name: 'COD / CBD', status: 'Active', netDays: 0, channelScope: 'Klinik / Apotek / Retail', gracePeriodDays: 0, ...DEFAULT_AUDIT },
      { id: 'cptm-14', code: 'TOP-NET14', name: 'NET 14', status: 'Active', netDays: 14, channelScope: 'Rumah Sakit Swasta Reguler', gracePeriodDays: 3, ...DEFAULT_AUDIT },
      { id: 'cptm-30', code: 'TOP-NET30', name: 'NET 30', status: 'Active', netDays: 30, channelScope: 'Semua Kanal Penjualan', gracePeriodDays: 7, ...DEFAULT_AUDIT },
      { id: 'cptm-45', code: 'TOP-NET45', name: 'NET 45', status: 'Active', netDays: 45, channelScope: 'e-Katalog LKPP / Pemerintah', gracePeriodDays: 14, ...DEFAULT_AUDIT },
      { id: 'cptm-60', code: 'TOP-NET60', name: 'NET 60', status: 'Active', netDays: 60, channelScope: 'e-Katalog LKPP / Pemerintah', gracePeriodDays: 14, ...DEFAULT_AUDIT }
    ],
    'warehouse-zone': [
      { id: 'whz-1', code: 'WH-JKT-REL', name: 'Gudang Utama Jakarta — Zona Released AC', status: 'Active', companyName: 'PT Anugrahmitra Selaras', branchName: 'Kantor Pusat Jakarta', warehouseName: 'Gudang Distribusi Utama CDAKB', cdakbZone: 'RELEASED (Siap Kirim)', temperatureRange: 'Ruang Sejuk AC (15°C - 25°C)', picWarehouse: 'Ahmad Fauzi', ...DEFAULT_AUDIT },
      { id: 'whz-2', code: 'WH-JKT-CLD', name: 'Gudang Utama Jakarta — Cold Room 01', status: 'Active', companyName: 'PT Anugrahmitra Selaras', branchName: 'Kantor Pusat Jakarta', warehouseName: 'Gudang Distribusi Utama CDAKB', cdakbZone: 'COLD CHAIN 2°C - 8°C', temperatureRange: 'Cold Chain (2°C - 8°C)', picWarehouse: 'Ahmad Fauzi', ...DEFAULT_AUDIT },
      { id: 'whz-3', code: 'WH-JKT-QRN', name: 'Gudang Utama Jakarta — Ruang Karantina QC', status: 'Active', companyName: 'PT Anugrahmitra Selaras', branchName: 'Kantor Pusat Jakarta', warehouseName: 'Gudang Distribusi Utama CDAKB', cdakbZone: 'QUARANTINE (Karantina QC)', temperatureRange: 'Ruang Sejuk AC (15°C - 25°C)', picWarehouse: 'Hendra Setiawan', ...DEFAULT_AUDIT },
      { id: 'whz-4', code: 'WH-JKT-RCL', name: 'Gudang Utama Jakarta — Ruang Recall & Reject Terkunci', status: 'Active', companyName: 'PT Anugrahmitra Selaras', branchName: 'Kantor Pusat Jakarta', warehouseName: 'Gudang Distribusi Utama CDAKB', cdakbZone: 'REJECT / RECALL (Terkunci)', temperatureRange: 'Suhu Kamar (< 30°C)', picWarehouse: 'apt. Dewi Kartika', ...DEFAULT_AUDIT }
    ]
  };
}

/** Sample data operasional lengkap untuk pengujian instan seluruh submenu Master Database di Fase 1 & 2. */
export function buildSampleTestingRecords(actorName: string): Record<string, GenericMasterRecord[]> {
  const now = new Date().toISOString();
  const meta = {
    createdBy: actorName,
    createdAt: now,
    approvedBy: actorName,
    approvedAt: now,
    approvalStatus: 'Approved' as const
  };
  return {
    'principal-master': [
      { id: 'smp-prn-1', code: 'PRN-0001', name: 'PT Anugrahmitra Selaras — Remedi Division', status: 'Active', principalType: 'Pemilik Izin Edar Nasional', originCountry: 'Indonesia', isoCertNo: 'ISO-13485-ID-2026-01', loaNumber: 'INTERNAL-BRAND-AMS', loaExpiryDate: '2029-12-31', contactPerson: 'apt. Dewi Kartika', email: 'ra@remediams.com', ...meta },
      { id: 'smp-prn-2', code: 'PRN-0002', name: 'Dongmun Co., Ltd.', status: 'Active', principalType: 'Global Manufacturer (Impor AKL)', originCountry: 'Korea Selatan', isoCertNo: 'KR-ISO13485-88210', loaNumber: 'LOA-DM-AMS-2026', loaExpiryDate: '2031-06-30', contactPerson: 'Kim Min-Jae', email: 'export@dongmun.co.kr', ...meta },
      { id: 'smp-prn-3', code: 'PRN-0003', name: 'Ningbo Scientz Biotechnology Co., Ltd.', status: 'Active', principalType: 'Global Manufacturer (Impor AKL)', originCountry: 'Tiongkok', isoCertNo: 'TUV-ISO13485-99102', loaNumber: 'LOA-SCZ-AMS-2026', loaExpiryDate: '2028-12-31', contactPerson: 'Li Wei', email: 'intl@scientz.com', ...meta }
    ],
    'supplier-master': [
      { id: 'smp-sup-1', code: 'SUP-0001', name: 'PT Medika Manufaktur Nusantara', status: 'Active', supplierType: 'Pabrikan Dalam Negeri (CPAKB)', npwp: '01.882.991.2-054.000', nib: '9120300881921', taxStatus: 'PKP', businessLicense: 'SDAK-ID-2025-0091', cdakbCertificate: 'CDAKB-KMK-2025-441', contactPerson: 'Ir. Bambang Suryono', phoneNumber: '021-89901122', email: 'sales@medikamanufaktur.co.id', businessAddress: 'Kawasan Industri Jababeka Tahap II Blok EE-4, Cikarang, Bekasi', billingAddress: 'Kawasan Industri Jababeka Tahap II Blok EE-4, Cikarang, Bekasi', bankName: 'Bank Mandiri', bankAccountNumber: '1560009918271', accountHolder: 'PT Medika Manufaktur Nusantara', paymentTerm: 'NET 30', creditLimit: 1500000000, contractStartDate: '2026-01-01', contractEndDate: '2028-12-31', ...meta },
      { id: 'smp-sup-2', code: 'SUP-0002', name: 'Dongmun Medical Systems Korea', status: 'Active', supplierType: 'Prinsipal Resmi Luar Negeri', npwp: 'OVERSEAS-KR-8812', nib: '-', taxStatus: 'Overseas / Import Vendor', businessLicense: 'MFDS-KR-DM5125', cdakbCertificate: 'ISO 13485:2016 Verified', contactPerson: 'Kim Min-Jae', phoneNumber: '+82-31-907-5125', email: 'export@dongmun.co.kr', businessAddress: 'Ilsan-donggu, Goyang-si, Gyeonggi-do, Republic of Korea', billingAddress: 'Ilsan-donggu, Goyang-si, Gyeonggi-do, Republic of Korea', bankName: 'Woori Bank Seoul', bankAccountNumber: '1005-882-991021', accountHolder: 'Dongmun Co., Ltd.', paymentTerm: 'NET 60', creditLimit: 3000000000, contractStartDate: '2026-01-01', contractEndDate: '2031-06-30', ...meta }
    ],
    'supplier-contact': [
      { id: 'smp-scon-1', code: 'SCON-0001', name: 'apt. Rina Wulandari, S.Farm', status: 'Active', supplierName: 'PT Medika Manufaktur Nusantara', roleTitle: 'Penanggung Jawab Teknis (PJT)', phone: '0812-8899-1122', email: 'rina.pjt@medikamanufaktur.co.id', isPrimary: true, ...meta },
      { id: 'smp-scon-2', code: 'SCON-0002', name: 'Yusuf Hidayat', status: 'Active', supplierName: 'PT Medika Manufaktur Nusantara', roleTitle: 'Finance & Billing', phone: '0813-7766-5544', email: 'ar@medikamanufaktur.co.id', isPrimary: false, ...meta }
    ],
    'supplier-bank-account': [
      { id: 'smp-sbnk-1', code: 'SBNK-0001', name: 'PT Medika Manufaktur Nusantara', status: 'Active', supplierName: 'PT Medika Manufaktur Nusantara', bankName: 'Bank Mandiri KCP Cikarang', accountNumber: '1560009918271', currency: 'IDR', swiftCode: 'BMRIIDJA', isPrimary: true, ...meta }
    ],
    'supplier-address': [
      { id: 'smp-sadr-1', code: 'SADR-0001', name: 'Pabrik & Gudang Cikarang', status: 'Active', supplierName: 'PT Medika Manufaktur Nusantara', addressType: 'Factory / Plant', country: 'Indonesia', city: 'Bekasi, Jawa Barat', fullAddress: 'Kawasan Industri Jababeka Tahap II Blok EE-4, Cikarang, Bekasi 17530', ...meta }
    ],
    'supplier-document': [
      { id: 'smp-sdoc-1', code: 'SDOC-0001', name: 'CDAKB-KMK-2025-441', status: 'Active', supplierName: 'PT Medika Manufaktur Nusantara', docType: 'Sertifikat CDAKB', issuedBy: 'Kementerian Kesehatan RI', expiryDate: '2030-05-20', fileUrl: 'https://regalkes.kemkes.go.id', ...meta }
    ],
    'supplier-contract': [
      { id: 'smp-sctr-1', code: 'SCTR-0001', name: 'Perjanjian Pasokan Tahunan BMHP Steril 2026-2028', status: 'Active', supplierName: 'PT Medika Manufaktur Nusantara', contractType: 'Annual Supply Agreement', startDate: '2026-01-01', endDate: '2028-12-31', leadTimeDays: 7, targetValue: 2500000000, ...meta }
    ],
    'customer-master': [
      { id: 'smp-cust-1', code: 'CUST-0001', name: 'RSUP Nasional Dr. Cipto Mangunkusumo (RSCM)', status: 'Active', customerCategory: 'Rumah Sakit Pemerintah', customerType: 'B2G e-Katalog LKPP', customerGroup: 'RS Vertikal Kemenkes RI', npwp: '00.123.456.7-071.000', nib: '8120001928111', customerLicense: 'IZIN-RS-KMK-KELAS-A-001', customerTaxStatus: 'Pemungut Bendahara Pemerintah (020)', picName: 'dr. Hendra Wijaya, M.Kes (PPK Alkes)', phone: '021-1500135', email: 'ulp.alkes@rscm.co.id', province: 'DKI Jakarta', city: 'Jakarta Pusat', district: 'Senen', postalCode: '10430', billingAddress: 'Gedung Administrasi Lt. 3, Jl. Diponegoro No. 71, Jakarta Pusat', shippingAddress: 'Gudang Instalasi Farmasi Pusat RSCM, Jl. Diponegoro No. 71, Jakarta Pusat', creditLimit: 2000000000, paymentTerm: 'NET 45', salesArea: 'Jabodetabek 1', assignedSalesPerson: 'Farhan Maulana', ...meta },
      { id: 'smp-cust-2', code: 'CUST-0002', name: 'RS Pondok Indah — Puri Indah', status: 'Active', customerCategory: 'Rumah Sakit Swasta', customerType: 'B2B Reguler Fasyankes', customerGroup: 'RSPI Group', npwp: '01.554.332.1-038.000', nib: '9120102938471', customerLicense: 'SIO-RS-DKI-2024-882', customerTaxStatus: 'PKP (010)', picName: 'apt. Melisa Putri, S.Farm', phone: '021-25695200', email: 'purchasing.alkes@rspondokindah.co.id', province: 'DKI Jakarta', city: 'Jakarta Barat', district: 'Kembangan', postalCode: '11610', billingAddress: 'Jl. Puri Indah Raya Blok S-2, Kembangan, Jakarta Barat', shippingAddress: 'Loading Dock Farmasi Basement 1, RSPI Puri Indah, Jakarta Barat', creditLimit: 1200000000, paymentTerm: 'NET 30', salesArea: 'Jabodetabek 2', assignedSalesPerson: 'Farhan Maulana', ...meta },
      { id: 'smp-cust-3', code: 'CUST-0003', name: 'Laboratorium Klinik Pramita Utama Surabaya', status: 'Active', customerCategory: 'Laboratorium', customerType: 'B2B KSO / Kontrak Payung', customerGroup: 'Pramita Lab Network', npwp: '02.441.882.9-609.000', nib: '9120208817261', customerLicense: 'IZIN-LAB-JATIM-2025-119', customerTaxStatus: 'PKP (010)', picName: 'dr. Arif Rahman, Sp.PK', phone: '031-5021990', email: 'logistik.sby@pramita.co.id', province: 'Jawa Timur', city: 'Surabaya', district: 'Gubeng', postalCode: '60281', billingAddress: 'Jl. Rayajemursari No. 76, Surabaya', shippingAddress: 'Gudang Reagen Cold-Chain Lt. 1, Jl. Adityawarman No. 73, Surabaya', creditLimit: 750000000, paymentTerm: 'NET 30', salesArea: 'Jawa Timur', assignedSalesPerson: 'Sales & Medical Representative', ...meta }
    ],
    'customer-contact': [
      { id: 'smp-ccon-1', code: 'CCON-0001', name: 'dr. Hendra Wijaya, M.Kes', status: 'Active', customerName: 'RSUP Nasional Dr. Cipto Mangunkusumo (RSCM)', departmentRole: 'Pejabat Pembuat Komitmen (PPK) / ULP', phone: '0811-9900-135', email: 'ulp.alkes@rscm.co.id', isPrimary: true, ...meta },
      { id: 'smp-ccon-2', code: 'CCON-0002', name: 'apt. Melisa Putri, S.Farm', status: 'Active', customerName: 'RS Pondok Indah — Puri Indah', departmentRole: 'Kepala Instalasi Farmasi', phone: '0812-8000-5200', email: 'purchasing.alkes@rspondokindah.co.id', isPrimary: true, ...meta }
    ],
    'customer-address': [
      { id: 'smp-cadr-1', code: 'CADR-0001', name: 'Kantor Pusat RSCM Diponegoro', status: 'Active', customerName: 'RSUP Nasional Dr. Cipto Mangunkusumo (RSCM)', province: 'DKI Jakarta', city: 'Jakarta Pusat', district: 'Senen', postalCode: '10430', fullAddress: 'Jl. Pangeran Diponegoro No. 71, Kenari, Kec. Senen, Kota Jakarta Pusat 10430', ...meta }
    ],
    'customer-billing-address': [
      { id: 'smp-cbil-1', code: 'CBIL-0001', name: 'Loket Verifikasi Anggaran & Bendahara RSCM', status: 'Active', customerName: 'RSUP Nasional Dr. Cipto Mangunkusumo (RSCM)', recipientFinancePic: 'Bendahara Pengeluaran RSCM', billingEmail: 'keuangan@rscm.co.id', invoiceExchangeSchedule: 'Senin - Kamis 08:30 - 14:00 WIB', fullAddress: 'Gedung Administrasi Lt. 3, Jl. Diponegoro No. 71, Jakarta Pusat', ...meta }
    ],
    'customer-shipping-address': [
      { id: 'smp-cshp-1', code: 'CSHP-0001', name: 'Gudang Farmasi Pusat RSCM', status: 'Active', customerName: 'RSUP Nasional Dr. Cipto Mangunkusumo (RSCM)', receivingPic: 'apt. Eko Prasetyo', receivingPhone: '021-31930808', city: 'Jakarta Pusat, DKI Jakarta', fullAddress: ' Area Penerimaan Logistik Medis RSCM, Jl. Diponegoro No. 71', coldChainReady: true, isDefault: true, ...meta },
      { id: 'smp-cshp-2', code: 'CSHP-0002', name: 'Gedung RSCM Kirana (Mata & Bedah Mikro)', status: 'Active', customerName: 'RSUP Nasional Dr. Cipto Mangunkusumo (RSCM)', receivingPic: 'Ns. Ratna Sari', receivingPhone: '021-31900001', city: 'Jakarta Pusat, DKI Jakarta', fullAddress: 'Jl. Kimia No. 8, Pegangsaan, Menteng, Jakarta Pusat', coldChainReady: false, isDefault: false, ...meta }
    ],
    'customer-tax-profile': [
      { id: 'smp-ctax-1', code: 'CTAX-0001', name: 'RSUP Nasional Dr. Cipto Mangunkusumo', status: 'Active', customerName: 'RSUP Nasional Dr. Cipto Mangunkusumo (RSCM)', npwp16: '0001234567071000', pkpStatus: 'Pemungut Bendahara Pemerintah', efakturCode: '020', taxRegisteredAddress: 'Jl. Pangeran Diponegoro No. 71, Jakarta Pusat', ...meta }
    ],
    'customer-credit-limit': [
      { id: 'smp-ccrd-1', code: 'CCRD-0001', name: 'Plafon e-Katalog RSCM 2026', status: 'Active', customerName: 'RSUP Nasional Dr. Cipto Mangunkusumo (RSCM)', approvedCreditLimit: 2000000000, currentExposure: 345000000, maxOverdueDays: 30, holdOnExceed: true, ...meta }
    ],
    'customer-documents': [
      { id: 'smp-cdoc-1', code: 'CDOC-0001', name: 'IZIN-RS-KMK-KELAS-A-001', status: 'Active', customerName: 'RSUP Nasional Dr. Cipto Mangunkusumo (RSCM)', docType: 'Izin Operasional RS / Klinik', expiryDate: '2029-11-30', verificationStatus: 'Terverifikasi PJT', fileUrl: 'https://sirs.kemkes.go.id', ...meta }
    ],
    'product-conversion': [
      { id: 'smp-conv-1', code: 'CONV-0001', name: 'Surgical Mask 3-Ply (Carton ke Box)', status: 'Active', productSku: 'REF-DH-V6-010', fromUom: 'Carton', toUom: 'box', conversionFactor: 40, appliesTo: 'Purchase & Sales', ...meta }
    ],
    'product-barcode': [
      { id: 'smp-bcod-1', code: 'BCOD-0001', name: '8997026000109', status: 'Active', productSku: 'REF-DH-V6-010', barcodeType: 'EAN-13', uomCode: 'box', isPrimary: true, ...meta }
    ],
    'product-packaging': [
      { id: 'smp-pkg-1', code: 'PKG-0001', name: 'Inner Box Dispenser 50 Pcs Masker Medis', status: 'Active', productSku: 'REF-DH-V6-010', packagingLevel: 'Secondary / Inner Box', qtyPerPack: 50, dimensionsCm: '19 x 10 x 9 cm', grossWeightGram: 220, sterileBarrier: false, ...meta }
    ],
    'product-batch-config': [
      { id: 'smp-bch-1', code: 'BCH-0001', name: 'Kontrol Batch Wajib BMHP Steril', status: 'Active', productSku: 'BMHP Steril (Seluruh SKU)', batchFormatPattern: 'LOT-YYYYMM-XXXX', mandatoryOnGrn: true, mandatoryOnDo: true, coaRequired: true, ...meta }
    ],
    'product-expiry-config': [
      { id: 'smp-exp-1', code: 'EXP-0001', name: 'Kebijakan FEFO Standar Rumah Sakit', status: 'Active', productSku: 'BMHP & Reagen IVD', allocationMethod: 'FEFO (First Expired First Out)', minMonthsInbound: 18, minMonthsOutbound: 6, autoLockDaysBeforeEd: 30, ...meta }
    ],
    'product-serial-config': [
      { id: 'smp-ser-1', code: 'SER-0001', name: 'Pelacakan Serial & Kalibrasi X-Ray / Modalitas', status: 'Active', productSku: 'DM-3125 / MTA-100 / Star-V17', captureStage: 'Inbound GRN & Outbound DO', warrantyMonths: 12, calibrationMonths: 12, requiresBast: true, ...meta }
    ]
  };
}
