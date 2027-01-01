-- =====================================================================
-- AMS INTEGRATED SYSTEM - ENTERPRISE MASTER DATABASE POSTGRESQL 16 DDL
-- Modul: MASTER DATABASE (Distributor Alat Kesehatan Indonesia - CDAKB & ISO 13485)
-- Prinsip: Normalisasi 3NF, Primary/Foreign Key, Unique Constraints,
--          Referential Integrity (ON DELETE RESTRICT untuk transaksi),
--          Soft Delete (deleted_at), Maker-Checker Approval, Audit Log,
--          Multi-Company, Multi-Branch, Multi-Warehouse, & RBAC.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE SCHEMA IF NOT EXISTS master_db;

-- =====================================================================
-- 0. MULTI-ENTITY, CODE GOVERNANCE, RBAC & AUDIT INFRASTRUCTURE
-- =====================================================================

CREATE TABLE master_db.mst_companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_code VARCHAR(32) NOT NULL UNIQUE,
    company_name VARCHAR(200) NOT NULL,
    npwp VARCHAR(32) NOT NULL,
    nib VARCHAR(32),
    sdak_license_no VARCHAR(100),
    cdakb_certificate_no VARCHAR(100),
    head_office_address TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE master_db.mst_branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES master_db.mst_companies(id) ON DELETE RESTRICT,
    branch_code VARCHAR(32) NOT NULL,
    branch_name VARCHAR(160) NOT NULL,
    province VARCHAR(100) NOT NULL,
    city VARCHAR(100) NOT NULL,
    address TEXT NOT NULL,
    pjt_name VARCHAR(150),
    branch_license_no VARCHAR(100),
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    UNIQUE (company_id, branch_code)
);

CREATE TABLE master_db.mst_warehouses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES master_db.mst_companies(id) ON DELETE RESTRICT,
    branch_id UUID NOT NULL REFERENCES master_db.mst_branches(id) ON DELETE RESTRICT,
    warehouse_code VARCHAR(32) NOT NULL,
    warehouse_name VARCHAR(160) NOT NULL,
    warehouse_type VARCHAR(48) NOT NULL CHECK (warehouse_type IN ('Main Distribution', 'Cold Chain', 'Quarantine', 'Return & Recall', 'Transit')),
    pic_warehouse VARCHAR(120) NOT NULL,
    address TEXT NOT NULL,
    cdakb_verified BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    UNIQUE (company_id, warehouse_code)
);

CREATE TABLE master_db.mst_warehouse_zones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    warehouse_id UUID NOT NULL REFERENCES master_db.mst_warehouses(id) ON DELETE RESTRICT,
    zone_code VARCHAR(32) NOT NULL,
    zone_name VARCHAR(120) NOT NULL,
    cdakb_zone_status VARCHAR(32) NOT NULL CHECK (cdakb_zone_status IN ('RELEASED', 'QUARANTINE', 'REJECT', 'RETURN', 'RECALL')),
    temp_min_c NUMERIC(5, 2) NOT NULL,
    temp_max_c NUMERIC(5, 2) NOT NULL,
    humidity_max_pct NUMERIC(5, 2) DEFAULT 75.00,
    allow_picking BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    UNIQUE (warehouse_id, zone_code)
);

CREATE TABLE master_db.mst_code_sequences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES master_db.mst_companies(id) ON DELETE RESTRICT,
    entity_key VARCHAR(64) NOT NULL UNIQUE,
    prefix VARCHAR(24) NOT NULL,
    separator VARCHAR(4) NOT NULL DEFAULT '-',
    include_year BOOLEAN NOT NULL DEFAULT FALSE,
    pad_digits SMALLINT NOT NULL DEFAULT 4 CHECK (pad_digits BETWEEN 2 AND 10),
    last_number BIGINT NOT NULL DEFAULT 0,
    requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
    updated_by VARCHAR(100) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE master_db.mst_rbac_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id VARCHAR(64) NOT NULL,
    entity_group VARCHAR(64) NOT NULL,
    can_view BOOLEAN NOT NULL DEFAULT TRUE,
    can_create BOOLEAN NOT NULL DEFAULT FALSE,
    can_update BOOLEAN NOT NULL DEFAULT FALSE,
    can_delete BOOLEAN NOT NULL DEFAULT FALSE,
    can_archive BOOLEAN NOT NULL DEFAULT FALSE,
    can_approve BOOLEAN NOT NULL DEFAULT FALSE,
    can_import BOOLEAN NOT NULL DEFAULT FALSE,
    can_export BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (role_id, entity_group)
);

