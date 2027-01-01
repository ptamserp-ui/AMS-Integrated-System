import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Database,
  Download,
  FileSpreadsheet,
  GitBranch,
  History,
  KeyRound,
  Search,
  Settings2,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import type {
  GenericMasterRecord,
  MasterAuditEntry,
  MasterCodeFormatRule,
  MasterProductUnified,
  MasterSubmenuId
} from '../../../types/masterDatabase';
import {
  buildExcelSpreadsheetXml,
  formatMasterCode,
  triggerBrowserDownload
} from '../../../utils/masterDatabase';
import {
  MASTER_DB_RELATIONAL_SCHEMA,
  MASTER_SUBMENU_DEFINITIONS
} from '../../../utils/masterDatabaseSchemas';

export function MasterCodeAndAuditView({
  codeRules,
  auditLogs,
  products,
  collections,
  canConfigure,
  canApprove,
  onSaveCodeRules,
  onQuickApproveRecord
}: {
  codeRules: Record<string, MasterCodeFormatRule>;
  auditLogs: MasterAuditEntry[];
  products: MasterProductUnified[];
  collections: Record<string, GenericMasterRecord[]>;
  canConfigure: boolean;
  canApprove: boolean;
  onSaveCodeRules: (nextRules: Record<string, MasterCodeFormatRule>) => void;
  onQuickApproveRecord: (submenuId: MasterSubmenuId, recordId: string, approved: boolean) => void;
}) {
  const [tab, setTab] = useState<'approval' | 'codes' | 'audit'>('approval');
  const [auditSearch, setAuditSearch] = useState('');
  const [draftRules, setDraftRules] = useState<Record<string, MasterCodeFormatRule>>(codeRules);
  const [savedMsg, setSavedMsg] = useState('');

  const pendingItems = useMemo(() => {
    const list: Array<{
      submenuId: MasterSubmenuId;
      submenuLabel: string;
      id: string;
      code: string;
      name: string;
      createdBy: string;
      createdAt: string;
    }> = [];
    for (const p of products) {
      if (p.approvalStatus === 'Pending Approval') {
        list.push({
          submenuId: 'product-master',
          submenuLabel: 'Product Master',
          id: p.id,
          code: p.skuCode,
          name: p.productName,
          createdBy: p.modifiedBy || p.createdBy,
          createdAt: p.modifiedAt || p.createdAt
        });
      }
    }
    for (const def of MASTER_SUBMENU_DEFINITIONS) {
      if (def.id === 'product-master') continue;
      for (const r of collections[def.id] ?? []) {
        if (r.approvalStatus === 'Pending Approval') {
          list.push({
            submenuId: def.id,
            submenuLabel: def.label,
            id: r.id,
            code: r.code,
            name: r.name,
            createdBy: r.modifiedBy || r.createdBy,
            createdAt: r.modifiedAt || r.createdAt
          });
        }
      }
    }
    return list;
  }, [products, collections]);

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((l) =>
      `${l.submenuLabel} ${l.recordCode} ${l.recordName} ${l.action} ${l.actorName}`
        .toLowerCase()
        .includes(q)
    );
  }, [auditLogs, auditSearch]);

  const exportAuditExcel = () => {
    const cols = [
      { key: 'timestamp', label: 'Timestamp' },
      { key: 'submenuLabel', label: 'Submenu' },
      { key: 'recordCode', label: 'Code' },
      { key: 'recordName', label: 'Name' },
      { key: 'action', label: 'Action' },
      { key: 'actorName', label: 'Actor' },
      { key: 'actorRole', label: 'Role' }
    ];
    const xml = buildExcelSpreadsheetXml(
      'Master Audit Trail',
      cols,
      filteredLogs as unknown as Array<Record<string, unknown>>
    );
    triggerBrowserDownload(`master-audit-trail-${new Date().toISOString().slice(0, 10)}.xls`, xml, 'application/vnd.ms-excel');
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-2xs font-bold text-blue-700">
              E.2 · Governance &amp; Compliance
            </span>
            <h2 className="mt-1.5 text-xl font-bold text-slate-900">
              Maker-Checker Approval, Format Kode Otomatis &amp; Audit Trail
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Pusat kendali otorisasi dua tahap (Maker-Checker), format penomoran kode otomatis per master, dan jejak audit perubahan data.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['approval', `Maker-Checker (${pendingItems.length})`, ShieldCheck],
                ['codes', 'Format Kode Otomatis', Settings2],
                ['audit', `Audit Trail (${auditLogs.length})`, History]
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  tab === id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {savedMsg}
        </div>
      )}

      {tab === 'approval' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Antrean Persetujuan Maker-Checker ({pendingItems.length})
          </h3>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                  <th className="px-3.5 py-3 font-bold">Modul / Submenu</th>
                  <th className="px-3.5 py-3 font-bold">Kode</th>
                  <th className="px-3.5 py-3 font-bold">Nama Master</th>
                  <th className="px-3.5 py-3 font-bold">Diajukan Oleh (Maker)</th>
                  <th className="px-3.5 py-3 text-right font-bold">Keputusan Checker</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingItems.map((item) => (
                  <tr key={`${item.submenuId}-${item.id}`} className="hover:bg-slate-50">
                    <td className="px-3.5 py-3 font-medium text-slate-700">{item.submenuLabel}</td>
                    <td className="px-3.5 py-3 font-mono font-bold text-blue-700">{item.code}</td>
                    <td className="px-3.5 py-3 font-semibold text-slate-900">{item.name}</td>
                    <td className="px-3.5 py-3 text-slate-600">
                      {item.createdBy} · <span className="font-mono text-2xs">{item.createdAt.slice(0, 16).replace('T', ' ')}</span>
                    </td>
                    <td className="px-3.5 py-3 text-right">
                      {canApprove ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => onQuickApproveRecord(item.submenuId, item.id, true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickApproveRecord(item.submenuId, item.id, false)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-2xs text-slate-400">Menunggu PJT / Approver</span>
                      )}
                    </td>
                  </tr>
                ))}
                {pendingItems.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      Seluruh master data telah terotorisasi. Tidak ada antrean Pending Approval saat ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'codes' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Konfigurasi Format Kode Unik Otomatis &amp; Kebijakan Approval (Business Rule #1 &amp; #2)
              </h3>
              <p className="text-2xs text-slate-500">
                Administrator dapat menyesuaikan prefix, pemisah, tahun, jumlah digit, dan kewajiban Maker-Checker per master.
              </p>
            </div>
            {canConfigure && (
              <button
                type="button"
                onClick={() => {
                  onSaveCodeRules(draftRules);
                  setSavedMsg('Konfigurasi format kode otomatis & kebijakan Maker-Checker berhasil disimpan.');
                }}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                Simpan Konfigurasi Kode
              </button>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                  <th className="px-3 py-2.5 font-bold">Submenu Master</th>
                  <th className="px-3 py-2.5 font-bold">Prefix</th>
                  <th className="px-3 py-2.5 font-bold">Separator</th>
                  <th className="px-3 py-2.5 font-bold">Tahun</th>
                  <th className="px-3 py-2.5 font-bold">Digit</th>
                  <th className="px-3 py-2.5 font-bold">Contoh Kode Berikutnya</th>
                  <th className="px-3 py-2.5 font-bold">Wajib Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MASTER_SUBMENU_DEFINITIONS.map((def) => {
                  const rule = draftRules[def.id] ?? {
                    submenuId: def.id,
                    label: def.label,
                    prefix: def.defaultPrefix,
                    separator: '-',
                    includeYear: false,
                    padDigits: 4,
                    nextSequence: 1,
                    requiresApproval: def.requiresApprovalByDefault
                  };
                  return (
                    <tr key={def.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-semibold text-slate-800">
                        <span className="mr-1.5 font-mono text-2xs text-blue-600">{def.numberLabel}</span>
                        {def.label}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          disabled={!canConfigure}
                          value={rule.prefix}
                          onChange={(e) =>
                            setDraftRules({
                              ...draftRules,
                              [def.id]: { ...rule, prefix: e.target.value.toUpperCase().slice(0, 10) }
                            })
                          }
                          className="w-24 rounded-lg border border-slate-200 px-2 py-1 font-mono text-xs uppercase"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          disabled={!canConfigure}
                          value={rule.separator}
                          onChange={(e) =>
                            setDraftRules({
                              ...draftRules,
                              [def.id]: { ...rule, separator: e.target.value as '-' | '/' | '' }
                            })
                          }
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                        >
                          <option value="-">-</option>
                          <option value="/">/</option>
                          <option value="">(Tanpa)</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          disabled={!canConfigure}
                          checked={rule.includeYear}
                          onChange={(e) =>
                            setDraftRules({
                              ...draftRules,
                              [def.id]: { ...rule, includeYear: e.target.checked }
                            })
                          }
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={2}
                          max={8}
                          disabled={!canConfigure}
                          value={rule.padDigits}
                          onChange={(e) =>
                            setDraftRules({
                              ...draftRules,
                              [def.id]: { ...rule, padDigits: Number(e.target.value) || 4 }
                            })
                          }
                          className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2 font-mono font-bold text-blue-700">
                        {formatMasterCode(rule, rule.nextSequence)}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          disabled={!canConfigure}
                          checked={rule.requiresApproval}
                          onChange={(e) =>
                            setDraftRules({
                              ...draftRules,
                              [def.id]: { ...rule, requiresApproval: e.target.checked }
                            })
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'audit' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Cari kode, submenu, aksi, atau nama pelaku..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={exportAuditExcel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Export Audit Excel
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                  <th className="px-3 py-2.5 font-bold">Timestamp</th>
                  <th className="px-3 py-2.5 font-bold">Submenu</th>
                  <th className="px-3 py-2.5 font-bold">Record</th>
                  <th className="px-3 py-2.5 font-bold">Action</th>
                  <th className="px-3 py-2.5 font-bold">Actor</th>
                  <th className="px-3 py-2.5 font-bold">Field Diffs (Old → New)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-2xs text-slate-500">
                      {l.timestamp.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-700">{l.submenuLabel}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-mono font-bold text-blue-700">{l.recordCode}</span>{' '}
                      <span className="text-slate-800">{l.recordName}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-2xs font-bold text-blue-700">
                        {l.action}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {l.actorName} <span className="text-2xs text-slate-400">({l.actorRole})</span>
                    </td>
                    <td className="px-3 py-2.5 text-2xs text-slate-600">
                      {l.changes.map((c) => `${c.label}: ${c.oldValue} → ${c.newValue}`).join(' · ') || '—'}
                    </td>
                  </tr>
                ))}
                {filteredLogs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">
                      Tidak ada log audit yang cocok.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export function MasterSchemaAndErdView() {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-2xs font-bold text-blue-700">
              E.3 · Relational Database Architecture &amp; REST API
            </span>
            <h2 className="mt-1.5 text-xl font-bold text-slate-900">
              PostgreSQL 16 Normalized Schema, ERD &amp; REST API Structure
            </h2>
            <p className="mt-0.5 max-w-3xl text-xs text-slate-600">
              Arsitektur basis data ternormalisasi (3NF) tanpa satu tabel monolitik — mendukung Multi-Company, Multi-Branch, Multi-Warehouse, Soft Delete, Maker-Checker, RBAC, dan Referential Integrity (<code>ON DELETE RESTRICT</code>).
            </p>
          </div>
          <div className="flex items-center gap-2 text-2xs font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            <Database className="h-4 w-4 text-blue-600" />
            docs/erd-master-database.sql (38 Tabel Normalisasi)
          </div>
        </div>
      </div>

      {/* Visual ERD Diagram */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900">Entity Relationship Diagram (ERD) — Master Database</h3>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-4 text-xs">
          <div className="rounded-xl border-2 border-slate-300 bg-slate-50 p-3.5 space-y-2">
            <p className="font-mono text-2xs font-bold uppercase text-slate-500">0. Multi-Entity &amp; Governance</p>
            <div className="rounded-lg bg-white p-2.5 border border-slate-200">
              <p className="font-mono font-bold text-slate-900">mst_companies (PK: id)</p>
              <p className="text-2xs text-slate-500">1 ──► N mst_branches</p>
              <p className="text-2xs text-slate-500">1 ──► N mst_warehouses</p>
              <p className="text-2xs text-slate-500">1 ──► N mst_warehouse_zones</p>
            </div>
            <div className="rounded-lg bg-white p-2.5 border border-slate-200">
              <p className="font-mono font-bold text-slate-900">mst_code_sequences</p>
              <p className="font-mono font-bold text-slate-900 mt-1">mst_approval_requests</p>
              <p className="font-mono font-bold text-slate-900 mt-1">mst_audit_logs</p>
            </div>
          </div>

          <div className="rounded-xl border-2 border-blue-200 bg-blue-50/40 p-3.5 space-y-2">
            <p className="font-mono text-2xs font-bold uppercase text-blue-700">A. Master Product (15 Tabel)</p>
            <div className="rounded-lg bg-white p-2.5 border border-blue-200">
              <p className="font-mono font-bold text-blue-800">mst_products (PK: id)</p>
              <p className="text-2xs text-slate-600">UQ: product_code, primary_barcode, catalog_product_id</p>
              <p className="text-2xs text-blue-700 mt-1">◄── FK category_id, sub_category_id, brand_id, product_type_id, base_uom_id, tax_category_id</p>
            </div>
            <div className="rounded-lg bg-white p-2.5 border border-slate-200 text-2xs space-y-0.5 text-slate-700 font-mono">
              <p>1 ──► N mst_product_specifications</p>
              <p>1 ──► N mst_product_uom_conversions</p>
              <p>1 ──► N mst_product_barcodes</p>
              <p>1 ──► N mst_product_packagings</p>
              <p>1 ──► 1 mst_product_batch_configs</p>
              <p>1 ──► 1 mst_product_expiry_configs</p>
              <p>1 ──► 1 mst_product_serial_configs</p>
              <p>1 ──► N mst_product_documents</p>
            </div>
          </div>

          <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2">
            <p className="font-mono text-2xs font-bold uppercase text-indigo-700">B. Principal &amp; Supplier (9 Tabel)</p>
            <div className="rounded-lg bg-white p-2.5 border border-indigo-200">
              <p className="font-mono font-bold text-indigo-800">mst_principals 1 ──► N mst_suppliers</p>
              <p className="text-2xs text-slate-600">UQ: supplier_code · FK: category_id, payment_term_id</p>
            </div>
            <div className="rounded-lg bg-white p-2.5 border border-slate-200 text-2xs space-y-0.5 text-slate-700 font-mono">
              <p>1 ──► N mst_supplier_contacts</p>
              <p>1 ──► N mst_supplier_bank_accounts</p>
              <p>1 ──► N mst_supplier_addresses</p>
              <p>1 ──► N mst_supplier_documents (CDAKB/SDAK)</p>
              <p>1 ──► N mst_supplier_contracts</p>
            </div>
          </div>

          <div className="rounded-xl border-2 border-sky-200 bg-sky-50/40 p-3.5 space-y-2">
            <p className="font-mono text-2xs font-bold uppercase text-sky-700">C. Customer &amp; Documents (12 Tabel)</p>
            <div className="rounded-lg bg-white p-2.5 border border-sky-200">
              <p className="font-mono font-bold text-sky-800">mst_customers (PK: id)</p>
              <p className="text-2xs text-slate-600">UQ: customer_code · FK: customer_category_id (11 Fasyankes), customer_type_id</p>
            </div>
            <div className="rounded-lg bg-white p-2.5 border border-slate-200 text-2xs space-y-0.5 text-slate-700 font-mono">
              <p>1 ──► N mst_customer_contacts</p>
              <p>1 ──► N mst_customer_addresses</p>
              <p>1 ──► N mst_customer_billing_addresses</p>
              <p>1 ──► N mst_customer_shipping_addresses</p>
              <p>1 ──► 1 mst_customer_tax_profiles</p>
              <p>1 ──► 1 mst_customer_credit_limits</p>
              <p>1 ──► N mst_customer_documents</p>
              <p>1 ──► N mst_controlled_documents</p>
            </div>
          </div>
        </div>
      </section>

      {/* Relational Table Catalog */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900">Spesifikasi Tabel, Primary/Foreign Key &amp; Unique Constraints</h3>
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <th className="px-3.5 py-3 font-bold">Nama Tabel</th>
                <th className="px-3.5 py-3 font-bold">Domain</th>
                <th className="px-3.5 py-3 font-bold">PK &amp; Unique Constraint</th>
                <th className="px-3.5 py-3 font-bold">Relasi Foreign Key</th>
                <th className="px-3.5 py-3 font-bold">Kontrol Kepatuhan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-top">
              {MASTER_DB_RELATIONAL_SCHEMA.map((t) => (
                <tr key={t.tableName} className="hover:bg-slate-50">
                  <td className="px-3.5 py-3 font-mono font-bold text-blue-700">{t.tableName}</td>
                  <td className="px-3.5 py-3 font-medium text-slate-700">{t.domain}</td>
                  <td className="px-3.5 py-3">
                    <span className="block font-mono text-2xs text-slate-800">PK: {t.primaryKey}</span>
                    <span className="block font-mono text-2xs text-slate-500">UQ: {t.uniqueConstraints.join(', ')}</span>
                  </td>
                  <td className="px-3.5 py-3 font-mono text-2xs text-slate-600">
                    {t.foreignKeys.length > 0 ? t.foreignKeys.join('; ') : 'Root Entity'}
                  </td>
                  <td className="px-3.5 py-3">
                    <div className="flex flex-wrap gap-1">
                      {t.complianceFeatures.map((f) => (
                        <span key={f} className="rounded bg-blue-50 px-2 py-0.5 text-2xs font-semibold text-blue-700">
                          {f}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* REST API Endpoints Summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900">REST API &amp; Real-Time Sync Endpoints</h3>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs font-mono">
          {[
            ['GET /api/sync/state', 'Mengambil snapshot berizin RBAC (product_catalog, master_db_*, dokumen_internal_v1)'],
            ['PUT /api/sync/keys/product_catalog', 'Menyimpan Master Product + auto-merge real-time ke website_draft & website_published'],
            ['PUT /api/sync/keys/master_product_overlay_v1', 'Menyimpan atribut ERP lanjutan, NIE expiry, KFA, barcode & Maker-Checker produk'],
            ['PUT /api/sync/keys/master_db_collections_v1', 'Menyimpan seluruh 35 koleksi Master Product Sub, Principal/Supplier, Customer & Warehouse'],
            ['PUT /api/sync/keys/master_db_code_rules_v1', 'Menyimpan konfigurasi generator kode otomatis & kebijakan approval'],
            ['GET /api/store/catalog', 'Endpoint publik katalog e-commerce yang membaca proyeksi Master Product terbit']
          ].map(([ep, desc]) => (
            <div key={ep} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="font-bold text-blue-700">{ep}</p>
              <p className="mt-1 font-sans text-2xs text-slate-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
