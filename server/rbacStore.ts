import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { isDeepStrictEqual } from 'node:util';
import { resolveFirebaseBootstrapAdmins } from '../src/services/firebaseConfig';
import type {
  PermissionAction,
  RbacResourceId,
  RoleDefinition,
  RolePermissionMatrix,
  ServerAuditEntry,
  ServerSessionSummary,
  ServerUserPublic
} from '../src/types/index';

export interface ServerUserRecord extends Omit<ServerUserPublic, 'roleName'> {
  passwordHash: string;
}

export interface ServerSessionRecord {
  id: string;
  userId: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  expiresAt: string;
}

interface DeveloperPasswordResetState {
  required: boolean;
  tokenHash: string;
  requestedAt: string;
  expiresAt: string;
}

interface RbacDatabaseState {
  version: number;
  roles: RoleDefinition[];
  users: ServerUserRecord[];
  sessions: ServerSessionRecord[];
  auditLogs: ServerAuditEntry[];
  developerReset?: DeveloperPasswordResetState;
}

function isValidAuditEntry(value: unknown): value is ServerAuditEntry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entry = value as Partial<ServerAuditEntry>;
  if (
    typeof entry.id !== 'string' || !entry.id ||
    typeof entry.timestamp !== 'string' ||
    typeof entry.actorUsername !== 'string' ||
    typeof entry.actorRole !== 'string' ||
    typeof entry.action !== 'string' ||
    typeof entry.resource !== 'string' ||
    (entry.targetId !== undefined && typeof entry.targetId !== 'string') ||
    (entry.status !== 'ALLOWED' && entry.status !== 'DENIED') ||
    typeof entry.ip !== 'string' ||
    typeof entry.detail !== 'string'
  ) return false;
  const timestamp = new Date(entry.timestamp);
  return Number.isFinite(timestamp.getTime()) && timestamp.toISOString() === entry.timestamp;
}

export const RBAC_RESOURCES: Array<{
  id: RbacResourceId;
  label: string;
  group: string;
  actions: PermissionAction[];
}> = [
  { id: 'overview', label: 'Executive Overview', group: 'Utama', actions: ['view', 'export'] },
  { id: 'website', label: 'Website (CMS Situs Publik)', group: 'Utama', actions: ['view', 'create', 'update', 'publish', 'export'] },
  { id: 'master-database', label: 'Master Database (Product, Supplier, Customer & Documents)', group: 'Utama', actions: ['view', 'create', 'update', 'delete', 'approve', 'export'] },
  { id: 'ra-pjt', label: 'Regulatory Affairs (RA) & PJT', group: 'Regulatory Affairs', actions: ['view', 'create', 'update', 'delete', 'approve', 'export'] },
  { id: 'qa-mutu', label: 'Quality Assurance (QA)', group: 'Regulatory Affairs', actions: ['view', 'create', 'update', 'delete', 'approve', 'export'] },
  { id: 'qc-inspeksi', label: 'Quality Control (QC)', group: 'Regulatory Affairs', actions: ['view', 'create', 'update', 'approve', 'export'] },
  { id: 'pms-vigilance', label: 'Post-Market Surveillance (PMS)', group: 'Regulatory Affairs', actions: ['view', 'create', 'update', 'approve', 'export'] },
  { id: 'gudang-logistik', label: 'Warehouse & Logistics (CDAKB)', group: 'Operations & Technical', actions: ['view', 'create', 'update', 'approve', 'export'] },
  { id: 'gudang-penerimaan', label: 'Gudang — Penerimaan & QC Inbound', group: 'Operations & Technical', actions: ['view', 'create', 'update', 'approve', 'export'] },
  { id: 'gudang-mutasi', label: 'Gudang — Stok & Mutasi Bin', group: 'Operations & Technical', actions: ['view', 'create', 'update', 'approve', 'export'] },
  { id: 'teknisi-service', label: 'After-Sales Service (Elektromedik)', group: 'Operations & Technical', actions: ['view', 'create', 'update', 'approve', 'export'] },
  { id: 'produksi-cpakb', label: 'Manufacture (CPAKB)', group: 'Operations & Technical', actions: ['view', 'create', 'update', 'approve', 'export'] },
  { id: 'purchasing-procurement', label: 'Purchasing & Procurement', group: 'Operations & Technical', actions: ['view', 'create', 'update', 'approve', 'export'] },
  { id: 'product-catalog', label: 'Product Catalog & SKU', group: 'Operations & Technical', actions: ['view', 'create', 'update', 'export'] },
  { id: 'sales-marketing', label: 'Sales & e-Katalog LKPP', group: 'Sales & Marketing', actions: ['view', 'create', 'update', 'publish', 'export'] },
  { id: 'hrd-pelatihan', label: 'Human Resources (HRD)', group: 'Supporting System', actions: ['view', 'create', 'update', 'delete', 'approve', 'export'] },
  { id: 'dokumen-internal', label: 'Internal Document & Quotation (CDAKB)', group: 'Utama', actions: ['view', 'create', 'update', 'delete', 'approve', 'export'] },
  { id: 'it-traceability', label: 'IT & Traceability Hub', group: 'Supporting System', actions: ['view', 'update', 'export'] },
  { id: 'rbac-admin', label: 'Manajemen Akun & RBAC Server', group: 'Keamanan & Audit', actions: ['view', 'create', 'update', 'delete'] },
  { id: 'audit-trail', label: 'Audit Trail Keamanan & Kepatuhan', group: 'Keamanan & Audit', actions: ['view', 'export'] }
];

const ALL_ACTIONS: PermissionAction[] = ['view', 'create', 'update', 'delete', 'approve', 'publish', 'export'];