CREATE TABLE master_db.mst_approval_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_key VARCHAR(64) NOT NULL,
    record_id UUID NOT NULL,
    record_code VARCHAR(64) NOT NULL,
    action_type VARCHAR(24) NOT NULL CHECK (action_type IN ('CREATE', 'UPDATE', 'ARCHIVE', 'CREDIT_LIMIT', 'REGULATORY_CHANGE')),
    payload_before JSONB,
    payload_after JSONB NOT NULL,
    approval_status VARCHAR(24) NOT NULL DEFAULT 'Pending' CHECK (approval_status IN ('Pending', 'Approved', 'Rejected')),
    maker_by VARCHAR(100) NOT NULL,
    maker_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    checker_by VARCHAR(100),
    checker_at TIMESTAMPTZ,
    checker_note TEXT
);

CREATE TABLE master_db.mst_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES master_db.mst_companies(id) ON DELETE RESTRICT,
    entity_key VARCHAR(64) NOT NULL,
    record_id VARCHAR(100) NOT NULL,
    record_code VARCHAR(100) NOT NULL,
    action VARCHAR(32) NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'ARCHIVE', 'RESTORE', 'DELETE', 'APPROVE', 'REJECT', 'IMPORT', 'BULK_UPDATE')),
    changed_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
    actor_username VARCHAR(100) NOT NULL,
    actor_role VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================================
-- 1. MASTER PRODUCT (15 SUBMENU NORMALIZED TABLES)
-- =====================================================================

-- 1.2 Product Category (dilengkapi matriks kebijakan regulasi Alkes Indonesia)
CREATE TABLE master_db.mst_product_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES master_db.mst_companies(id) ON DELETE RESTRICT,
    category_code VARCHAR(32) NOT NULL UNIQUE,
    category_name VARCHAR(150) NOT NULL,
    regulatory_group VARCHAR(64) NOT NULL, -- Elektromedik Radiasi, Non-Radiasi, Steril, Non-Steril, IVD, Non-Alkes
    requires_nie BOOLEAN NOT NULL DEFAULT TRUE,
    default_risk_class VARCHAR(16) CHECK (default_risk_class IN ('Kelas A', 'Kelas B', 'Kelas C', 'Kelas D', 'Non-Alkes')),
    default_batch_tracking BOOLEAN NOT NULL DEFAULT TRUE,
    default_expiry_tracking BOOLEAN NOT NULL DEFAULT TRUE,
    default_serial_tracking BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_by VARCHAR(100),
    approved_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

-- 1.3 Product Sub Category
CREATE TABLE master_db.mst_product_sub_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES master_db.mst_product_categories(id) ON DELETE RESTRICT,
    sub_category_code VARCHAR(32) NOT NULL UNIQUE,
    sub_category_name VARCHAR(150) NOT NULL,
    clinical_department VARCHAR(100), -- ICU, UGD, OK/Bedah, Radiologi, Laboratorium
    description TEXT,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 1.4 Product Brand
CREATE TABLE master_db.mst_product_brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_code VARCHAR(32) NOT NULL UNIQUE,
    brand_name VARCHAR(150) NOT NULL UNIQUE,
    manufacturer_name VARCHAR(200),
    origin_country VARCHAR(80) NOT NULL DEFAULT 'Indonesia',
    logo_url TEXT,
    is_own_brand BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 1.5 Product Type
CREATE TABLE master_db.mst_product_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type_code VARCHAR(32) NOT NULL UNIQUE,
    type_name VARCHAR(120) NOT NULL, -- Capital Equipment, BMHP / Disposable, Instrument, Reagent IVD, Sparepart
    inventory_track CHAR(1) NOT NULL DEFAULT 'A' CHECK (inventory_track IN ('A', 'B')),
    requires_nie BOOLEAN NOT NULL DEFAULT TRUE,
    requires_calibration BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 1.7 Product Unit of Measure (UOM)
CREATE TABLE master_db.mst_uoms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uom_code VARCHAR(24) NOT NULL UNIQUE,
    uom_name VARCHAR(80) NOT NULL,
    uom_type VARCHAR(32) NOT NULL DEFAULT 'Quantity' CHECK (uom_type IN ('Quantity', 'Packaging', 'Volume', 'Weight', 'Set')),
    decimal_precision SMALLINT NOT NULL DEFAULT 0 CHECK (decimal_precision BETWEEN 0 AND 4),
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 1.14 Product Tax Category
CREATE TABLE master_db.mst_tax_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tax_code VARCHAR(32) NOT NULL UNIQUE,
    tax_name VARCHAR(120) NOT NULL,
    vat_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 11.00,
    withholding_pph22_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    efaktur_prefix VARCHAR(8) NOT NULL DEFAULT '010',
    regulation_ref VARCHAR(160),
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 1.15 Product Status
CREATE TABLE master_db.mst_product_statuses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    status_code VARCHAR(32) NOT NULL UNIQUE,
    status_name VARCHAR(80) NOT NULL, -- Active, Inactive, Discontinued, Pending NIE, Quarantine Hold
    allow_purchase BOOLEAN NOT NULL DEFAULT TRUE,
    allow_sales BOOLEAN NOT NULL DEFAULT TRUE,
    allow_website_display BOOLEAN NOT NULL DEFAULT TRUE,
    badge_tone VARCHAR(24) NOT NULL DEFAULT 'emerald',
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- =====================================================================
-- 2. MASTER PRINCIPAL / SUPPLIER (9 SUBMENU NORMALIZED TABLES)
-- =====================================================================

