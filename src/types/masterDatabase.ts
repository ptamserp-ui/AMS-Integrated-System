export type MasterRecordStatus = 'Active' | 'Inactive' | 'Discontinued' | 'Archived';

export type MasterApprovalStatus = 'Approved' | 'Pending Approval' | 'Rejected' | 'Draft';

export type MasterGroupId =
  | 'overview'
  | 'master-product'
  | 'master-supplier'
  | 'master-customer'
  | 'master-documents'
  | 'master-governance';

export type MasterSubmenuId =
  // Overview
  | 'dashboard'
  // A. Master Product (15)
  | 'product-master'
  | 'product-category'
  | 'product-sub-category'
  | 'product-brand'
  | 'product-type'
  | 'product-specification'
  | 'product-uom'
  | 'product-conversion'
  | 'product-barcode'
  | 'product-packaging'
  | 'product-batch-config'
  | 'product-expiry-config'
  | 'product-serial-config'
  | 'product-tax-category'
  | 'product-status'
  // B. Master Principal / Supplier (9)
  | 'principal-master'
  | 'supplier-master'
  | 'supplier-category'
  | 'supplier-contact'
  | 'supplier-bank-account'
  | 'supplier-address'
  | 'supplier-document'
  | 'supplier-contract'
  | 'supplier-payment-term'
  // C. Master Customer (11)
  | 'customer-master'
  | 'customer-category'
  | 'customer-type'
  | 'customer-contact'
  | 'customer-address'
  | 'customer-billing-address'
  | 'customer-shipping-address'
  | 'customer-tax-profile'
  | 'customer-credit-limit'
  | 'customer-payment-term'
  | 'customer-documents'
  // D. Master Documents (Moved from Internal Document)
  | 'master-documents'
  // E. Warehouse, Code Config, Approval, Audit & Schema/ERD
  | 'warehouse-zone'
  | 'code-governance'
  | 'schema-erd';

export interface MasterAuditMeta {
  createdBy: string;
  createdAt: string;
  modifiedBy?: string;
  modifiedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  approvalStatus: MasterApprovalStatus;
  rejectionReason?: string;
}

export interface MasterFieldChange {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
}

export interface MasterAuditEntry {
  id: string;
  timestamp: string;
  submenuId: MasterSubmenuId;
  submenuLabel: string;
  recordId: string;
  recordCode: string;
  recordName: string;
  action:
    | 'CREATE'
    | 'UPDATE'
    | 'ARCHIVE'
    | 'RESTORE'
    | 'DELETE'
    | 'APPROVE'
    | 'REJECT'
    | 'IMPORT'
    | 'BULK_UPDATE'
    | 'SYNC_CMS';
  actorName: string;
  actorRole: string;
  changes: MasterFieldChange[];
}

export interface MasterCodeFormatRule {
  submenuId: MasterSubmenuId;
  label: string;
  prefix: string;
  separator: '-' | '/' | '';
  includeYear: boolean;
  padDigits: number;
  nextSequence: number;
  requiresApproval: boolean;
}

/** Atribut ERP lanjutan untuk Master Product yang ditautkan 1-ke-1 ke ProdukKatalog (`product_catalog`). */
export interface MasterProductErpOverlay extends MasterAuditMeta {
  catalogProductId: string;
  productIdCode: string; // Auto-generated Product ID (mis. PRD-0001)
  skuCode: string;
  subCategory: string;
  brand: string;
  productType: string;
  principalName: string;
  supplierName: string;
  requiresNie: boolean;
  nieType: 'AKL' | 'AKD' | 'PKRT' | 'Non-Alkes / Tidak Wajib NIE';
  nieHolderName: string;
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
  certificateUrl: string;
  datasheetUrl: string;
  companyCode: string;
  branchCode: string;
  defaultWarehouseCode: string;
  productStatus: MasterRecordStatus;
}

/** View gabungan Master Product (ProdukKatalog + MasterProductErpOverlay + Status CMS Website). */
export interface MasterProductUnified extends MasterProductErpOverlay {
  id: string; // sama dengan ProdukKatalog.id
  productName: string;
  productDescription: string;
  category: string;
  regulatoryCategory: string;
  riskClass: string;
  manufacturer: string;
  originCountry: string;
  registrationNumber: string;
  registrationStatus: string;
  displayPrice: string;
  verifiedEcommercePrice?: number;
  verifiedShippingWeightGram?: number;
  productImageUrl: string;
  galleryImageUrls: string[];
  tkdn: string;
  lkppUrl: string;
  variantCount: number;
  cmsVisible: boolean;
  publishedOnWebsite: boolean;
  usedInTransactions: boolean;
  transactionRefs: string[];
}

export type MasterFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'currency'
  | 'date'
  | 'select'
  | 'boolean'
  | 'email'
  | 'phone'
  | 'url';

export interface MasterFieldSchema {
  key: string;
  label: string;
  type: MasterFieldType;
  required?: boolean;
  unique?: boolean;
  options?: string[];
  /** Jika diisi, opsi dropdown ditarik dinamis dari submenu referensi lain + fallback `options`. */
  optionsFromSubmenu?: MasterSubmenuId;
  optionsLabelKey?: string;
  placeholder?: string;
  section?: string;
  showInTable?: boolean;
  helpText?: string;
}

export interface GenericMasterRecord extends MasterAuditMeta {
  id: string;
  code: string;
  name: string;
  status: MasterRecordStatus;
  companyCode?: string;
  branchCode?: string;
  usedInTransactions?: boolean;
  [key: string]: unknown;
}

export interface MasterSubmenuDefinition {
  id: MasterSubmenuId;
  groupId: MasterGroupId;
  numberLabel: string;
  label: string;
  shortLabel: string;
  description: string;
  dbTableName: string;
  apiEndpoint: string;
  defaultPrefix: string;
  requiresApprovalByDefault: boolean;
  codeFieldLabel: string;
  nameFieldLabel: string;
  fields: MasterFieldSchema[];
}

export interface MasterDatabasePersistedState {
  version: number;
  codeRules: Record<string, MasterCodeFormatRule>;
  productOverlays: Record<string, MasterProductErpOverlay>;
  collections: Record<string, GenericMasterRecord[]>;
  auditLogs: MasterAuditEntry[];
}