function buildFullDeveloperPermissions(): RolePermissionMatrix {
  const matrix: RolePermissionMatrix = {};
  for (const res of RBAC_RESOURCES) {
    matrix[res.id] = [...res.actions];
  }
  return matrix;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function isValidScryptHash(hash: string): boolean {
  return /^scrypt\$[a-f0-9]{16,}\$[a-f0-9]{64,}$/i.test(hash.trim());
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function buildDefaultRoles(now: string): RoleDefinition[] {
  const roles: RoleDefinition[] = [
    {
      id: 'pjt',
      name: 'Penanggung Jawab Teknis (PJT)',
      description: 'Otoritas tertinggi kepatuhan CDAKB Kemenkes RI, rilis regulasi, publikasi situs resmi, dan pengawasan lintas divisi.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view', 'export'],
        website: ['view', 'create', 'update', 'publish', 'export'],
        'master-database': ['view', 'create', 'update', 'delete', 'approve', 'export'],
        'ra-pjt': ['view', 'create', 'update', 'delete', 'approve', 'export'],
        'qa-mutu': ['view', 'create', 'update', 'approve', 'export'],
        'qc-inspeksi': ['view', 'create', 'update', 'approve', 'export'],
        'pms-vigilance': ['view', 'create', 'update', 'approve', 'export'],
        'gudang-logistik': ['view', 'create', 'update', 'approve', 'export'],
        'teknisi-service': ['view', 'approve', 'export'],
        'produksi-cpakb': ['view', 'approve', 'export'],
        'purchasing-procurement': ['view', 'approve', 'export'],
        'sales-marketing': ['view', 'create', 'update', 'publish', 'export'],
        'product-catalog': ['view', 'create', 'update', 'export'],
        'hrd-pelatihan': ['view', 'approve', 'export'],
        'finance-akuntansi': ['view', 'export'],
        'dokumen-internal': ['view', 'create', 'update', 'delete', 'approve', 'export'],
        'it-traceability': ['view', 'update', 'export'],
        'rbac-admin': ['view', 'create', 'update', 'delete'],
        'audit-trail': ['view', 'export']
      }
    },
    {
      id: 'it_admin',
      name: 'IT Administrator & Security',
      description: 'Administrator infrastruktur server, database, manajemen akun, matriks peran RBAC, dan penerbitan teknis.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view', 'export'],
        website: ['view', 'create', 'update', 'publish', 'export'],
        'ra-pjt': ['view'],
        'qa-mutu': ['view'],
        'qc-inspeksi': ['view'],
        'pms-vigilance': ['view'],
        'gudang-logistik': ['view'],
        'teknisi-service': ['view'],
        'produksi-cpakb': ['view'],
        'purchasing-procurement': ['view'],
        'sales-marketing': ['view'],
        'product-catalog': ['view'],
        'hrd-pelatihan': ['view'],
        'finance-akuntansi': ['view'],
        'it-traceability': ['view', 'update', 'export'],
        'rbac-admin': ['view', 'create', 'update', 'delete'],
        'audit-trail': ['view', 'export']
      }
    },
    {
      id: 'developer_it_support',
      name: 'Developer & IT Support',
      description: 'Developer utama sistem dan dukungan teknis infrastruktur TI, keandalan aplikasi, serta pemeliharaan server.',
      isSystem: true,
      updatedAt: now,
      permissions: buildFullDeveloperPermissions()
    },
    {
      id: 'qa_manager',
      name: 'Quality Assurance (QA) Manager',
      description: 'Pengelola sistem mutu ISO 13485:2016, dokumen SOP, CAPA, inspeksi pengawasan, dan vigilans purna jual.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view', 'export'],
        'ra-pjt': ['view', 'export'],
        'qa-mutu': ['view', 'create', 'update', 'delete', 'approve', 'export'],
        'qc-inspeksi': ['view', 'approve', 'export'],
        'pms-vigilance': ['view', 'create', 'update', 'approve', 'export'],
        'produksi-cpakb': ['view', 'approve', 'export'],
        'gudang-logistik': ['view', 'export'],
        'audit-trail': ['view', 'export']
      }
    },
    {
      id: 'qc_officer',
      name: 'Lead QC Inspector',
      description: 'Pelaksana inspeksi barang masuk/keluar, uji mutu produk jadi, dan pelepasan lot/batch.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view'],
        'ra-pjt': ['view'],
        'qa-mutu': ['view'],
        'qc-inspeksi': ['view', 'create', 'update', 'approve', 'export'],
        'gudang-logistik': ['view'],
        'produksi-cpakb': ['view']
      }
    },
    {
      id: 'kepala_gudang',
      name: 'Kepala Gudang & Logistik CDAKB',
      description: 'Pengelola penerimaan inbound, penempatan bin, stok FEFO, pemantauan suhu cold chain, opname, dan karantina recall.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view', 'export'],
        'ra-pjt': ['view'],
        'qc-inspeksi': ['view'],
        'gudang-logistik': ['view', 'create', 'update', 'approve', 'export'],
        'purchasing-procurement': ['view', 'update'],
        'sales-marketing': ['view'],
        'pms-vigilance': ['view', 'create']
      }
    },
    {
      id: 'teknisi_elektromedik',
      name: 'Teknisi Elektromedik Ber-STR',
      description: 'Pelaksana instalasi, uji fungsi, kalibrasi, dan pemeliharaan purna jual alat kesehatan.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view'],
        'teknisi-service': ['view', 'create', 'update', 'approve', 'export'],
        'gudang-logistik': ['view'],
        'pms-vigilance': ['view', 'create']
      }
    },
    {
      id: 'manajer_produksi',
      name: 'Manajer Produksi (CPAKB)',
      description: 'Pengelola catatan produksi batch (BMR), penjaminan mutu manufaktur CPAKB, dan koordinasi QC.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view', 'export'],
        'produksi-cpakb': ['view', 'create', 'update', 'approve', 'export'],
        'qc-inspeksi': ['view'],
        'gudang-logistik': ['view'],
        'purchasing-procurement': ['view', 'create']
      }
    },
    {
      id: 'purchasing',
      name: 'Purchasing & Procurement',
      description: 'Pengelola pengadaan prinsipal, evaluasi pemasok alkes, dan penerbitan Purchase Order.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view'],
        'purchasing-procurement': ['view', 'create', 'update', 'approve', 'export'],
        'gudang-logistik': ['view'],
        'ra-pjt': ['view'],
        'finance-akuntansi': ['view']
      }
    },
    {
      id: 'sales_manager',
      name: 'Sales & Marketing Manager',
      description: 'Pengelola CRM prospek, Quotation PDF A4, penyusunan e-Katalog internal, serta kampanye komunikasi pelanggan.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view', 'export'],
        'sales-marketing': ['view', 'create', 'update', 'publish', 'export'],
        'product-catalog': ['view', 'create', 'update', 'export'],
        website: ['view', 'update'],
        'gudang-logistik': ['view'],
        'finance-akuntansi': ['view']
      }
    },
    {
      id: 'auditor_internal',
      name: 'Auditor Internal ISO 13485',
      description: 'Akses baca & ekspor lintas modul kepatuhan serta audit trail digital tanpa hak ubah transaksi.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view', 'export'],
        'ra-pjt': ['view', 'export'],
        'qa-mutu': ['view', 'export'],
        'qc-inspeksi': ['view', 'export'],
        'pms-vigilance': ['view', 'export'],
        'gudang-logistik': ['view', 'export'],
        'produksi-cpakb': ['view', 'export'],
        'finance-akuntansi': ['view', 'export'],
        'it-traceability': ['view', 'export'],
        'audit-trail': ['view', 'export']
      }
    },
    {
      id: 'sales_medrep',
      name: 'Sales & Medical Representative (Lapangan)',
      description: 'Tenaga penjualan lapangan / MedRep: prospek CRM, check-in kunjungan GPS, pre-order mobile, tender e-Katalog LKPP, dan katalog alkes.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view'],
        'sales-marketing': ['view', 'create', 'update', 'export'],
        'product-catalog': ['view'],
        'gudang-logistik': ['view'],
        'ra-pjt': ['view']
      }
    },
    {
      id: 'karyawan',
      name: 'Karyawan (HRIS Self-Service)',
      description: 'Akses aplikasi mobile karyawan: absensi geofencing GPS, jadwal shift, pengajuan cuti, slip gaji, dan profil kompetensi.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        'hrd-pelatihan': ['view']
      }
    },
    {
      id: 'hrd_manager',
      name: 'HRD',
      description: 'Pengelolaan data karyawan dan operasional HRIS.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view'],
        'hrd-pelatihan': ['view', 'create', 'update', 'delete', 'approve', 'export']
      }
    },
    {
      id: 'payroll_manager',
      name: 'Payroll',
      description: 'Akses data karyawan dan pengelolaan slip gaji serta lembur.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view'],
        'hrd-pelatihan': ['view', 'create', 'update', 'export']
      }
    },
    {
      id: 'management',
      name: 'Manajemen',
      description: 'Akses baca dan ekspor data karyawan untuk pengawasan manajemen.',
      isSystem: true,
      updatedAt: now,
      permissions: {
        overview: ['view', 'export'],
        'hrd-pelatihan': ['view', 'export']
      }
    }
  ];

  for (const role of roles) {
    if (!role.permissions['gudang-penerimaan'] && role.permissions['gudang-logistik']?.includes('view')) {
      role.permissions['gudang-penerimaan'] = ['view'];
    }
    if (!role.permissions['gudang-mutasi'] && role.permissions['gudang-logistik']?.includes('view')) {
      role.permissions['gudang-mutasi'] = ['view'];
    }
  }

  const permissions: Partial<Record<string, Partial<Record<'gudang-penerimaan' | 'gudang-mutasi', PermissionAction[]>>>> = {
    pjt: { 'gudang-mutasi': ['view', 'update', 'approve'] },
    qa_manager: { 'gudang-mutasi': ['view', 'update', 'approve'] },
    qc_officer: { 'gudang-penerimaan': ['view', 'update'] },
    kepala_gudang: {
      'gudang-penerimaan': ['view', 'create', 'update'],
      'gudang-mutasi': ['view', 'create', 'update']
    }
  };
  const docInternalDefaults: Partial<Record<string, PermissionAction[]>> = {
    it_admin: ['view', 'create', 'update', 'export'],
    qa_manager: ['view', 'create', 'update', 'approve', 'export'],
    qc_officer: ['view', 'create', 'update', 'export'],
    kepala_gudang: ['view', 'create', 'update', 'approve', 'export'],
    teknisi_elektromedik: ['view', 'create', 'update', 'export'],
    manajer_produksi: ['view', 'create', 'update', 'approve', 'export'],
    purchasing: ['view', 'create', 'update', 'export'],
    sales_manager: ['view', 'create', 'update', 'approve', 'export'],
    sales_medrep: ['view', 'create', 'update', 'export'],
    auditor_internal: ['view', 'export'],
    karyawan: ['view', 'create', 'update', 'export']
  };
  const masterDbDefaults: Partial<Record<string, PermissionAction[]>> = {
    it_admin: ['view', 'create', 'update', 'approve', 'export'],
    qa_manager: ['view', 'create', 'update', 'approve', 'export'],
    qc_officer: ['view', 'create', 'update', 'export'],
    kepala_gudang: ['view', 'create', 'update', 'approve', 'export'],
    teknisi_elektromedik: ['view', 'create', 'update', 'export'],
    manajer_produksi: ['view', 'create', 'update', 'approve', 'export'],
    purchasing: ['view', 'create', 'update', 'approve', 'export'],
    sales_manager: ['view', 'create', 'update', 'approve', 'export'],
    sales_medrep: ['view', 'create', 'update', 'export'],
    auditor_internal: ['view', 'export'],
    hrd_manager: ['view', 'export'],
    management: ['view', 'approve', 'export'],
    karyawan: ['view', 'create', 'update', 'export']
  };
  for (const role of roles) {
    const additions = permissions[role.id];
    if (additions) Object.assign(role.permissions, additions);
    if (!role.permissions['dokumen-internal'] && docInternalDefaults[role.id]) {
      role.permissions['dokumen-internal'] = [...docInternalDefaults[role.id]!];
    }
    if (!role.permissions['master-database'] && masterDbDefaults[role.id]) {
      role.permissions['master-database'] = [...masterDbDefaults[role.id]!];
    }
  }

  return roles;
}

function resolveRoleByIdOrName(roles: RoleDefinition[], requested?: string): RoleDefinition | undefined {
  const key = (requested || '').trim();
  if (!key) return undefined;
  const lower = key.toLowerCase();
  return roles.find((r) => r.id === key || r.id.toLowerCase() === lower || r.name.toLowerCase() === lower);
}

export function getFirebaseBootstrapAdmins(): Set<string> {
  return resolveFirebaseBootstrapAdmins(
    [process.env.BOOTSTRAP_DEV_EMAIL || '', process.env.FIREBASE_ADMIN_EMAILS || ''],
    process.env.VITE_FIREBASE_CONFIGURED_ADMINS_ONLY
  );
}

function bootstrapUsersFromEnv(roles: RoleDefinition[], now: string): ServerUserRecord[] {
  const envHash = (process.env.BOOTSTRAP_DEV_PASSWORD_HASH || '').trim();
  const envPlain = process.env.BOOTSTRAP_DEV_PASSWORD || '';
  if (!envHash && !envPlain) {
    return [];
  }

  let passwordHash = '';
  if (envHash && isValidScryptHash(envHash)) {
    passwordHash = envHash;
  } else {
    if (envHash) {
      console.warn('[RBAC] BOOTSTRAP_DEV_PASSWORD_HASH tidak valid (harus format scrypt$salt$hash). Mencoba BOOTSTRAP_DEV_PASSWORD.');
    }
    if (envPlain.length >= 8) {
      passwordHash = hashPassword(envPlain);
    } else {
      if (envPlain.length > 0) {
        console.warn('[RBAC] BOOTSTRAP_DEV_PASSWORD minimal 8 karakter. Dilewati.');
      }
      return [];
    }
  }

  const rawUser = (process.env.BOOTSTRAP_DEV_USERNAME || 'dev.admin').trim().toLowerCase();
  const username = /^[a-z0-9._-]{3,32}$/.test(rawUser) ? rawUser : 'dev.admin';
  const requestedRole = (process.env.BOOTSTRAP_DEV_ROLE_ID || 'Developer & IT Support').trim();
  const matchedRole =
    resolveRoleByIdOrName(roles, requestedRole) ??
    resolveRoleByIdOrName(roles, 'developer_it_support') ??
    resolveRoleByIdOrName(roles, 'it_admin') ??
    roles[0];
  const roleId = matchedRole?.id || 'developer_it_support';
  const fullName = (process.env.BOOTSTRAP_DEV_FULLNAME || 'Langgo Bramandityo').trim();
  const email = (process.env.BOOTSTRAP_DEV_EMAIL || 'antraderyll@gmail.com' || `${username}@anugrahmitraselaras.co.id`).trim();

  return [
    {
      id: `usr-dev-${crypto.randomUUID().slice(0, 8)}`,
      username,
      fullName,
      email,
      roleId,
      department: 'Developer & IT Support',
      isActive: true,
      isHiddenDeveloper: true,
      passwordHash,
      createdAt: now,
      updatedAt: now
    }
  ];
}