-- 2.3 Supplier Category
CREATE TABLE master_db.mst_supplier_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_code VARCHAR(32) NOT NULL UNIQUE,
    category_name VARCHAR(120) NOT NULL, -- Prinsipal Luar Negeri, Pabrikan Dalam Negeri (CPAKB), Distributor Resmi, Vendor Kalibrasi
    requires_cdakb_or_iso BOOLEAN NOT NULL DEFAULT TRUE,
    audit_cycle_months SMALLINT NOT NULL DEFAULT 12,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.9 & 3.10 Shared Payment Term Master (Supplier & Customer Payment Term)
CREATE TABLE master_db.mst_payment_terms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    term_code VARCHAR(32) NOT NULL UNIQUE,
    term_name VARCHAR(120) NOT NULL,
    applies_to VARCHAR(24) NOT NULL DEFAULT 'BOTH' CHECK (applies_to IN ('SUPPLIER', 'CUSTOMER', 'BOTH')),
    net_days INT NOT NULL DEFAULT 30 CHECK (net_days >= 0),
    early_discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    early_discount_days INT NOT NULL DEFAULT 0,
    description TEXT,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.1 Principal Master
CREATE TABLE master_db.mst_principals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    principal_code VARCHAR(32) NOT NULL UNIQUE,
    principal_name VARCHAR(200) NOT NULL,
    principal_type VARCHAR(48) NOT NULL CHECK (principal_type IN ('Global Manufacturer', 'Domestic Manufacturer (CPAKB)', 'NIE Holder', 'Exclusive Brand Owner')),
    origin_country VARCHAR(80) NOT NULL,
    iso13485_cert_no VARCHAR(100),
    cpakb_cert_no VARCHAR(100),
    loa_number VARCHAR(100),
    loa_expiry_date DATE,
    contact_person VARCHAR(120),
    email VARCHAR(160),
    phone VARCHAR(48),
    website VARCHAR(200),
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    approval_status VARCHAR(24) NOT NULL DEFAULT 'Approved' CHECK (approval_status IN ('Draft', 'Pending', 'Approved', 'Rejected')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_by VARCHAR(100),
    approved_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

-- 2.2 Supplier Master
CREATE TABLE master_db.mst_suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES master_db.mst_companies(id) ON DELETE RESTRICT,
    supplier_code VARCHAR(32) NOT NULL UNIQUE,
    supplier_name VARCHAR(200) NOT NULL,
    supplier_type VARCHAR(64) NOT NULL,
    category_id UUID REFERENCES master_db.mst_supplier_categories(id) ON DELETE RESTRICT,
    principal_id UUID REFERENCES master_db.mst_principals(id) ON DELETE SET NULL,
    npwp VARCHAR(32),
    nib VARCHAR(32),
    business_address TEXT NOT NULL,
    billing_address TEXT,
    contact_person VARCHAR(120),
    phone_number VARCHAR(48),
    email VARCHAR(160),
    website VARCHAR(200),
    bank_name VARCHAR(100),
    bank_account_number VARCHAR(64),
    account_holder VARCHAR(150),
    payment_term_id UUID REFERENCES master_db.mst_payment_terms(id) ON DELETE RESTRICT,
    credit_limit NUMERIC(18, 2) NOT NULL DEFAULT 0,
    tax_status VARCHAR(32) NOT NULL DEFAULT 'PKP' CHECK (tax_status IN ('PKP', 'Non-PKP', 'Overseas / Import')),
    business_license_no VARCHAR(120), -- SDAK / Izin Penyalur
    cdakb_certificate_no VARCHAR(120),
    cdakb_expiry_date DATE,
    contract_start_date DATE,
    contract_end_date DATE,
    quality_audit_status VARCHAR(48) NOT NULL DEFAULT 'Terkualifikasi',
    supplier_status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (supplier_status IN ('Active', 'Inactive', 'Archived', 'Blocked')),
    approval_status VARCHAR(24) NOT NULL DEFAULT 'Approved' CHECK (approval_status IN ('Draft', 'Pending', 'Approved', 'Rejected')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_by VARCHAR(100),
    approved_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

-- 2.4 Supplier Contact (Multi-contact per Supplier)
CREATE TABLE master_db.mst_supplier_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES master_db.mst_suppliers(id) ON DELETE RESTRICT,
    contact_code VARCHAR(32) NOT NULL UNIQUE,
    contact_name VARCHAR(150) NOT NULL,
    role_title VARCHAR(100) NOT NULL, -- Regulatory PIC, Key Account, Finance AP, Technical Support
    phone VARCHAR(48) NOT NULL,
    whatsapp VARCHAR(48),
    email VARCHAR(160),
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.5 Supplier Bank Account
CREATE TABLE master_db.mst_supplier_bank_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES master_db.mst_suppliers(id) ON DELETE RESTRICT,
    bank_code VARCHAR(32) NOT NULL UNIQUE,
    bank_name VARCHAR(120) NOT NULL,
    branch_office VARCHAR(120),
    swift_code VARCHAR(24),
    currency VARCHAR(8) NOT NULL DEFAULT 'IDR',
    account_number VARCHAR(64) NOT NULL,
    account_holder VARCHAR(160) NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT TRUE,
    approval_status VARCHAR(24) NOT NULL DEFAULT 'Approved' CHECK (approval_status IN ('Pending', 'Approved', 'Rejected')),
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_by VARCHAR(100),
    approved_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,
    UNIQUE (supplier_id, bank_name, account_number)
);

-- 2.6 Supplier Address
CREATE TABLE master_db.mst_supplier_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES master_db.mst_suppliers(id) ON DELETE RESTRICT,
    address_code VARCHAR(32) NOT NULL UNIQUE,
    address_type VARCHAR(32) NOT NULL CHECK (address_type IN ('Business', 'Billing', 'Factory', 'Warehouse Pickup')),
    country VARCHAR(80) NOT NULL DEFAULT 'Indonesia',
    province VARCHAR(100),
    city VARCHAR(100),
    postal_code VARCHAR(16),
    full_address TEXT NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.7 Supplier Document (Legalitas & Sertifikasi CDAKB / ISO 13485)
CREATE TABLE master_db.mst_supplier_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES master_db.mst_suppliers(id) ON DELETE RESTRICT,
    doc_code VARCHAR(32) NOT NULL UNIQUE,
    doc_type VARCHAR(64) NOT NULL CHECK (doc_type IN ('NPWP', 'NIB', 'SDAK / Izin Penyalur', 'CDAKB Certificate', 'ISO 13485:2016', 'CPAKB Certificate', 'Letter of Authorization (LoA)', 'GMP / CE / FDA')),
    document_number VARCHAR(120) NOT NULL,
    issued_by VARCHAR(150),
    issue_date DATE,
    expiry_date DATE,
    file_url TEXT,
    verification_status VARCHAR(32) NOT NULL DEFAULT 'Verified' CHECK (verification_status IN ('Pending', 'Verified', 'Expiring Soon', 'Expired')),
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2.8 Supplier Contract
CREATE TABLE master_db.mst_supplier_contracts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES master_db.mst_suppliers(id) ON DELETE RESTRICT,
    contract_code VARCHAR(32) NOT NULL UNIQUE,
    contract_title VARCHAR(200) NOT NULL,
    contract_type VARCHAR(64) NOT NULL CHECK (contract_type IN ('Exclusive Distributorship', 'Sub-Distributorship', 'Annual Supply Agreement', 'Consignment / KSO', 'After-Sales SLA')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    minimum_purchase_target NUMERIC(18, 2) DEFAULT 0,
    lead_time_days INT DEFAULT 14,
    file_url TEXT,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived', 'Expired')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- =====================================================================
-- 1.1 MASTER PRODUCT HEADER & DETAIL CONFIG TABLES (Depends on Principal/Supplier)
-- =====================================================================

CREATE TABLE master_db.mst_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES master_db.mst_companies(id) ON DELETE RESTRICT,
    catalog_product_id VARCHAR(100) UNIQUE, -- Kunci integrasi 2-arah ke product_catalog & CMS Website
    product_code VARCHAR(64) NOT NULL UNIQUE, -- SKU Utama (Unique Validation)
    product_name VARCHAR(255) NOT NULL,
    product_description TEXT,
    category_id UUID NOT NULL REFERENCES master_db.mst_product_categories(id) ON DELETE RESTRICT,
    sub_category_id UUID REFERENCES master_db.mst_product_sub_categories(id) ON DELETE RESTRICT,
    brand_id UUID REFERENCES master_db.mst_product_brands(id) ON DELETE RESTRICT,
    product_type_id UUID REFERENCES master_db.mst_product_types(id) ON DELETE RESTRICT,
    manufacturer_name VARCHAR(200) NOT NULL,
    origin_country VARCHAR(80) NOT NULL DEFAULT 'Indonesia',
    principal_id UUID REFERENCES master_db.mst_principals(id) ON DELETE SET NULL,
    supplier_id UUID REFERENCES master_db.mst_suppliers(id) ON DELETE SET NULL,
    -- Regulatory Compliance Alat Kesehatan Indonesia
    requires_nie BOOLEAN NOT NULL DEFAULT TRUE,
    nie_type VARCHAR(8) CHECK (nie_type IN ('AKL', 'AKD', 'PKRT', 'NON_NIE')),
    registration_number VARCHAR(120), -- Nomor Izin Edar KEMENKES RI AKL/AKD
    nie_holder_name VARCHAR(200),
    registration_issue_date DATE,
    registration_expiry_date DATE,
    risk_class VARCHAR(16) CHECK (risk_class IN ('Kelas A', 'Kelas B', 'Kelas C', 'Kelas D', 'Non-Alkes')),
    kfa_code VARCHAR(64), -- Kode Kamus Farmasi & Alkes SatuSehat Kemenkes
    e_katalog_url TEXT,
    tkdn_info VARCHAR(80),
    -- Identification & Units
    primary_barcode VARCHAR(80) UNIQUE,
    base_uom_id UUID NOT NULL REFERENCES master_db.mst_uoms(id) ON DELETE RESTRICT,
    purchase_uom_id UUID REFERENCES master_db.mst_uoms(id) ON DELETE RESTRICT,
    sales_uom_id UUID REFERENCES master_db.mst_uoms(id) ON DELETE RESTRICT,
    conversion_ratio NUMERIC(12, 4) NOT NULL DEFAULT 1.0000 CHECK (conversion_ratio > 0),
    packaging_description VARCHAR(160),
    -- Inventory Planning & Commercial Valuation
    minimum_stock NUMERIC(14, 2) NOT NULL DEFAULT 0,
    maximum_stock NUMERIC(14, 2) NOT NULL DEFAULT 0,
    reorder_point NUMERIC(14, 2) NOT NULL DEFAULT 0,
    standard_cost NUMERIC(18, 2) NOT NULL DEFAULT 0,
    selling_price NUMERIC(18, 2) NOT NULL DEFAULT 0,
    display_price_label VARCHAR(120),
    shipping_weight_gram INT,
    tax_category_id UUID REFERENCES master_db.mst_tax_categories(id) ON DELETE RESTRICT,
    -- Traceability & CDAKB Storage Controls
    batch_tracking BOOLEAN NOT NULL DEFAULT TRUE,
    expiry_tracking BOOLEAN NOT NULL DEFAULT TRUE,
    serial_number_tracking BOOLEAN NOT NULL DEFAULT FALSE,
    temperature_requirement VARCHAR(64) NOT NULL DEFAULT 'Suhu Kamar (< 30°C)',
    temp_min_c NUMERIC(5, 2) DEFAULT 15.00,
    temp_max_c NUMERIC(5, 2) DEFAULT 30.00,
    storage_condition TEXT,
    -- Media & Supporting Documents
    product_image_url TEXT,
    gallery_image_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
    datasheet_url TEXT,
    certificate_url TEXT,
    -- Status, Website Integration & Governance
    cms_sync_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    product_status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (product_status IN ('Active', 'Inactive', 'Discontinued', 'Archived')),
    approval_status VARCHAR(24) NOT NULL DEFAULT 'Approved' CHECK (approval_status IN ('Draft', 'Pending', 'Approved', 'Rejected')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_by VARCHAR(100),
    approved_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

-- 1.6 Product Specification
CREATE TABLE master_db.mst_product_specifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES master_db.mst_products(id) ON DELETE RESTRICT,
    spec_code VARCHAR(32) NOT NULL UNIQUE,
    parameter_name VARCHAR(120) NOT NULL,
    parameter_value TEXT NOT NULL,
    unit_label VARCHAR(32),
    standard_ref VARCHAR(100),
    sort_order SMALLINT NOT NULL DEFAULT 1,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 1.8 Product Conversion
CREATE TABLE master_db.mst_product_uom_conversions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES master_db.mst_products(id) ON DELETE RESTRICT,
    conversion_code VARCHAR(32) NOT NULL UNIQUE,
    from_uom_id UUID NOT NULL REFERENCES master_db.mst_uoms(id) ON DELETE RESTRICT,
    to_uom_id UUID NOT NULL REFERENCES master_db.mst_uoms(id) ON DELETE RESTRICT,
    conversion_factor NUMERIC(14, 4) NOT NULL CHECK (conversion_factor > 0),
    applies_to VARCHAR(24) NOT NULL DEFAULT 'BOTH' CHECK (applies_to IN ('PURCHASE', 'SALES', 'BOTH')),
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    UNIQUE (product_id, from_uom_id, to_uom_id)
);

-- 1.9 Product Barcode
CREATE TABLE master_db.mst_product_barcodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES master_db.mst_products(id) ON DELETE RESTRICT,
    uom_id UUID REFERENCES master_db.mst_uoms(id) ON DELETE RESTRICT,
    barcode_value VARCHAR(80) NOT NULL UNIQUE,
    barcode_type VARCHAR(32) NOT NULL DEFAULT 'GS1-128 / UDI' CHECK (barcode_type IN ('EAN-13', 'GS1-128 / UDI', 'QR Internal', 'HIBCC', 'Code-128')),
    is_primary BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 1.10 Product Packaging
CREATE TABLE master_db.mst_product_packagings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES master_db.mst_products(id) ON DELETE RESTRICT,
    packaging_code VARCHAR(32) NOT NULL UNIQUE,
    packaging_level VARCHAR(32) NOT NULL CHECK (packaging_level IN ('Primary', 'Secondary / Inner Box', 'Master Carton', 'Pallet')),
    uom_id UUID NOT NULL REFERENCES master_db.mst_uoms(id) ON DELETE RESTRICT,
    qty_per_pack NUMERIC(12, 2) NOT NULL DEFAULT 1,
    length_cm NUMERIC(8, 2),
    width_cm NUMERIC(8, 2),
    height_cm NUMERIC(8, 2),
    gross_weight_gram INT,
    sterile_barrier BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 1.11 Product Batch / Lot Configuration
CREATE TABLE master_db.mst_product_batch_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL UNIQUE REFERENCES master_db.mst_products(id) ON DELETE RESTRICT,
    config_code VARCHAR(32) NOT NULL UNIQUE,
    batch_tracking_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    batch_format_pattern VARCHAR(80) DEFAULT 'LOT-YYYYMM-XXXX',
    mandatory_on_grn BOOLEAN NOT NULL DEFAULT TRUE,
    mandatory_on_do BOOLEAN NOT NULL DEFAULT TRUE,
    coa_required_per_batch BOOLEAN NOT NULL DEFAULT TRUE,
    auto_quarantine_on_receipt BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 1.12 Product Expiry Configuration
CREATE TABLE master_db.mst_product_expiry_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL UNIQUE REFERENCES master_db.mst_products(id) ON DELETE RESTRICT,
    config_code VARCHAR(32) NOT NULL UNIQUE,
    expiry_tracking_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    allocation_method VARCHAR(16) NOT NULL DEFAULT 'FEFO' CHECK (allocation_method IN ('FEFO', 'FIFO', 'NONE')),
    shelf_life_months INT DEFAULT 36,
    min_remaining_months_inbound INT NOT NULL DEFAULT 12,
    min_remaining_months_outbound INT NOT NULL DEFAULT 6,
    auto_lock_days_before_ed INT NOT NULL DEFAULT 30,
    alert_days_before_ed INT NOT NULL DEFAULT 90,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 1.13 Product Serial Number Configuration
CREATE TABLE master_db.mst_product_serial_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL UNIQUE REFERENCES master_db.mst_products(id) ON DELETE RESTRICT,
    config_code VARCHAR(32) NOT NULL UNIQUE,
    serial_tracking_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    serial_capture_stage VARCHAR(32) NOT NULL DEFAULT 'INBOUND_AND_OUTBOUND' CHECK (serial_capture_stage IN ('INBOUND_AND_OUTBOUND', 'OUTBOUND_ONLY', 'INSTALLATION')),
    warranty_months INT NOT NULL DEFAULT 12,
    calibration_interval_months INT DEFAULT 12,
    requires_installation_bast BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- Regulatory Supporting Documents per Product
CREATE TABLE master_db.mst_product_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES master_db.mst_products(id) ON DELETE RESTRICT,
    doc_code VARCHAR(32) NOT NULL UNIQUE,
    doc_type VARCHAR(64) NOT NULL CHECK (doc_type IN ('NIE AKL/AKD', 'Product Datasheet / Brosur', 'Certificate of Analysis (CoA)', 'ISO 13485 Manufacturer', 'IFU / Manual Bahasa Indonesia', 'Sertifikat TKDN / BMP')),
    document_number VARCHAR(120),
    expiry_date DATE,
    file_url TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- =====================================================================
-- 3. MASTER CUSTOMER (11 SUBMENU NORMALIZED TABLES)
-- =====================================================================

-- 3.2 Customer Category (11 Kategori Pelanggan Distributor Alkes Indonesia)
CREATE TABLE master_db.mst_customer_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_code VARCHAR(32) NOT NULL UNIQUE,
    category_name VARCHAR(120) NOT NULL UNIQUE, -- Rumah Sakit Pemerintah, Rumah Sakit Swasta, Klinik, Puskesmas, Laboratorium, Apotek, Toko Alat Kesehatan, Distributor, Institusi Pemerintah, Perusahaan Swasta, End User
    requires_facility_license BOOLEAN NOT NULL DEFAULT TRUE,
    allowed_restricted_alkes BOOLEAN NOT NULL DEFAULT TRUE,
    default_efaktur_code VARCHAR(8) NOT NULL DEFAULT '010',
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 3.3 Customer Type
CREATE TABLE master_db.mst_customer_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type_code VARCHAR(32) NOT NULL UNIQUE,
    type_name VARCHAR(120) NOT NULL, -- B2G e-Katalog LKPP, B2B Regular Hospital, B2B KSO / Kerjasama Operasional, Sub-Distributor, Direct / Retail
    pricing_tier VARCHAR(48) NOT NULL DEFAULT 'Standard',
    requires_contract BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 3.1 Customer Master
CREATE TABLE master_db.mst_customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES master_db.mst_companies(id) ON DELETE RESTRICT,
    branch_id UUID REFERENCES master_db.mst_branches(id) ON DELETE RESTRICT,
    customer_code VARCHAR(32) NOT NULL UNIQUE,
    customer_name VARCHAR(220) NOT NULL,
    customer_type_id UUID NOT NULL REFERENCES master_db.mst_customer_types(id) ON DELETE RESTRICT,
    customer_category_id UUID NOT NULL REFERENCES master_db.mst_customer_categories(id) ON DELETE RESTRICT,
    npwp VARCHAR(32),
    nib VARCHAR(32),
    customer_license_no VARCHAR(120), -- Izin Operasional RS / Klinik / SIPA / IDAK
    customer_license_expiry DATE,
    kemenkes_facility_code VARCHAR(64),
    pic_name VARCHAR(150) NOT NULL,
    phone VARCHAR(48) NOT NULL,
    whatsapp VARCHAR(48),
    email VARCHAR(160),
    billing_address TEXT NOT NULL,
    shipping_address TEXT NOT NULL,
    province VARCHAR(100) NOT NULL,
    city VARCHAR(100) NOT NULL,
    district VARCHAR(100),
    postal_code VARCHAR(16),
    tax_status VARCHAR(32) NOT NULL DEFAULT 'PKP' CHECK (tax_status IN ('PKP', 'Non-PKP', 'Pemungut Bendahara Pemerintah (020)', 'Pemungut BUMN (030)')),
    credit_limit NUMERIC(18, 2) NOT NULL DEFAULT 0,
    payment_term_id UUID REFERENCES master_db.mst_payment_terms(id) ON DELETE RESTRICT,
    customer_group VARCHAR(100),
    sales_area VARCHAR(100),
    assigned_sales_person VARCHAR(150),
    customer_status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (customer_status IN ('Active', 'Inactive', 'Archived', 'Credit Hold')),
    approval_status VARCHAR(24) NOT NULL DEFAULT 'Approved' CHECK (approval_status IN ('Draft', 'Pending', 'Approved', 'Rejected')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_by VARCHAR(100),
    approved_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

-- 3.4 Customer Contact
CREATE TABLE master_db.mst_customer_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES master_db.mst_customers(id) ON DELETE RESTRICT,
    contact_code VARCHAR(32) NOT NULL UNIQUE,
    contact_name VARCHAR(150) NOT NULL,
    department_role VARCHAR(100) NOT NULL, -- Pengadaan / ULP, Instalasi Farmasi, Elektromedis / IPSRS, Keuangan, Dokter Spesialis
    phone VARCHAR(48) NOT NULL,
    whatsapp VARCHAR(48),
    email VARCHAR(160),
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 3.5 Customer Address (General / Legal Entity Address)
CREATE TABLE master_db.mst_customer_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES master_db.mst_customers(id) ON DELETE RESTRICT,
    address_code VARCHAR(32) NOT NULL UNIQUE,
    label VARCHAR(120) NOT NULL,
    province VARCHAR(100) NOT NULL,
    city VARCHAR(100) NOT NULL,
    district VARCHAR(100),
    postal_code VARCHAR(16),
    full_address TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 3.6 Customer Billing Address
CREATE TABLE master_db.mst_customer_billing_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES master_db.mst_customers(id) ON DELETE RESTRICT,
    billing_code VARCHAR(32) NOT NULL UNIQUE,
    recipient_finance_pic VARCHAR(150) NOT NULL,
    billing_email VARCHAR(160),
    billing_phone VARCHAR(48),
    province VARCHAR(100) NOT NULL,
    city VARCHAR(100) NOT NULL,
    postal_code VARCHAR(16),
    full_address TEXT NOT NULL,
    invoice_exchange_schedule VARCHAR(120), -- Jadwal Tukar Faktur
    is_default BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 3.7 Customer Shipping Address (Multi-Shipping Address per Customer - Business Rule #8)
CREATE TABLE master_db.mst_customer_shipping_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES master_db.mst_customers(id) ON DELETE RESTRICT,
    shipping_code VARCHAR(32) NOT NULL UNIQUE,
    destination_label VARCHAR(160) NOT NULL, -- Gudang Farmasi RS, Gedung Bedah Sentral, Lab Patologi Klinik
    receiving_pic VARCHAR(150) NOT NULL,
    receiving_phone VARCHAR(48) NOT NULL,
    province VARCHAR(100) NOT NULL,
    city VARCHAR(100) NOT NULL,
    district VARCHAR(100),
    postal_code VARCHAR(16),
    full_address TEXT NOT NULL,
    cold_chain_ready BOOLEAN NOT NULL DEFAULT FALSE,
    receiving_hours VARCHAR(80) DEFAULT 'Senin-Jumat 08:00-15:00',
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 3.8 Customer Tax Profile
CREATE TABLE master_db.mst_customer_tax_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL UNIQUE REFERENCES master_db.mst_customers(id) ON DELETE RESTRICT,
    tax_profile_code VARCHAR(32) NOT NULL UNIQUE,
    npwp_16_nitku VARCHAR(32) NOT NULL,
    tax_registered_name VARCHAR(220) NOT NULL,
    tax_registered_address TEXT NOT NULL,
    pkp_status VARCHAR(32) NOT NULL DEFAULT 'PKP',
    efaktur_transaction_code VARCHAR(8) NOT NULL DEFAULT '010',
    vat_exempt_skb_no VARCHAR(100),
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 3.9 Customer Credit Limit (Maker-Checker Protected)
CREATE TABLE master_db.mst_customer_credit_limits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL UNIQUE REFERENCES master_db.mst_customers(id) ON DELETE RESTRICT,
    credit_code VARCHAR(32) NOT NULL UNIQUE,
    approved_credit_limit NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (approved_credit_limit >= 0),
    current_ar_exposure NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (current_ar_exposure >= 0),
    max_overdue_days INT NOT NULL DEFAULT 14,
    hold_on_exceed BOOLEAN NOT NULL DEFAULT TRUE,
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    review_due_date DATE,
    approval_status VARCHAR(24) NOT NULL DEFAULT 'Approved' CHECK (approval_status IN ('Pending', 'Approved', 'Rejected')),
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_by VARCHAR(100),
    approved_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

-- 3.10 Customer Payment Term Assignment
CREATE TABLE master_db.mst_customer_payment_terms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES master_db.mst_customers(id) ON DELETE RESTRICT,
    payment_term_id UUID NOT NULL REFERENCES master_db.mst_payment_terms(id) ON DELETE RESTRICT,
    assignment_code VARCHAR(32) NOT NULL UNIQUE,
    channel_scope VARCHAR(48) NOT NULL DEFAULT 'All Channels', -- e-Katalog LKPP, Regular B2B, Tender
    net_days_override INT,
    grace_period_days INT NOT NULL DEFAULT 0,
    is_default BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    UNIQUE (customer_id, payment_term_id, channel_scope)
);

-- 3.11 Customer Documents
CREATE TABLE master_db.mst_customer_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES master_db.mst_customers(id) ON DELETE RESTRICT,
    doc_code VARCHAR(32) NOT NULL UNIQUE,
    doc_type VARCHAR(64) NOT NULL CHECK (doc_type IN ('Izin Operasional RS/Klinik', 'SIPA Apoteker', 'IDAK / Toko Alkes', 'NPWP / SPPKP', 'NIB OSS', 'Kontrak Payung / KSO', 'Spesimen Tanda Tangan & Cap')),
    document_number VARCHAR(120) NOT NULL,
    expiry_date DATE,
    file_url TEXT,
    verification_status VARCHAR(32) NOT NULL DEFAULT 'Verified' CHECK (verification_status IN ('Pending', 'Verified', 'Expiring Soon', 'Expired')),
    status VARCHAR(24) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Archived')),
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- =====================================================================
-- 4. MASTER DOCUMENTS (CONTROLLED INTERNAL DOCUMENTS & QUOTATION)
-- =====================================================================

CREATE TABLE master_db.mst_controlled_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES master_db.mst_companies(id) ON DELETE RESTRICT,
    document_number VARCHAR(80) NOT NULL UNIQUE,
    document_type VARCHAR(48) NOT NULL, -- quotation, material_request, delivery_order, purchase_requisition, purchase_order, ncr, capa
    document_category VARCHAR(48) NOT NULL,
    title VARCHAR(255) NOT NULL,
    customer_id UUID REFERENCES master_db.mst_customers(id) ON DELETE RESTRICT,
    supplier_id UUID REFERENCES master_db.mst_suppliers(id) ON DELETE RESTRICT,
    document_date DATE NOT NULL,
    workflow_status VARCHAR(24) NOT NULL CHECK (workflow_status IN ('Draft', 'Submitted', 'Reviewed', 'Approved', 'Rejected', 'Closed')),
    revision_no INT NOT NULL DEFAULT 1,
    verification_hash VARCHAR(128) NOT NULL,
    payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_by VARCHAR(100),
    approved_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

-- Indexes for fast search, expiry alerts, and referential lookups
CREATE INDEX IF NOT EXISTS idx_mst_products_category ON master_db.mst_products(category_id);
CREATE INDEX IF NOT EXISTS idx_mst_products_nie_expiry ON master_db.mst_products(registration_expiry_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_mst_products_status ON master_db.mst_products(product_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_mst_suppliers_status ON master_db.mst_suppliers(supplier_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_mst_customers_category ON master_db.mst_customers(customer_category_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_mst_audit_logs_entity ON master_db.mst_audit_logs(entity_key, created_at DESC);