function sanitizePermissions(input: unknown): RolePermissionMatrix {
  if (!input || typeof input !== 'object') return {};
  const allowedResourceSet = new Set<string>(RBAC_RESOURCES.map((r) => r.id));
  const allowedActionSet = new Set<string>(ALL_ACTIONS);
  const out: RolePermissionMatrix = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (!allowedResourceSet.has(key) || !Array.isArray(val)) continue;
    const filtered = Array.from(
      new Set(val.filter((a): a is PermissionAction => typeof a === 'string' && allowedActionSet.has(a)))
    );
    if (filtered.length > 0) {
      out[key as RbacResourceId] = filtered;
    }
  }
  return out;
}

export class ServerRbacStore {
  private readonly dataDir: string;
  private readonly dbPath: string;
  private readonly auditArchiveDir: string;
  private readonly secretPath: string;
  private readonly secret: string;
  private state: RbacDatabaseState;
  private readonly loginAttempts = new Map<string, { count: number; resetAt: number }>();
  private readonly archivedAuditIds = new Set<string>();
  private readonly persistedAuditIds = new Set<string>();
  private readonly pendingAuditArchive = new Map<string, ServerAuditEntry>();
  private auditArchiveReady = false;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    this.dbPath = path.join(dataDir, 'rbac-db.json');
    this.auditArchiveDir = path.join(dataDir, 'audit-archive');
    this.secretPath = path.join(dataDir, '.session-secret');
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.secret = this.loadOrCreateSecret();
    this.state = this.loadOrSeedState();
    this.loadAuditArchiveIndex();
    for (const entry of this.state.auditLogs) {
      this.persistedAuditIds.add(entry.id);
      if (!this.archivedAuditIds.has(entry.id)) this.pendingAuditArchive.set(entry.id, entry);
    }
    this.auditArchiveReady = true;
    this.flushAuditArchive();
    this.pruneExpiredSessions();
  }

  private loadOrCreateSecret(): string {
    const fromEnv = process.env.SESSION_SECRET?.trim();
    if (fromEnv && fromEnv.length >= 16) return fromEnv;
    let stored: string | undefined;
    try {
      stored = fs.readFileSync(this.secretPath, 'utf8').trim();
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
        throw new Error('Gagal membaca secret sesi RBAC; service tidak dimulai.', { cause: error });
      }
    }
    if (stored !== undefined) {
      if (stored.length < 32) throw new Error('Secret sesi RBAC tidak valid; berkas tidak diubah.');
      return stored;
    }

    const generated = crypto.randomBytes(48).toString('hex');
    try {
      fs.writeFileSync(this.secretPath, generated, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    } catch (error) {
      throw new Error('Gagal menyimpan secret sesi RBAC; service tidak dimulai.', { cause: error });
    }
    return generated;
  }

  private loadOrSeedState(): RbacDatabaseState {
    getFirebaseBootstrapAdmins();
    if (
      process.env.VITE_FIREBASE_CONFIGURED_ADMINS_ONLY === 'true' &&
      (process.env.BOOTSTRAP_DEV_PASSWORD_HASH?.trim() || process.env.BOOTSTRAP_DEV_PASSWORD) &&
      !process.env.BOOTSTRAP_DEV_EMAIL?.trim()
    ) {
      throw new Error('BOOTSTRAP_DEV_EMAIL wajib diisi saat bootstrap kata sandi dan mode admin Firebase terbatas aktif.');
    }
    const now = new Date().toISOString();
    let raw: string | undefined;
    try {
      raw = fs.readFileSync(this.dbPath, 'utf8');
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
        throw new Error(`Gagal membaca basis data RBAC "${this.dbPath}". Berkas tidak diubah.`, { cause: error });
      }
    }
    if (raw !== undefined) {
      let parsed: Partial<RbacDatabaseState>;
      try {
        parsed = JSON.parse(raw) as Partial<RbacDatabaseState>;
      } catch (error) {
        throw new Error(`Basis data RBAC "${this.dbPath}" rusak. Berkas tidak diubah; pulihkan dari backup.`, { cause: error });
      }
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.roles) || !Array.isArray(parsed.users)) {
        throw new Error(`Format basis data RBAC "${this.dbPath}" tidak valid. Berkas tidak diubah; pulihkan dari backup.`);
      }
      const defaultRolesList = buildDefaultRoles(now);
      let roles = parsed.roles.length > 0 ? parsed.roles : defaultRolesList;
      let rolesBackfilled = false;
      if (parsed.roles.length > 0) {
        const existingRoleIds = new Set(roles.map((r) => r.id));
        const missingRoles = defaultRolesList.filter((r) => !existingRoleIds.has(r.id));
        if (missingRoles.length > 0) {
          roles = [...roles, ...missingRoles];
          rolesBackfilled = true;
        }
      }
      const defaultRolesById = new Map(defaultRolesList.map((role) => [role.id, role]));
      for (const role of roles) {
        const defaultPermissions = defaultRolesById.get(role.id)?.permissions;
        if (defaultPermissions?.['product-catalog'] && !role.permissions?.['product-catalog']) {
          role.permissions = { ...role.permissions, 'product-catalog': [...defaultPermissions['product-catalog']] };
          rolesBackfilled = true;
        }
        if (defaultPermissions?.['dokumen-internal'] && !role.permissions?.['dokumen-internal']) {
          role.permissions = { ...role.permissions, 'dokumen-internal': [...defaultPermissions['dokumen-internal']] };
          rolesBackfilled = true;
        }
        if (!role.permissions?.['master-database']) {
          const derivedMasterActions = defaultPermissions?.['master-database'] ?? Array.from(
            new Set([
              ...(role.permissions?.['product-catalog'] ?? []),
              ...(role.permissions?.['dokumen-internal'] ?? [])
            ])
          ).filter((a) => a !== 'publish');
          if (derivedMasterActions.length > 0) {
            role.permissions = { ...role.permissions, 'master-database': [...derivedMasterActions] };
            rolesBackfilled = true;
          }
        }
        const hasWarehouseView = role.permissions?.['gudang-logistik']?.includes('view');
        for (const resource of ['gudang-penerimaan', 'gudang-mutasi'] as const) {
          if (!role.permissions?.[resource]) {
            const fallback = defaultPermissions?.[resource] ?? (hasWarehouseView ? ['view'] : undefined);
            if (fallback) {
              role.permissions = { ...role.permissions, [resource]: [...fallback] };
              rolesBackfilled = true;
            }
          }
        }
      }
      let users = parsed.users;
      if (parsed.auditLogs !== undefined &&
          (!Array.isArray(parsed.auditLogs) || !parsed.auditLogs.every(isValidAuditEntry))) {
        throw new Error(`Riwayat audit pada basis data RBAC "${this.dbPath}" tidak valid. Berkas tidak diubah; pulihkan dari backup.`);
      }
      const auditLogs = parsed.auditLogs ?? [];
      if (users.length === 0) {
        const envUsers = bootstrapUsersFromEnv(roles, now);
        if (envUsers.length > 0) {
          users = envUsers;
          const updated: RbacDatabaseState = {
            version: parsed.version ?? 1,
            roles,
            users,
            sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
            auditLogs: [
              {
                id: `aud-${crypto.randomUUID()}`,
                timestamp: now,
                actorUsername: 'system',
                actorRole: 'system',
                action: 'RBAC_ENV_BOOTSTRAP',
                resource: 'rbac-admin',
                targetId: envUsers[0].id,
                status: 'ALLOWED',
                ip: '127.0.0.1',
                detail: `Akun developer "${envUsers[0].username}" dibuat otomatis dari environment variable.`
              },
              ...auditLogs
            ]
          };
          this.persistState(updated);
          return updated;
        }
      }
      const loadedState: RbacDatabaseState = {
        version: parsed.version ?? 1,
        roles,
        users,
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        auditLogs,
        ...(parsed.developerReset ? { developerReset: parsed.developerReset } : {})
      };
      if (rolesBackfilled) {
        this.persistState(loadedState);
      }
      return loadedState;
    }
    const defaultRoles = buildDefaultRoles(now);
    const bootstrappedUsers = bootstrapUsersFromEnv(defaultRoles, now);
    const initial: RbacDatabaseState = {
      version: 1,
      roles: defaultRoles,
      users: bootstrappedUsers,
      sessions: [],
      auditLogs: [
        {
          id: `aud-${crypto.randomUUID()}`,
          timestamp: now,
          actorUsername: 'system',
          actorRole: 'system',
          action: bootstrappedUsers.length > 0 ? 'RBAC_ENV_BOOTSTRAP' : 'RBAC_INIT',
          resource: 'rbac-admin',
          status: 'ALLOWED',
          ip: '127.0.0.1',
          detail:
            bootstrappedUsers.length > 0
              ? `Inisialisasi RBAC server dan bootstrap akun "${bootstrappedUsers[0].username}" dari environment variable.`
              : 'Inisialisasi basis data RBAC server (menunggu Setup Wizard / CLI bootstrap akun developer pertama).'
        }
      ]
    };
    this.persistState(initial);
    return initial;
  }

  private persistState(target: RbacDatabaseState = this.state) {
    const tmp = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(target, null, 2), 'utf8');
    fs.renameSync(tmp, this.dbPath);
    for (const entry of target.auditLogs) {
      if (this.persistedAuditIds.has(entry.id)) continue;
      this.persistedAuditIds.add(entry.id);
      this.pendingAuditArchive.set(entry.id, entry);
    }
    if (this.auditArchiveReady && this.pendingAuditArchive.size > 0) {
      try {
        this.flushAuditArchive();
      } catch (error) {
        console.error('[audit] Arsip bulanan RBAC tertunda; riwayat tetap tersimpan di rbac-db.json.', error);
      }
    }
  }

  public clearAuditHistory(): number {
    const removed = this.state.auditLogs.length + this.archivedAuditIds.size;
    this.pendingAuditArchive.clear();
    this.persistedAuditIds.clear();
    this.archivedAuditIds.clear();
    if (fs.existsSync(this.auditArchiveDir)) {
      for (const filename of fs.readdirSync(this.auditArchiveDir)) {
        if (/^(\d{4}-(?:0[1-9]|1[0-2]))\.jsonl$/.test(filename)) {
          fs.unlinkSync(path.join(this.auditArchiveDir, filename));
        }
      }
    }
    this.state = {
      ...this.state,
      auditLogs: []
    };
    this.persistState(this.state);
    return removed;
  }

  private loadAuditArchiveIndex(): void {
    fs.mkdirSync(this.auditArchiveDir, { recursive: true, mode: 0o700 });
    fs.chmodSync(this.auditArchiveDir, 0o700);
    const entriesById = new Map<string, ServerAuditEntry>();
    for (const filename of fs.readdirSync(this.auditArchiveDir)) {
      const month = /^(\d{4}-(?:0[1-9]|1[0-2]))\.jsonl$/.exec(filename)?.[1];
      if (!month) continue;
      const archivePath = path.join(this.auditArchiveDir, filename);
      if (!fs.lstatSync(archivePath).isFile()) {
        throw new Error(`Arsip audit "${archivePath}" bukan file reguler; service tidak dimulai.`);
      }
      const content = fs.readFileSync(archivePath, 'utf8');
      let identicalDuplicates = 0;
      for (const [index, line] of content.split(/\r?\n/).entries()) {
        if (!line) continue;
        let parsed: unknown;
        try {
          parsed = JSON.parse(line);
        } catch (error) {
          throw new Error(`Arsip audit "${archivePath}" rusak pada baris ${index + 1}; file tidak diubah.`, { cause: error });
        }
        if (!isValidAuditEntry(parsed) || parsed.timestamp.slice(0, 7) !== month) {
          throw new Error(`Entri arsip audit "${archivePath}" tidak valid pada baris ${index + 1}; file tidak diubah.`);
        }
        const previous = entriesById.get(parsed.id);
        if (previous) {
          if (!isDeepStrictEqual(previous, parsed)) {
            throw new Error(`ID audit "${parsed.id}" memiliki isi berbeda pada arsip; service tidak dimulai, file tidak diubah.`);
          }
          identicalDuplicates += 1;
          continue;
        }
        entriesById.set(parsed.id, parsed);
        this.archivedAuditIds.add(parsed.id);
      }
      if (identicalDuplicates > 0) {
        console.warn(`[audit] Arsip "${filename}" memuat ${identicalDuplicates} duplikat identik; dihitung sekali, file tidak diubah.`);
      }
    }
  }

  private flushAuditArchive(): void {
    for (const [id, entry] of this.pendingAuditArchive) {
      const month = entry.timestamp.slice(0, 7);
      if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month) || !isValidAuditEntry(entry)) {
        throw new Error(`Entri audit "${id}" tidak valid untuk arsip bulanan.`);
      }
      const archivePath = path.join(this.auditArchiveDir, `${month}.jsonl`);
      if (fs.existsSync(archivePath) && !fs.lstatSync(archivePath).isFile()) {
        throw new Error(`Arsip audit "${archivePath}" bukan file reguler.`);
      }
      if (fs.existsSync(archivePath)) fs.chmodSync(archivePath, 0o600);
      fs.appendFileSync(archivePath, `${JSON.stringify(entry)}\n`, { encoding: 'utf8', mode: 0o600 });
      this.archivedAuditIds.add(id);
      this.pendingAuditArchive.delete(id);
    }
  }

  private persistWithAudit(next: RbacDatabaseState, entry: Omit<ServerAuditEntry, 'id' | 'timestamp'>): void {
    const audit: ServerAuditEntry = { id: `aud-${crypto.randomUUID()}`, timestamp: new Date().toISOString(), ...entry };
    const committed = { ...next, auditLogs: [audit, ...next.auditLogs] };
    this.persistState(committed);
    this.state = committed;
  }

  public pruneExpiredSessions(): boolean {
    const nowMs = Date.now();
    const before = this.state.sessions.length;
    this.state.sessions = this.state.sessions.filter((s) => new Date(s.expiresAt).getTime() > nowMs);
    if (this.state.sessions.length !== before) {
      this.persistState();
      return true;
    }
    return false;
  }

  public recordAudit(entry: Omit<ServerAuditEntry, 'id' | 'timestamp'>) {
    const item: ServerAuditEntry = {
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      ...entry
    };
    const next = { ...this.state, auditLogs: [item, ...this.state.auditLogs] };
    this.persistState(next);
    this.state = next;
    return item;
  }

  public getAuditLogs(limit = 150): ServerAuditEntry[] {
    return this.filterVisibleAuditLogs(this.state.auditLogs).slice(0, limit);
  }

  public getAuditLogsForMonth(month: string): ServerAuditEntry[] {
    if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) {
      throw new Error('Bulan arsip audit harus memakai format YYYY-MM.');
    }
    const entries = [...this.state.auditLogs, ...this.readAuditArchive(month)];
    const byId = new Map(entries.filter((entry) => entry.timestamp.slice(0, 7) === month).map((entry) => [entry.id, entry]));
    return this.filterVisibleAuditLogs([...byId.values()]).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }

  public getAuditArchiveJsonl(month: string): string {
    const entries = this.getAuditLogsForMonth(month);
    return entries.length > 0 ? `${entries.map((entry) => JSON.stringify(entry)).join('\n')}\n` : '';
  }

  private readAuditArchive(month: string): ServerAuditEntry[] {
    const archivePath = path.join(this.auditArchiveDir, `${month}.jsonl`);
    if (!fs.existsSync(archivePath)) return [];
    if (!fs.lstatSync(archivePath).isFile()) throw new Error(`Arsip audit "${archivePath}" bukan file reguler.`);
    return fs.readFileSync(archivePath, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => {
      const entry: unknown = JSON.parse(line);
      if (!isValidAuditEntry(entry) || entry.timestamp.slice(0, 7) !== month) {
        throw new Error(`Arsip audit "${archivePath}" memuat entri yang tidak valid.`);
      }
      return entry;
    });
  }

  private filterVisibleAuditLogs(entries: ServerAuditEntry[]): ServerAuditEntry[] {
    const hiddenUsers = this.state.users.filter((u) => u.isHiddenDeveloper);
    const hiddenIds = new Set(hiddenUsers.map((u) => u.id));
    const hiddenNames = new Set(hiddenUsers.map((u) => u.username.toLowerCase()));
    const hiddenActions = new Set([
      'RBAC_BOOTSTRAP_SETUP',
      'RBAC_ENV_BOOTSTRAP',
      'CLI_USER_CREATED',
      'CLI_USER_UPDATED',
      'DEV_PASSWORD_RESET_REQUESTED',
      'DEV_PASSWORD_RESET_COMPLETED'
    ]);
    return entries.filter((entry) => {
        if (hiddenActions.has(entry.action)) return false;
        if (entry.targetId && hiddenIds.has(entry.targetId)) return false;
        if (entry.actorUsername && hiddenNames.has(entry.actorUsername.toLowerCase())) return false;
        return true;
      });
  }

  private signSessionId(sessionId: string): string {
    const sig = crypto.createHmac('sha256', this.secret).update(sessionId).digest('base64url');
    return `${sessionId}.${sig}`;
  }

  private verifyTokenSignature(token: string): string | null {
    const idx = token.lastIndexOf('.');
    if (idx <= 0) return null;
    const sessionId = token.slice(0, idx);
    const providedSig = token.slice(idx + 1);
    const expectedSig = crypto.createHmac('sha256', this.secret).update(sessionId).digest('base64url');
    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length) return null;
    return crypto.timingSafeEqual(a, b) ? sessionId : null;
  }

  public checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const rec = this.loginAttempts.get(key);
    if (!rec || rec.resetAt <= now) {
      return { allowed: true, retryAfterSec: 0 };
    }
    if (rec.count >= 15) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((rec.resetAt - now) / 1000)) };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  private noteFailedAttempt(key: string) {
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const rec = this.loginAttempts.get(key);
    if (!rec || rec.resetAt <= now) {
      this.loginAttempts.set(key, { count: 1, resetAt: now + windowMs });
    } else {
      rec.count += 1;
    }
  }

  private clearFailedAttempts(key: string) {
    this.loginAttempts.delete(key);
  }

  private toPublicUser(u: ServerUserRecord): ServerUserPublic {
    const role = this.state.roles.find((r) => r.id === u.roleId);
    const { passwordHash: _ph, ...pub } = u;
    return {
      ...pub,
      roleName: role?.name ?? u.roleId
    };
  }

  public authenticate(
    username: string,
    password: string,
    ip: string,
    userAgent: string
  ):
    | { ok: true; token: string; session: ServerSessionRecord; user: ServerUserPublic; role: RoleDefinition }
    | { ok: false; status: number; message: string } {
    const cleanUser = username.trim().toLowerCase();
    const rateKey = `${ip}::${cleanUser}`;
    const rate = this.checkRateLimit(rateKey);
    if (!rate.allowed) {
      this.recordAudit({
        actorUsername: cleanUser || '-',
        actorRole: '-',
        action: 'AUTH_RATE_LIMIT',
        resource: 'auth',
        status: 'DENIED',
        ip,
        detail: `Terlalu banyak percobaan login gagal. Diblokir sementara ${rate.retryAfterSec} detik.`
      });
      return {
        ok: false,
        status: 429,
        message: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${Math.ceil(rate.retryAfterSec / 60)} menit.`
      };
    }

    const user = this.state.users.find((u) => u.username.toLowerCase() === cleanUser);
    if (user?.isHiddenDeveloper && this.needsDeveloperPasswordReset()) {
      this.recordAudit({
        actorUsername: user.username,
        actorRole: user.roleId,
        action: 'LOGIN_BLOCKED_RESET_REQUIRED',
        resource: 'auth',
        status: 'DENIED',
        ip,
        detail: 'Login ditahan: akun developer sedang dalam status reset kata sandi.'
      });
      return {
        ok: false,
        status: 403,
        message: 'Kata sandi developer baru saja direset. Gunakan form "Reset Kata Sandi Developer" untuk membuat kata sandi baru.'
      };
    }

    if (!user || !verifyPassword(password, user.passwordHash)) {
      this.noteFailedAttempt(rateKey);
      this.recordAudit({
        actorUsername: cleanUser || '-',
        actorRole: user?.roleId || '-',
        action: 'LOGIN_FAILED',
        resource: 'auth',
        status: 'DENIED',
        ip,
        detail: 'Kredensial tidak valid (nama pengguna atau kata sandi salah).'
      });
      return { ok: false, status: 401, message: 'Nama pengguna atau kata sandi salah.' };
    }

    if (!user.isActive) {
      this.recordAudit({
        actorUsername: user.username,
        actorRole: user.roleId,
        action: 'LOGIN_BLOCKED_INACTIVE',
        resource: 'auth',
        status: 'DENIED',
        ip,
        detail: 'Akun dinonaktifkan oleh administrator RBAC.'
      });
      return { ok: false, status: 403, message: 'Akun Anda sedang dinonaktifkan oleh Administrator IT.' };
    }

    const role = this.state.roles.find((r) => r.id === user.roleId);
    if (!role) {
      return { ok: false, status: 403, message: 'Peran pengguna tidak ditemukan di konfigurasi RBAC server.' };
    }

    this.clearFailedAttempts(rateKey);
    return this.issueSession(user, role, ip, userAgent, 'LOGIN_SUCCESS', `Login berhasil sebagai ${role.name}.`);
  }

  public authenticateByVerifiedEmail(
    email: string,
    firebaseUid: string,
    displayName: string,
    ip: string,
    userAgent: string
  ):
    | { ok: true; token: string; session: ServerSessionRecord; user: ServerUserPublic; role: RoleDefinition }
    | { ok: false; status: number; message: string } {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      return { ok: false, status: 400, message: 'Email Google terverifikasi tidak ditemukan.' };
    }

    const bootstrappedAdminEmails = getFirebaseBootstrapAdmins();

    const matchingUsers = this.state.users.filter((u) => u.email.trim().toLowerCase() === cleanEmail);
    if (matchingUsers.length > 1) {
      return { ok: false, status: 409, message: 'Email terdaftar pada beberapa akun. Hubungi administrator RBAC.' };
    }
    let user = matchingUsers[0];

    if (!user && bootstrappedAdminEmails.has(cleanEmail)) {
      const now = new Date().toISOString();
      const configuredRole = (process.env.BOOTSTRAP_DEV_ROLE_ID || 'Developer & IT Support').trim();
      const matchedRole =
        resolveRoleByIdOrName(this.state.roles, configuredRole) ??
        resolveRoleByIdOrName(this.state.roles, 'developer_it_support') ??
        resolveRoleByIdOrName(this.state.roles, 'it_admin') ??
        this.state.roles[0];
      if (!matchedRole) {
        return { ok: false, status: 500, message: 'Peran RBAC sistem tidak ditemukan.' };
      }
      const existingDev = this.state.users.find((u) => u.isHiddenDeveloper);
      if (existingDev && (!existingDev.email || existingDev.email.trim().toLowerCase() === cleanEmail)) {
        existingDev.email = cleanEmail;
        existingDev.updatedAt = now;
        user = existingDev;
      } else {
        const baseUsername = existingDev
          ? cleanEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '.').slice(0, 24) || 'staging.admin'
          : (process.env.BOOTSTRAP_DEV_USERNAME || 'dev.admin').trim().toLowerCase();
        const uniqueUsername = this.state.users.some((u) => u.username.toLowerCase() === baseUsername)
          ? `${baseUsername.slice(0, 22)}.${crypto.randomUUID().slice(0, 4)}`
          : baseUsername;
        user = {
          id: `usr-dev-${crypto.randomUUID().slice(0, 8)}`,
          username: uniqueUsername,
          fullName: displayName.trim() || (process.env.BOOTSTRAP_DEV_FULLNAME || 'Administrator AMS').trim(),
          email: cleanEmail,
          roleId: matchedRole.id,
          department: 'Developer & IT Support',
          isActive: true,
          isHiddenDeveloper: !existingDev,
          passwordHash: `firebase_sso$${crypto.randomBytes(16).toString('hex')}`,
          createdAt: now,
          updatedAt: now
        };
        this.state.users.push(user);
      }
      this.persistState();
    }

    if (!user) {
      this.recordAudit({
        actorUsername: cleanEmail,
        actorRole: '-',
        action: 'FIREBASE_LOGIN_UNREGISTERED',
        resource: 'auth',
        status: 'DENIED',
        ip,
        detail: `Login Google ditolak: email "${cleanEmail}" belum terdaftar pada RBAC server.`
      });
      return {
        ok: false,
        status: 403,
        message: `Akun Google "${cleanEmail}" belum terdaftar di RBAC AMS. Hubungi Administrator IT atau gunakan login username/sandi.`
      };
    }

    if (!user.isActive) {
      return { ok: false, status: 403, message: 'Akun Anda sedang dinonaktifkan oleh Administrator IT.' };
    }

    const role = this.state.roles.find((r) => r.id === user.roleId);
    if (!role) {
      return { ok: false, status: 403, message: 'Peran pengguna tidak ditemukan di konfigurasi RBAC server.' };
    }

    return this.issueSession(
      user,
      role,
      ip,
      userAgent,
      'FIREBASE_SSO_LOGIN',
      `Login terverifikasi via Google Firebase (${cleanEmail}, uid ${firebaseUid.slice(0, 8)}).`
    );
  }

  private resolveEffectiveRole(user: ServerUserRecord, role: RoleDefinition): RoleDefinition {
    if (!user.isHiddenDeveloper) return role;
    return {
      ...role,
      permissions: buildFullDeveloperPermissions()
    };
  }

  private issueSession(
    user: ServerUserRecord,
    role: RoleDefinition,
    ip: string,
    userAgent: string,
    auditAction: string,
    auditDetail: string
  ): { ok: true; token: string; session: ServerSessionRecord; user: ServerUserPublic; role: RoleDefinition } {
    this.pruneExpiredSessions();

    const effectiveRole = this.resolveEffectiveRole(user, role);
    const now = new Date();
    const ttlMs = 12 * 60 * 60 * 1000; // 12 jam
    const session: ServerSessionRecord = {
      id: `ses-${crypto.randomUUID()}`,
      userId: user.id,
      ip,
      userAgent: userAgent.slice(0, 180),
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + ttlMs).toISOString()
    };

    user.lastLoginAt = now.toISOString();
    this.state.sessions = [session, ...this.state.sessions].slice(0, 200);
    this.persistState();

    this.recordAudit({
      actorUsername: user.username,
      actorRole: effectiveRole.id,
      action: auditAction,
      resource: 'auth',
      targetId: session.id,
      status: 'ALLOWED',
      ip,
      detail: auditDetail
    });

    return {
      ok: true,
      token: this.signSessionId(session.id),
      session,
      user: this.toPublicUser(user),
      role: effectiveRole
    };
  }

  public needsInitialSetup(): boolean {
    return this.state.users.length === 0;
  }

  public needsDeveloperPasswordReset(): boolean {
    const reset = this.state.developerReset;
    if (!reset || !reset.required) return false;
    const hasDev = this.state.users.some((u) => u.isHiddenDeveloper);
    if (!hasDev) return false;
    return new Date(reset.expiresAt).getTime() > Date.now();
  }

  public getDeveloperResetInfo(): {
    required: boolean;
    username?: string;
    fullName?: string;
    roleName?: string;
    expiresAt?: string;
  } {
    if (!this.needsDeveloperPasswordReset()) {
      return { required: false };
    }
    const dev = this.state.users.find((u) => u.isHiddenDeveloper);
    if (!dev) return { required: false };
    const role = this.state.roles.find((r) => r.id === dev.roleId);
    return {
      required: true,
      username: dev.username,
      fullName: dev.fullName,
      roleName: role?.name ?? dev.roleId,
      expiresAt: this.state.developerReset?.expiresAt
    };
  }

  public initiateDeveloperPasswordReset(expiresHours = 24):
    | { ok: true; resetCode: string; username: string; fullName: string; roleName: string; expiresAt: string }
    | { ok: false; message: string } {
    const dev = this.state.users.find((u) => u.isHiddenDeveloper);
    if (!dev) {
      return { ok: false, message: 'Akun developer tersembunyi belum terdaftar di server.' };
    }
    const now = new Date();
    const expiresAt = new Date(now.getTime() + expiresHours * 60 * 60 * 1000).toISOString();
    const resetCode = `AMS-RESET-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const tokenHash = crypto.createHash('sha256').update(resetCode).digest('hex');

    // Cabut seluruh sesi developer dan kunci hash sandi lama agar tidak bisa dipakai sebelum sandi baru dibuat
    dev.passwordHash = `reset_pending$${crypto.randomBytes(16).toString('hex')}`;
    dev.updatedAt = now.toISOString();
    this.state.sessions = this.state.sessions.filter((s) => s.userId !== dev.id);
    this.state.developerReset = {
      required: true,
      tokenHash,
      requestedAt: now.toISOString(),
      expiresAt
    };
    this.persistState();

    this.recordAudit({
      actorUsername: 'cli-reset',
      actorRole: 'system',
      action: 'DEV_PASSWORD_RESET_REQUESTED',
      resource: 'rbac-admin',
      targetId: dev.id,
      status: 'ALLOWED',
      ip: '127.0.0.1',
      detail: `Reset kata sandi developer "${dev.username}" diaktifkan; menunggu penetapan kata sandi baru.`
    });

    const role = this.state.roles.find((r) => r.id === dev.roleId);
    return {
      ok: true,
      resetCode,
      username: dev.username,
      fullName: dev.fullName,
      roleName: role?.name ?? dev.roleId,
      expiresAt
    };
  }

  public completeDeveloperPasswordReset(
    input: { resetCode?: string; newPassword: string },
    ip: string,
    userAgent: string
  ):
    | { ok: true; token: string; session: ServerSessionRecord; user: ServerUserPublic; role: RoleDefinition }
    | { ok: false; status: number; message: string } {
    if (!this.needsDeveloperPasswordReset()) {
      return {
        ok: false,
        status: 410,
        message: 'Tidak ada permintaan reset kata sandi developer yang aktif atau masa berlaku kode sudah habis.'
      };
    }

    const rateKey = `devreset::${ip}`;
    const rate = this.checkRateLimit(rateKey);
    if (!rate.allowed) {
      return {
        ok: false,
        status: 429,
        message: `Terlalu banyak percobaan kode reset. Coba lagi dalam ${Math.ceil(rate.retryAfterSec / 60)} menit.`
      };
    }

    const provided = String(input.resetCode || '').trim();
    if (!provided) {
      return { ok: false, status: 400, message: 'Kode verifikasi reset wajib diisi.' };
    }

    const providedUpperHash = crypto.createHash('sha256').update(provided.toUpperCase()).digest('hex');
    const providedExactHash = crypto.createHash('sha256').update(provided).digest('hex');
    const expectedHash = this.state.developerReset!.tokenHash;
    const matchResetCode =
      (providedUpperHash.length === expectedHash.length &&
        crypto.timingSafeEqual(Buffer.from(providedUpperHash), Buffer.from(expectedHash))) ||
      (providedExactHash.length === expectedHash.length &&
        crypto.timingSafeEqual(Buffer.from(providedExactHash), Buffer.from(expectedHash)));

    const envTokens = [(process.env.INITIAL_SETUP_TOKEN || '').trim(), (process.env.AMS_ADMIN_TOKEN || '').trim()].filter(
      (t) => t.length >= 8
    );
    const matchEnvToken = envTokens.some(
      (tok) => tok.length === provided.length && crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(provided))
    );

    if (!matchResetCode && !matchEnvToken) {
      this.noteFailedAttempt(rateKey);
      this.recordAudit({
        actorUsername: 'reset-form',
        actorRole: 'system',
        action: 'DEV_PASSWORD_RESET_DENIED',
        resource: 'auth',
        status: 'DENIED',
        ip,
        detail: 'Percobaan reset kata sandi developer gagal karena kode verifikasi tidak cocok.'
      });
      return { ok: false, status: 403, message: 'Kode verifikasi reset tidak valid.' };
    }

    const newPassword = String(input.newPassword || '');
    if (newPassword.length < 8) {
      return { ok: false, status: 400, message: 'Kata sandi baru developer minimal 8 karakter.' };
    }

    const dev = this.state.users.find((u) => u.isHiddenDeveloper);
    if (!dev) {
      return { ok: false, status: 404, message: 'Akun developer tidak ditemukan.' };
    }
    const role =
      this.state.roles.find((r) => r.id === dev.roleId) ??
      this.state.roles.find((r) => r.id === 'developer_it_support') ??
      this.state.roles.find((r) => r.id === 'it_admin') ??
      this.state.roles[0];
    if (!role) {
      return { ok: false, status: 500, message: 'Konfigurasi peran RBAC tidak ditemukan.' };
    }

    dev.passwordHash = hashPassword(newPassword);
    dev.isActive = true;
    dev.updatedAt = new Date().toISOString();
    delete this.state.developerReset;
    this.clearFailedAttempts(rateKey);
    this.clearFailedAttempts(`${ip}::${dev.username.toLowerCase()}`);
    this.persistState();

    return this.issueSession(
      dev,
      role,
      ip,
      userAgent,
      'DEV_PASSWORD_RESET_COMPLETED',
      `Kata sandi baru developer "${dev.username}" berhasil disimpan dan sesi baru dibuka.`
    );
  }

  public bootstrapFirstDeveloper(
    input: {
      username: string;
      password: string;
      fullName: string;
      email?: string;
      setupToken?: string;
    },
    ip: string,
    userAgent: string
  ):
    | { ok: true; token: string; session: ServerSessionRecord; user: ServerUserPublic; role: RoleDefinition }
    | { ok: false; status: number; message: string } {
    if (!this.needsInitialSetup()) {
      return {
        ok: false,
        status: 410,
        message: 'Setup awal sudah selesai. Akun admin sudah terdaftar dan endpoint ini dikunci permanen.'
      };
    }

    const expectedToken = (process.env.INITIAL_SETUP_TOKEN || '').trim();
    if (expectedToken) {
      const provided = String(input.setupToken || '').trim();
      const bufA = Buffer.from(provided);
      const bufB = Buffer.from(expectedToken);
      if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
        this.recordAudit({
          actorUsername: input.username || 'setup',
          actorRole: 'system',
          action: 'BOOTSTRAP_TOKEN_INVALID',
          resource: 'rbac-admin',
          status: 'DENIED',
          ip,
          detail: 'Percobaan Setup Wizard awal dengan INITIAL_SETUP_TOKEN tidak valid.'
        });
        return { ok: false, status: 403, message: 'Token inisialisasi setup (INITIAL_SETUP_TOKEN) tidak valid.' };
      }
    }

    const username = String(input.username || '').trim().toLowerCase();
    const fullName = String(input.fullName || '').trim();
    const password = String(input.password || '');
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return {
        ok: false,
        status: 400,
        message: 'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau hubung).'
      };
    }
    if (!fullName) {
      return { ok: false, status: 400, message: 'Nama lengkap wajib diisi.' };
    }
    if (password.length < 8) {
      return { ok: false, status: 400, message: 'Kata sandi developer awal minimal 8 karakter.' };
    }

    const configuredRole = (process.env.BOOTSTRAP_DEV_ROLE_ID || 'Developer & IT Support').trim();
    const role =
      resolveRoleByIdOrName(this.state.roles, configuredRole) ??
      this.state.roles.find((r) => r.id === 'developer_it_support') ??
      this.state.roles.find((r) => r.id === 'it_admin') ??
      this.state.roles.find((r) => r.permissions['rbac-admin']?.includes('update')) ??
      this.state.roles[0];
    if (!role) {
      return { ok: false, status: 500, message: 'Peran bawaan RBAC belum tersedia di server.' };
    }

    const now = new Date().toISOString();
    const record: ServerUserRecord = {
      id: `usr-dev-${crypto.randomUUID().slice(0, 8)}`,
      username,
      fullName,
      email: String(input.email || `${username}@anugrahmitraselaras.co.id`).trim(),
      roleId: role.id,
      department: 'Developer & IT Support',
      isActive: true,
      isHiddenDeveloper: true,
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now
    };
    this.state.users.push(record);
    this.persistState();

    this.recordAudit({
      actorUsername: record.username,
      actorRole: role.id,
      action: 'RBAC_BOOTSTRAP_SETUP',
      resource: 'rbac-admin',
      targetId: record.id,
      status: 'ALLOWED',
      ip,
      detail: `Akun developer awal "${record.username}" berhasil diinisialisasi via Setup Wizard.`
    });

    return this.issueSession(
      record,
      role,
      ip,
      userAgent,
      'LOGIN_SUCCESS',
      `Setup awal selesai & masuk sebagai ${role.name}.`
    );
  }

  public upsertDeveloperFromCli(input: {
    username: string;
    passwordHash: string;
    fullName: string;
    email?: string;
    roleId?: string;
    department?: string;
  }): { ok: true; created: boolean; user: ServerUserPublic } | { ok: false; message: string } {
    const username = String(input.username || '').trim().toLowerCase();
    const fullName = String(input.fullName || '').trim();
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return {
        ok: false,
        message: 'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau hubung).'
      };
    }
    if (!fullName) return { ok: false, message: 'Nama lengkap wajib diisi.' };
    if (!isValidScryptHash(input.passwordHash)) {
      return { ok: false, message: 'Format hash password scrypt tidak valid.' };
    }
    const requestedRole = (input.roleId || 'Developer & IT Support').trim();
    const matchedRole = resolveRoleByIdOrName(this.state.roles, requestedRole);
    if (!matchedRole) {
      return { ok: false, message: `Peran "${requestedRole}" tidak ditemukan.` };
    }
    const targetRoleId = matchedRole.id;

    const now = new Date().toISOString();
    const existing = this.state.users.find((u) => u.username.toLowerCase() === username || u.isHiddenDeveloper);
    if (existing) {
      if (input.username?.trim()) existing.username = username;
      existing.fullName = fullName;
      if (input.email?.trim()) existing.email = input.email.trim();
      if (input.department?.trim()) existing.department = input.department.trim();
      existing.roleId = targetRoleId;
      existing.isActive = true;
      existing.isHiddenDeveloper = true;
      existing.passwordHash = input.passwordHash;
      existing.updatedAt = now;
      delete this.state.developerReset;
      this.persistState();
      this.recordAudit({
        actorUsername: 'cli-bootstrap',
        actorRole: 'system',
        action: 'CLI_USER_UPDATED',
        resource: 'rbac-admin',
        targetId: existing.id,
        status: 'ALLOWED',
        ip: '127.0.0.1',
        detail: `Akun developer tersembunyi "${existing.username}" diperbarui lewat skrip CLI bootstrap.`
      });
      return { ok: true, created: false, user: this.toPublicUser(existing) };
    }

    const record: ServerUserRecord = {
      id: `usr-dev-${crypto.randomUUID().slice(0, 8)}`,
      username,
      fullName,
      email: String(input.email || `${username}@anugrahmitraselaras.co.id`).trim(),
      roleId: targetRoleId,
      department: String(input.department || 'Developer & IT Support').trim(),
      isActive: true,
      isHiddenDeveloper: true,
      passwordHash: input.passwordHash,
      createdAt: now,
      updatedAt: now
    };
    this.state.users.push(record);
    this.persistState();
    this.recordAudit({
      actorUsername: 'cli-bootstrap',
      actorRole: 'system',
      action: 'CLI_USER_CREATED',
      resource: 'rbac-admin',
      targetId: record.id,
      status: 'ALLOWED',
      ip: '127.0.0.1',
      detail: `Akun developer "${record.username}" dibuat permanen lewat skrip CLI bootstrap.`
    });
    return { ok: true, created: true, user: this.toPublicUser(record) };
  }

  public resolveToken(token?: string | null): {
    session: ServerSessionRecord;
    user: ServerUserPublic;
    role: RoleDefinition;
  } | null {
    if (!token) return null;
    const sessionId = this.verifyTokenSignature(token);
    if (!sessionId) return null;

    const session = this.state.sessions.find((s) => s.id === sessionId);
    if (!session) return null;

    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      this.state.sessions = this.state.sessions.filter((s) => s.id !== sessionId);
      this.persistState();
      return null;
    }

    const user = this.state.users.find((u) => u.id === session.userId);
    if (!user || !user.isActive) {
      this.state.sessions = this.state.sessions.filter((s) => s.userId !== session.userId);
      this.persistState();
      return null;
    }

    const role = this.state.roles.find((r) => r.id === user.roleId);
    if (!role) return null;

    return {
      session,
      user: this.toPublicUser(user),
      role: this.resolveEffectiveRole(user, role)
    };
  }

  public resolveSessionById(sessionId?: string | null): boolean {
    if (!sessionId) return false;
    const session = this.state.sessions.find((s) => s.id === sessionId);
    if (!session) return false;
    if (new Date(session.expiresAt).getTime() <= Date.now()) return false;
    const user = this.state.users.find((u) => u.id === session.userId);
    if (!user || !user.isActive) return false;
    const role = this.state.roles.find((r) => r.id === user.roleId);
    return Boolean(role);
  }

  public revokeSession(sessionId: string, actorUsername: string, actorRole: string, ip: string): boolean {
    const target = this.state.sessions.find((s) => s.id === sessionId);
    if (!target) return false;
    const targetUser = this.state.users.find((u) => u.id === target.userId);
    if (targetUser?.isHiddenDeveloper) return false;
    this.persistWithAudit({ ...this.state, sessions: this.state.sessions.filter((s) => s.id !== sessionId) }, {
      actorUsername,
      actorRole,
      action: 'SESSION_REVOKED',
      resource: 'rbac-admin',
      targetId: sessionId,
      status: 'ALLOWED',
      ip,
      detail: `Sesi milik ${targetUser?.username || target.userId} dicabut.`
    });
    return true;
  }

  public endOwnSession(sessionId: string, userId: string, ip: string): boolean {
    const target = this.state.sessions.find((session) => session.id === sessionId && session.userId === userId);
    const user = this.state.users.find((item) => item.id === userId);
    if (!target || !user) return false;
    this.persistWithAudit({ ...this.state, sessions: this.state.sessions.filter((session) => session.id !== sessionId) }, {
      actorUsername: user.username,
      actorRole: user.roleId,
      action: 'SESSION_REVOKED',
      resource: 'rbac-admin',
      targetId: sessionId,
      status: 'ALLOWED',
      ip,
      detail: `Sesi milik ${user.username} dicabut.`
    });
    return true;
  }

  public changeOwnPassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    ip: string
  ): { ok: true } | { ok: false; status: number; message: string } {
    const user = this.state.users.find((u) => u.id === userId);
    if (!user) return { ok: false, status: 404, message: 'Pengguna tidak ditemukan.' };
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      return { ok: false, status: 400, message: 'Kata sandi saat ini tidak cocok.' };
    }
    if (newPassword.length < 6) {
      return { ok: false, status: 400, message: 'Kata sandi baru minimal 6 karakter.' };
    }
    const updatedUser = { ...user, passwordHash: hashPassword(newPassword), updatedAt: new Date().toISOString() };
    this.persistWithAudit({ ...this.state, users: this.state.users.map((item) => item.id === userId ? updatedUser : item) }, {
      actorUsername: user.username,
      actorRole: user.roleId,
      action: 'PASSWORD_CHANGED',
      resource: 'auth',
      targetId: user.id,
      status: 'ALLOWED',
      ip,
      detail: 'Pengguna memperbarui kata sandi akun sendiri.'
    });
    return { ok: true };
  }

  public listRoles(): RoleDefinition[] {
    return this.state.roles;
  }

  public createRole(
    input: { id?: string; name: string; description?: string; permissions?: unknown },
    actorUsername: string,
    actorRole: string,
    ip: string
  ): { ok: true; role: RoleDefinition } | { ok: false; status: number; message: string } {
    const cleanName = String(input.name || '').trim();
    if (!cleanName) return { ok: false, status: 400, message: 'Nama peran wajib diisi.' };

    const slug = (input.id || cleanName)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!slug) return { ok: false, status: 400, message: 'ID peran tidak valid.' };
    if (this.state.roles.some((r) => r.id === slug)) {
      return { ok: false, status: 409, message: `ID peran "${slug}" sudah terdaftar.` };
    }

    const role: RoleDefinition = {
      id: slug,
      name: cleanName,
      description: String(input.description || '').trim(),
      isSystem: false,
      permissions: sanitizePermissions(input.permissions),
      updatedAt: new Date().toISOString()
    };
    this.persistWithAudit({ ...this.state, roles: [...this.state.roles, role] }, {
      actorUsername,
      actorRole,
      action: 'ROLE_CREATED',
      resource: 'rbac-admin',
      targetId: role.id,
      status: 'ALLOWED',
      ip,
      detail: `Peran baru "${role.name}" (${role.id}) dibuat.`
    });
    return { ok: true, role };
  }

  public updateRole(
    roleId: string,
    input: { name?: string; description?: string; permissions?: unknown },
    actorUsername: string,
    actorRole: string,
    ip: string
  ): { ok: true; role: RoleDefinition } | { ok: false; status: number; message: string } {
    const existingRole = this.state.roles.find((r) => r.id === roleId);
    if (!existingRole) return { ok: false, status: 404, message: 'Peran tidak ditemukan.' };
    const role = { ...existingRole };

    if (typeof input.name === 'string' && input.name.trim()) {
      role.name = input.name.trim();
    }
    if (typeof input.description === 'string') {
      role.description = input.description.trim();
    }
    if (input.permissions !== undefined) {
      const nextPerms = sanitizePermissions(input.permissions);
      // Cegah penguncian diri sendiri untuk role it_admin & developer_it_support agar selalu ada pengelola RBAC
      if (role.id === 'it_admin' || role.id === 'developer_it_support') {
        nextPerms['rbac-admin'] = ['view', 'create', 'update', 'delete'];
        nextPerms['it-traceability'] = Array.from(new Set([...(nextPerms['it-traceability'] || []), 'view']));
      }
      const hadAdmin = role.permissions['rbac-admin']?.includes('view') && role.permissions['rbac-admin']?.includes('update');
      const hasAdmin = nextPerms['rbac-admin']?.includes('view') && nextPerms['rbac-admin']?.includes('update');
      const hasActiveUsers = this.state.users.some((u) => !u.isHiddenDeveloper && u.isActive && u.roleId === roleId);
      const otherAdminExists = this.state.users.some((u) => {
        if (u.isHiddenDeveloper || !u.isActive || u.roleId === roleId) return false;
        const permissions = this.state.roles.find((r) => r.id === u.roleId)?.permissions['rbac-admin'];
        return permissions?.includes('view') && permissions.includes('update');
      });
      if (hadAdmin && !hasAdmin && hasActiveUsers && !otherAdminExists) {
        return { ok: false, status: 400, message: 'Tidak dapat mencabut hak dari satu-satunya peran pengelola RBAC aktif.' };
      }
      role.permissions = nextPerms;
    }
    role.updatedAt = new Date().toISOString();
    this.persistWithAudit({ ...this.state, roles: this.state.roles.map((item) => item.id === roleId ? role : item) }, {
      actorUsername,
      actorRole,
      action: 'ROLE_UPDATED',
      resource: 'rbac-admin',
      targetId: role.id,
      status: 'ALLOWED',
      ip,
      detail: `Matriks izin peran "${role.name}" diperbarui.`
    });
    return { ok: true, role };
  }

  public deleteRole(
    roleId: string,
    actorUsername: string,
    actorRole: string,
    ip: string
  ): { ok: true } | { ok: false; status: number; message: string } {
    const role = this.state.roles.find((r) => r.id === roleId);
    if (!role) return { ok: false, status: 404, message: 'Peran tidak ditemukan.' };
    if (role.isSystem) {
      return { ok: false, status: 400, message: 'Peran bawaan sistem tidak dapat dihapus.' };
    }
    if (this.state.users.some((u) => u.roleId === roleId)) {
      return { ok: false, status: 409, message: 'Masih ada pengguna yang menggunakan peran ini. Pindahkan peran mereka terlebih dahulu.' };
    }
    this.persistWithAudit({ ...this.state, roles: this.state.roles.filter((r) => r.id !== roleId) }, {
      actorUsername,
      actorRole,
      action: 'ROLE_DELETED',
      resource: 'rbac-admin',
      targetId: roleId,
      status: 'ALLOWED',
      ip,
      detail: `Peran kustom "${role.name}" (${roleId}) dihapus.`
    });
    return { ok: true };
  }

  public listUsers(): ServerUserPublic[] {
    return this.state.users.filter((u) => !u.isHiddenDeveloper).map((u) => this.toPublicUser(u));
  }

  public createUser(
    input: {
      username: string;
      password: string;
      fullName: string;
      email?: string;
      employeeId?: string;
      roleId: string;
      department?: string;
      isActive?: boolean;
    },
    actorUsername: string,
    actorRole: string,
    ip: string
  ): { ok: true; user: ServerUserPublic } | { ok: false; status: number; message: string } {
    const username = String(input.username || '').trim().toLowerCase();
    const fullName = String(input.fullName || '').trim();
    const password = String(input.password || '');
    const roleId = String(input.roleId || '').trim();
    const email = String(input.email || '').trim();

    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return { ok: false, status: 400, message: 'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau hubung).' };
    }
    if (!fullName) return { ok: false, status: 400, message: 'Nama lengkap wajib diisi.' };
    if (password.length < 6) return { ok: false, status: 400, message: 'Kata sandi awal minimal 6 karakter.' };
    if (!this.state.roles.some((r) => r.id === roleId)) {
      return { ok: false, status: 400, message: 'Peran RBAC tidak ditemukan.' };
    }
    const employeeId = String(input.employeeId || '').trim() || undefined;
    if (employeeId && employeeId.length > 128) {
      return { ok: false, status: 400, message: 'ID karyawan HRIS maksimal 128 karakter.' };
    }
    if (['karyawan', 'sales_medrep', 'sales_manager'].includes(roleId) && !employeeId) {
      return { ok: false, status: 400, message: 'Peran self-service wajib ditautkan ke ID karyawan HRIS.' };
    }
    if (employeeId && this.state.users.some((u) => u.employeeId === employeeId)) {
      return { ok: false, status: 409, message: 'ID karyawan HRIS sudah ditautkan ke akun lain.' };
    }
    if (this.state.users.some((u) => u.username.toLowerCase() === username)) {
      return { ok: false, status: 409, message: `Username "${username}" sudah digunakan.` };
    }
    if (email && this.state.users.some((u) => u.email.trim().toLowerCase() === email.toLowerCase())) {
      return { ok: false, status: 409, message: 'Email sudah digunakan oleh akun lain.' };
    }

    const now = new Date().toISOString();
    const record: ServerUserRecord = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      username,
      fullName,
      email,
      ...(employeeId ? { employeeId } : {}),
      roleId,
      department: String(input.department || 'Umum').trim(),
      isActive: input.isActive !== false,
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now
    };
    const auditEntry: ServerAuditEntry = {
      id: `aud-${crypto.randomUUID()}`,
      timestamp: now,
      actorUsername,
      actorRole,
      action: 'USER_CREATED',
      resource: 'rbac-admin',
      targetId: record.id,
      status: 'ALLOWED',
      ip,
      detail: `Akun baru "${record.username}" dibuat dengan peran ${record.roleId}.`
    };
    const nextState: RbacDatabaseState = {
      ...this.state,
      users: [...this.state.users, record],
      auditLogs: [auditEntry, ...this.state.auditLogs]
    };

    this.persistState(nextState);
    this.state = nextState;
    return { ok: true, user: this.toPublicUser(record) };
  }

  private countActiveRbacAdmins(excludeUserId?: string): number {
    const adminRoles = new Set(
      this.state.roles
        .filter((r) => r.permissions['rbac-admin']?.includes('update') && r.permissions['rbac-admin']?.includes('view'))
        .map((r) => r.id)
    );
    return this.state.users.filter(
      (u) => !u.isHiddenDeveloper && u.id !== excludeUserId && u.isActive && adminRoles.has(u.roleId)
    ).length;
  }

  public updateUser(
    userId: string,
    input: {
      fullName?: string;
      email?: string;
      employeeId?: string;
      roleId?: string;
      department?: string;
      isActive?: boolean;
      newPassword?: string;
    },
    actorUserId: string,
    actorUsername: string,
    actorRole: string,
    ip: string
  ): { ok: true; user: ServerUserPublic } | { ok: false; status: number; message: string } {
    const user = this.state.users.find((u) => u.id === userId);
    if (!user || user.isHiddenDeveloper) return { ok: false, status: 404, message: 'Pengguna tidak ditemukan.' };

    const nextRoleId = typeof input.roleId === 'string' ? input.roleId.trim() : user.roleId;
    if (!this.state.roles.some((r) => r.id === nextRoleId)) {
      return { ok: false, status: 400, message: 'Peran RBAC tidak valid.' };
    }
    const nextEmployeeId =
      typeof input.employeeId === 'string' ? input.employeeId.trim() || undefined : user.employeeId;
    if (nextEmployeeId && nextEmployeeId.length > 128) {
      return { ok: false, status: 400, message: 'ID karyawan HRIS maksimal 128 karakter.' };
    }
    if (['karyawan', 'sales_medrep', 'sales_manager'].includes(nextRoleId) && !nextEmployeeId) {
      return { ok: false, status: 400, message: 'Peran self-service wajib ditautkan ke ID karyawan HRIS.' };
    }
    if (
      nextEmployeeId &&
      this.state.users.some((u) => u.id !== userId && u.employeeId === nextEmployeeId)
    ) {
      return { ok: false, status: 409, message: 'ID karyawan HRIS sudah ditautkan ke akun lain.' };
    }

    const nextActive = typeof input.isActive === 'boolean' ? input.isActive : user.isActive;
    const currentRoleObj = this.state.roles.find((r) => r.id === user.roleId);
    const nextRoleObj = this.state.roles.find((r) => r.id === nextRoleId);
    const wasActiveRbacAdmin = Boolean(
      user.isActive &&
        currentRoleObj?.permissions['rbac-admin']?.includes('update') &&
        currentRoleObj?.permissions['rbac-admin']?.includes('view')
    );
    const nextHasAdmin = Boolean(
      nextRoleObj?.permissions['rbac-admin']?.includes('update') &&
        nextRoleObj?.permissions['rbac-admin']?.includes('view')
    );

    if (wasActiveRbacAdmin && (!nextActive || !nextHasAdmin) && this.countActiveRbacAdmins(user.id) === 0) {
      return {
        ok: false,
        status: 400,
        message: 'Tidak dapat menonaktifkan atau mencabut hak admin dari satu-satunya pengelola RBAC aktif.'
      };
    }

    if (user.id === actorUserId && !nextActive) {
      return { ok: false, status: 400, message: 'Anda tidak dapat menonaktifkan akun Anda sendiri yang sedang aktif.' };
    }

    const nextEmail = typeof input.email === 'string' ? input.email.trim() : user.email;
    if (nextEmail && nextEmail.toLowerCase() !== user.email.trim().toLowerCase() && this.state.users.some(
      (other) => other.id !== userId && other.email.trim().toLowerCase() === nextEmail.toLowerCase()
    )) {
      return { ok: false, status: 409, message: 'Email sudah digunakan oleh akun lain.' };
    }
    const newPassword = typeof input.newPassword === 'string' ? input.newPassword : '';
    const passwordReset = newPassword.length > 0;
    if (passwordReset && newPassword.length < 6) {
      return { ok: false, status: 400, message: 'Kata sandi baru minimal 6 karakter.' };
    }

    const updatedUser: ServerUserRecord = {
      ...user,
      fullName: typeof input.fullName === 'string' && input.fullName.trim() ? input.fullName.trim() : user.fullName,
      email: nextEmail,
      employeeId: nextEmployeeId,
      department: typeof input.department === 'string' && input.department.trim() ? input.department.trim() : user.department,
      roleId: nextRoleId,
      isActive: nextActive,
      passwordHash: passwordReset ? hashPassword(newPassword) : user.passwordHash,
      updatedAt: new Date().toISOString()
    };
    const auditEntry: ServerAuditEntry = {
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      actorUsername,
      actorRole,
      action: 'USER_UPDATED',
      resource: 'rbac-admin',
      targetId: user.id,
      status: 'ALLOWED',
      ip,
      detail: `Akun "${user.username}" diperbarui (peran: ${updatedUser.roleId}, aktif: ${updatedUser.isActive ? 'Ya' : 'Tidak'}).`
    };
    const nextState: RbacDatabaseState = {
      ...this.state,
      users: this.state.users.map((item) => item.id === userId ? updatedUser : item),
      sessions: !nextActive || (passwordReset && user.id !== actorUserId)
        ? this.state.sessions.filter((session) => session.userId !== user.id)
        : this.state.sessions,
      auditLogs: [auditEntry, ...this.state.auditLogs]
    };
    this.persistState(nextState);
    this.state = nextState;
    return { ok: true, user: this.toPublicUser(updatedUser) };
  }

  public deleteUser(
    userId: string,
    actorUserId: string,
    actorUsername: string,
    actorRole: string,
    ip: string
  ): { ok: true } | { ok: false; status: number; message: string } {
    if (userId === actorUserId) {
      return { ok: false, status: 400, message: 'Anda tidak dapat menghapus akun yang sedang digunakan.' };
    }
    const user = this.state.users.find((u) => u.id === userId);
    if (!user || user.isHiddenDeveloper) return { ok: false, status: 404, message: 'Pengguna tidak ditemukan.' };
    const currentRoleObj = this.state.roles.find((r) => r.id === user.roleId);
    const wasActiveRbacAdmin = Boolean(
      user.isActive &&
        currentRoleObj?.permissions['rbac-admin']?.includes('update') &&
        currentRoleObj?.permissions['rbac-admin']?.includes('view')
    );
    if (wasActiveRbacAdmin && this.countActiveRbacAdmins(user.id) === 0) {
      return { ok: false, status: 400, message: 'Tidak dapat menghapus satu-satunya pengelola RBAC aktif.' };
    }

    this.persistWithAudit({
      ...this.state,
      users: this.state.users.filter((u) => u.id !== userId),
      sessions: this.state.sessions.filter((s) => s.userId !== userId)
    }, {
      actorUsername,
      actorRole,
      action: 'USER_DELETED',
      resource: 'rbac-admin',
      targetId: userId,
      status: 'ALLOWED',
      ip,
      detail: `Akun "${user.username}" dihapus dari server.`
    });
    return { ok: true };
  }

  public listAllUsersForCloudSync(): ServerUserRecord[] {
    return this.state.users.map((u) => ({ ...u }));
  }

  public hydrateFromCloud(input: {
    roles?: RoleDefinition[];
    users?: ServerUserRecord[];
  }): { rolesApplied: number; usersApplied: number } {
    let rolesApplied = 0;
    let usersApplied = 0;

    if (Array.isArray(input.roles)) {
      for (const incomingRole of input.roles) {
        if (!incomingRole?.id || !incomingRole?.name) continue;
        const idx = this.state.roles.findIndex((r) => r.id === incomingRole.id);
        if (idx === -1) {
          this.state.roles.push({
            id: incomingRole.id,
            name: incomingRole.name,
            description: incomingRole.description || '',
            isSystem: Boolean(incomingRole.isSystem),
            permissions: sanitizePermissions(incomingRole.permissions),
            updatedAt: incomingRole.updatedAt || new Date().toISOString()
          });
          rolesApplied += 1;
        } else {
          const curTime = new Date(this.state.roles[idx].updatedAt || 0).getTime();
          const incTime = new Date(incomingRole.updatedAt || 0).getTime();
          if (incTime > curTime) {
            this.state.roles[idx] = {
              ...this.state.roles[idx],
              name: incomingRole.name,
              description: incomingRole.description || '',
              permissions: sanitizePermissions(incomingRole.permissions),
              updatedAt: incomingRole.updatedAt || new Date().toISOString()
            };
            rolesApplied += 1;
          }
        }
      }
    }

    if (Array.isArray(input.users)) {
      for (const incomingUser of input.users) {
        if (!incomingUser?.id || !incomingUser?.username || !incomingUser?.roleId) continue;
        const idx = this.state.users.findIndex(
          (u) => u.id === incomingUser.id || u.username.toLowerCase() === incomingUser.username.toLowerCase()
        );
        if (idx === -1) {
          this.state.users.push({
            id: incomingUser.id,
            username: incomingUser.username.toLowerCase(),
            fullName: incomingUser.fullName,
            email: incomingUser.email || '',
            ...(incomingUser.employeeId ? { employeeId: incomingUser.employeeId } : {}),
            roleId: incomingUser.roleId,
            department: incomingUser.department || 'Umum',
            isActive: incomingUser.isActive !== false,
            isHiddenDeveloper: Boolean(incomingUser.isHiddenDeveloper),
            passwordHash: incomingUser.passwordHash,
            createdAt: incomingUser.createdAt || new Date().toISOString(),
            updatedAt: incomingUser.updatedAt || new Date().toISOString()
          });
          usersApplied += 1;
        } else {
          const curTime = new Date(this.state.users[idx].updatedAt || 0).getTime();
          const incTime = new Date(incomingUser.updatedAt || 0).getTime();
          if (incTime > curTime) {
            this.state.users[idx] = {
              ...this.state.users[idx],
              username: incomingUser.username.toLowerCase(),
              fullName: incomingUser.fullName,
              email: incomingUser.email || this.state.users[idx].email,
              ...(typeof incomingUser.employeeId === 'string'
                ? { employeeId: incomingUser.employeeId.trim() || undefined }
                : {}),
              roleId: incomingUser.roleId,
              department: incomingUser.department || this.state.users[idx].department,
              isActive: incomingUser.isActive !== false,
              passwordHash: incomingUser.passwordHash || this.state.users[idx].passwordHash,
              updatedAt: incomingUser.updatedAt || new Date().toISOString()
            };
            usersApplied += 1;
          }
        }
      }
    }

    if (rolesApplied > 0 || usersApplied > 0) {
      this.persistState();
    }
    return { rolesApplied, usersApplied };
  }

  public listActiveSessions(currentSessionId?: string): ServerSessionSummary[] {
    this.pruneExpiredSessions();
    return this.state.sessions
      .filter((s) => {
        const u = this.state.users.find((usr) => usr.id === s.userId);
        return Boolean(u && !u.isHiddenDeveloper);
      })
      .map((s) => {
        const u = this.state.users.find((usr) => usr.id === s.userId);
        const r = u ? this.state.roles.find((rl) => rl.id === u.roleId) : undefined;
        return {
          ...s,
          username: u?.username ?? 'unknown',
          fullName: u?.fullName ?? 'Pengguna Tidak Dikenal',
          roleId: u?.roleId ?? '-',
          roleName: r?.name ?? '-',
          isCurrent: s.id === currentSessionId
        };
      });
  }
}
