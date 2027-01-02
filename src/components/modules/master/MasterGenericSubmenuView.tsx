import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Archive,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle
} from 'lucide-react';
import type {
  GenericMasterRecord,
  MasterApprovalStatus,
  MasterAuditEntry,
  MasterCodeFormatRule,
  MasterFieldChange,
  MasterFieldSchema,
  MasterProductUnified,
  MasterRecordStatus,
  MasterSubmenuDefinition
} from '../../../types/masterDatabase';
import {
  buildCsvContent,
  buildExcelSpreadsheetXml,
  checkMasterDeletionGuard,
  exportMasterReportPdf,
  formatRupiahDisplay,
  generateNextUniqueCode,
  triggerBrowserDownload,
  validateGenericMasterRecord
} from '../../../utils/masterDatabase';
import { Modal, inputClass, labelClass } from '../../ui';
import CustomerMigrationImportView from './CustomerMigrationImportView';
import { EXCEL_FORMAT_LABEL, readImportedSpreadsheetFile, SPREADSHEET_FILE_ACCEPT, type SpreadsheetReadProgress } from '../../../utils/spreadsheetImport';
import { readCustomerImportFile, type CustomerColumnMapping, type CustomerImportSheet, type CustomerMigrationRow } from '../../../utils/customerMigrationImport';
import ExcelImportProgress, { type ExcelImportProgressState } from './ExcelImportProgress';

interface MasterGenericSubmenuViewProps {
  definition: MasterSubmenuDefinition;
  records: GenericMasterRecord[];
  allCollections: Record<string, GenericMasterRecord[]>;
  allProducts: MasterProductUnified[];
  codeRule: MasterCodeFormatRule;
  auditLogs: MasterAuditEntry[];
  actorName: string;
  actorRole: string;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canExport: boolean;
  onSaveRecords: (
    nextRecords: GenericMasterRecord[],
    audit: Omit<MasterAuditEntry, 'id' | 'timestamp'>,
    nextSequenceAfter?: number
  ) => void;
}

function StatusBadge({ status }: { status: MasterRecordStatus }) {
  const cls =
    status === 'Active'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'Inactive'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : status === 'Discontinued'
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-2xs font-bold ${cls}`}>
      {status}
    </span>
  );
}

function ApprovalBadge({ status }: { status: MasterApprovalStatus }) {
  const cls =
    status === 'Approved'
      ? 'bg-blue-50 text-blue-700 border-blue-200'
      : status === 'Pending Approval'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : status === 'Rejected'
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-2xs font-semibold ${cls}`}>
      {status}
    </span>
  );
}

export default function MasterGenericSubmenuView({
  definition,
  records,
  allCollections,
  allProducts,
  codeRule,
  auditLogs,
  actorName,
  actorRole,
  canCreate,
  canUpdate,
  canDelete,
  canApprove,
  canExport,
  onSaveRecords
}: MasterGenericSubmenuViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MasterRecordStatus | 'PENDING_APPROVAL'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [secondaryFilter, setSecondaryFilter] = useState('ALL');
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<string>('code');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null);
  const [draft, setDraft] = useState<Partial<GenericMasterRecord> | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [formWarnings, setFormWarnings] = useState<string[]>([]);
  const [detailRecord, setDetailRecord] = useState<GenericMasterRecord | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importProfile, setImportProfile] = useState<'standard' | 'customer-migration'>('standard');
  const [migrationSource, setMigrationSource] = useState<{ rows: CustomerMigrationRow[]; fileName: string; size: number; mapping?: CustomerColumnMapping; sheets?: CustomerImportSheet[] } | null>(null);
  const [importProgress, setImportProgress] = useState<ExcelImportProgressState | null>(null);
  const importBusy = importProgress?.phase === 'reading' || importProgress?.phase === 'parsing' || importProgress?.phase === 'submitting';
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const tableFields = useMemo(
    () => definition.fields.filter((f) => f.showInTable !== false).slice(0, 5),
    [definition.fields]
  );

  // Field filter dinamis pertama bertipe select
  const filterField = useMemo(
    () => definition.fields.find((f) => f.type === 'select'),
    [definition.fields]
  );

  const resolveFieldOptions = (field: MasterFieldSchema): string[] => {
    const dynamic = field.optionsFromSubmenu
      ? (allCollections[field.optionsFromSubmenu] ?? [])
          .filter((r) => r.status === 'Active')
          .map((r) => r.name)
      : [];
    return Array.from(new Set([...dynamic, ...(field.options ?? [])])).filter(Boolean);
  };

  const secondaryOptions = useMemo(
    () => (filterField ? resolveFieldOptions(filterField) : []),
    [filterField, allCollections]
  );

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = records.filter((rec) => {
      if (statusFilter === 'PENDING_APPROVAL') {
        if (rec.approvalStatus !== 'Pending Approval') return false;
      } else if (statusFilter !== 'ALL' && rec.status !== statusFilter) {
        return false;
      }
      if (filterField && secondaryFilter !== 'ALL') {
        if (String(rec[filterField.key] ?? '') !== secondaryFilter) return false;
      }
      if (dateFrom && rec.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && rec.createdAt.slice(0, 10) > dateTo) return false;
      if (!q) return true;
      const haystack = [
        rec.code,
        rec.name,
        rec.status,
        ...definition.fields.map((f) => String(rec[f.key] ?? ''))
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...filtered].sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      let cmp = 0;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = String(av ?? '').localeCompare(String(bv ?? ''), 'id', { numeric: true });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [records, search, statusFilter, filterField, secondaryFilter, dateFrom, dateTo, sortBy, sortDir, definition.fields]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredAndSorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: string) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir('asc');
    }
  };

  const openCreate = () => {
    const { code } = generateNextUniqueCode(
      codeRule,
      records.map((r) => r.code)
    );
    const initial: Partial<GenericMasterRecord> = {
      id: `${definition.id}-${crypto.randomUUID().slice(0, 8)}`,
      code,
      name: '',
      status: 'Active'
    };
    for (const f of definition.fields) {
      if (f.type === 'boolean') initial[f.key] = true;
      else if (f.type === 'select') {
        const opts = resolveFieldOptions(f);
        initial[f.key] = opts[0] ?? '';
      } else if (f.type === 'number' || f.type === 'currency') {
        initial[f.key] = 0;
      } else {
        initial[f.key] = '';
      }
    }
    setDraft(initial);
    setFormErrors([]);
    setFormWarnings([]);
    setFormMode('create');
  };

  const openEdit = (rec: GenericMasterRecord) => {
    setDraft({ ...rec });
    setFormErrors([]);
    setFormWarnings([]);
    setFormMode('edit');
  };

  const handleSubmitForm = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const validation = validateGenericMasterRecord(definition, draft, records);
    setFormErrors(validation.errors);
    setFormWarnings(validation.warnings);
    if (!validation.valid) return;

    const now = new Date().toISOString();
    const isCreate = formMode === 'create';
    const existing = records.find((r) => r.id === draft.id);
    const needsApproval = codeRule.requiresApproval && !canApprove;
    const approvalStatus: MasterApprovalStatus = needsApproval ? 'Pending Approval' : 'Approved';

    const cleaned: GenericMasterRecord = {
      ...(existing ?? {}),
      ...draft,
      id: String(draft.id || `${definition.id}-${crypto.randomUUID().slice(0, 8)}`),
      code: String(draft.code || '').trim(),
      name: String(draft.name || '').trim(),
      status: (draft.status as MasterRecordStatus) || 'Active',
      createdBy: existing?.createdBy || actorName,
      createdAt: existing?.createdAt || now,
      modifiedBy: isCreate ? undefined : actorName,
      modifiedAt: isCreate ? undefined : now,
      approvedBy: approvalStatus === 'Approved' ? actorName : existing?.approvedBy,
      approvedAt: approvalStatus === 'Approved' ? now : existing?.approvedAt,
      approvalStatus
    };
    if (existing?.migrationNeedsReview) {
      cleaned.migrationNeedsReview = false;
      cleaned.migrationWarnings = '';
    }

    const changes: MasterFieldChange[] = [];
    if (isCreate) {
      changes.push(
        { field: 'code', label: definition.codeFieldLabel, oldValue: '-', newValue: cleaned.code },
        { field: 'name', label: definition.nameFieldLabel, oldValue: '-', newValue: cleaned.name }
      );
    } else if (existing) {
      for (const key of ['code', 'name', 'status', ...definition.fields.map((f) => f.key)]) {
        const oldVal = String(existing[key] ?? '');
        const newVal = String(cleaned[key] ?? '');
        if (oldVal !== newVal) {
          const label =
            key === 'code'
              ? definition.codeFieldLabel
              : key === 'name'
                ? definition.nameFieldLabel
                : definition.fields.find((f) => f.key === key)?.label || key;
          changes.push({ field: key, label, oldValue: oldVal || '-', newValue: newVal || '-' });
        }
      }
    }

    const nextList = isCreate
      ? [cleaned, ...records]
      : records.map((r) => (r.id === cleaned.id ? cleaned : r));

    const seqUpdate = isCreate
      ? generateNextUniqueCode(codeRule, records.map((r) => r.code)).nextSequenceAfter
      : undefined;

    onSaveRecords(
      nextList,
      {
        submenuId: definition.id,
        submenuLabel: definition.label,
        recordId: cleaned.id,
        recordCode: cleaned.code,
        recordName: cleaned.name,
        action: isCreate ? 'CREATE' : 'UPDATE',
        actorName,
        actorRole,
        changes
      },
      seqUpdate
    );

    setFormMode(null);
    setDraft(null);
    setBanner({
      tone: 'ok',
      text: needsApproval
        ? `Data "${cleaned.code} — ${cleaned.name}" disimpan dengan status Pending Approval (menunggu otorisasi Maker-Checker).`
        : `Data "${cleaned.code} — ${cleaned.name}" berhasil disimpan dan tersinkronisasi.`
    });
  };

  const handleArchiveOrRestore = (rec: GenericMasterRecord, nextStatus: MasterRecordStatus) => {
    if (nextStatus === 'Active' && rec.migrationNeedsReview) {
      setBanner({ tone: 'err', text: 'Lengkapi dan simpan data migrasi melalui Edit sebelum aktivasi.' });
      return;
    }
    const now = new Date().toISOString();
    const updated: GenericMasterRecord = {
      ...rec,
      status: nextStatus,
      modifiedBy: actorName,
      modifiedAt: now
    };
    onSaveRecords(
      records.map((r) => (r.id === rec.id ? updated : r)),
      {
        submenuId: definition.id,
        submenuLabel: definition.label,
        recordId: rec.id,
        recordCode: rec.code,
        recordName: rec.name,
        action: nextStatus === 'Archived' ? 'ARCHIVE' : 'RESTORE',
        actorName,
        actorRole,
        changes: [{ field: 'status', label: 'Status', oldValue: rec.status, newValue: nextStatus }]
      }
    );
    setBanner({ tone: 'ok', text: `Status "${rec.code}" diubah menjadi ${nextStatus} (histori tetap terjaga).` });
  };

  const handleDelete = (rec: GenericMasterRecord) => {
    const guard = checkMasterDeletionGuard({
      submenuId: definition.id,
      record: rec,
      products: allProducts,
      collections: allCollections
    });
    if (!guard.allowed) {
      setBanner({ tone: 'err', text: guard.reason || 'Penghapusan ditolak oleh referential integrity.' });
      return;
    }
    if (typeof window !== 'undefined' && !window.confirm(`Hapus permanen master "${rec.code} — ${rec.name}"?`)) {
      return;
    }
    onSaveRecords(
      records.filter((r) => r.id !== rec.id),
      {
        submenuId: definition.id,
        submenuLabel: definition.label,
        recordId: rec.id,
        recordCode: rec.code,
        recordName: rec.name,
        action: 'DELETE',
        actorName,
        actorRole,
        changes: [{ field: 'record', label: 'Delete Unused Master', oldValue: rec.code, newValue: 'DELETED' }]
      }
    );
    setDetailRecord(null);
    setBanner({ tone: 'ok', text: `Master "${rec.code}" berhasil dihapus karena belum digunakan transaksi.` });
  };

  const handleApprovalDecision = (rec: GenericMasterRecord, approved: boolean) => {
    if (approved && rec.migrationNeedsReview) {
      setBanner({ tone: 'err', text: 'Lengkapi dan simpan data migrasi melalui Edit sebelum persetujuan.' });
      return;
    }
    const now = new Date().toISOString();
    const nextApproval: MasterApprovalStatus = approved ? 'Approved' : 'Rejected';
    const updated: GenericMasterRecord = {
      ...rec,
      approvalStatus: nextApproval,
      approvedBy: actorName,
      approvedAt: now,
      status: approved ? rec.status : 'Inactive'
    };
    onSaveRecords(
      records.map((r) => (r.id === rec.id ? updated : r)),
      {
        submenuId: definition.id,
        submenuLabel: definition.label,
        recordId: rec.id,
        recordCode: rec.code,
        recordName: rec.name,
        action: approved ? 'APPROVE' : 'REJECT',
        actorName,
        actorRole,
        changes: [{ field: 'approvalStatus', label: 'Maker-Checker', oldValue: rec.approvalStatus, newValue: nextApproval }]
      }
    );
    setDetailRecord(updated);
    setBanner({
      tone: 'ok',
      text: approved
        ? `Master "${rec.code}" telah disetujui (Approved by ${actorName}).`
        : `Pengajuan master "${rec.code}" ditolak (Rejected).`
    });
  };

  const handleBulkAction = (action: 'Active' | 'Inactive' | 'Archived' | 'Approve') => {
    if (selectedIds.size === 0) return;
    if ((action === 'Active' || action === 'Approve') && records.some((rec) => selectedIds.has(rec.id) && rec.migrationNeedsReview)) {
      setBanner({ tone: 'err', text: 'Lengkapi dan simpan data migrasi melalui Edit sebelum aktivasi/persetujuan.' });
      return;
    }
    const now = new Date().toISOString();
    const count = selectedIds.size;
    const nextList = records.map((rec) => {
      if (!selectedIds.has(rec.id)) return rec;
      if (action === 'Approve') {
        return { ...rec, approvalStatus: 'Approved' as const, approvedBy: actorName, approvedAt: now };
      }
      return { ...rec, status: action, modifiedBy: actorName, modifiedAt: now };
    });
    onSaveRecords(nextList, {
      submenuId: definition.id,
      submenuLabel: definition.label,
      recordId: 'BULK',
      recordCode: `${count} items`,
      recordName: `Bulk ${action}`,
      action: 'BULK_UPDATE',
      actorName,
      actorRole,
      changes: [{ field: 'bulk', label: 'Bulk Action', oldValue: `${count} selected`, newValue: action }]
    });
    setSelectedIds(new Set());
    setBanner({ tone: 'ok', text: `Bulk action "${action}" diterapkan pada ${count} data master.` });
  };

  const exportColumns = useMemo(
    () => [
      { key: 'code', label: definition.codeFieldLabel },
      { key: 'name', label: definition.nameFieldLabel },
      ...definition.fields.map((f) => ({ key: f.key, label: f.label })),
      { key: 'status', label: 'Status' },
      { key: 'approvalStatus', label: 'Approval Status' },
      { key: 'createdBy', label: 'Created By' },
      { key: 'createdAt', label: 'Created Date' }
    ],
    [definition]
  );

  const handleExportExcel = () => {
    const xml = buildExcelSpreadsheetXml(definition.shortLabel, exportColumns, filteredAndSorted);
    triggerBrowserDownload(`${definition.id}-${new Date().toISOString().slice(0, 10)}.xls`, xml, 'application/vnd.ms-excel');
  };

  const handleDownloadTemplate = () => {
    const sampleRow: Record<string, unknown> = {
      code: '',
      name: `Contoh ${definition.shortLabel}`,
      status: 'Active'
    };
    for (const f of definition.fields) {
      sampleRow[f.key] = f.type === 'boolean' ? 'Yes' : f.type === 'number' || f.type === 'currency' ? 0 : (f.options?.[0] ?? '');
    }
    const csv = buildCsvContent(
      exportColumns.filter((c) => !['approvalStatus', 'createdBy', 'createdAt'].includes(c.key)),
      [sampleRow]
    );
    triggerBrowserDownload(`template-import-${definition.id}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBanner(null);
    let fileProgress = { fileName: file.name, loaded: 0, total: file.size };
    const updateReadProgress = (next: SpreadsheetReadProgress) => {
      fileProgress = { fileName: next.fileName, loaded: next.loaded, total: next.total };
      setImportProgress(next);
    };
    setImportProgress({ ...fileProgress, phase: 'reading' });
    let parsedRows: Array<Record<string, string>>;
    try {
      if (definition.id === 'customer-master') {
        const result = await readCustomerImportFile(file, updateReadProgress);
        if (result.profile === 'customer-migration') {
          setMigrationSource({ rows: result.rows, fileName: file.name, size: file.size, mapping: result.mapping, sheets: result.sheets });
          setImportProgress({ ...fileProgress, phase: 'preview', loaded: file.size });
          setImportProfile('customer-migration');
          return;
        }
        parsedRows = result.rows;
      } else {
        parsedRows = await readImportedSpreadsheetFile(file, updateReadProgress);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'File Excel gagal dibaca.';
      setBanner({ tone: 'err', text: message });
      setImportProgress({ ...fileProgress, phase: 'error', message });
      return;
    }
    if (parsedRows.length === 0) {
      setImportProgress({ ...fileProgress, phase: 'error', message: 'Berkas kosong atau format kolom tidak terbaca.' });
      setBanner({ tone: 'err', text: 'Berkas kosong atau format kolom tidak terbaca. Gunakan template CSV/Excel resmi.' });
      return;
    }

    const now = new Date().toISOString();
    const workingList = [...records];
    let currentRule = { ...codeRule };
    let importedCount = 0;
    const rowErrors: string[] = [];

    parsedRows.forEach((rawRow, idx) => {
      const getByLabelOrKey = (key: string, label: string) =>
        rawRow[label] ?? rawRow[key] ?? '';

      let code = getByLabelOrKey('code', definition.codeFieldLabel).trim();
      if (!code) {
        const gen = generateNextUniqueCode(currentRule, workingList.map((r) => r.code));
        code = gen.code;
        currentRule = { ...currentRule, nextSequence: gen.nextSequenceAfter };
      }
      const name = getByLabelOrKey('name', definition.nameFieldLabel).trim();
      const rec: GenericMasterRecord = {
        id: `${definition.id}-imp-${crypto.randomUUID().slice(0, 8)}`,
        code,
        name,
        status: (getByLabelOrKey('status', 'Status') as MasterRecordStatus) || 'Active',
        createdBy: actorName,
        createdAt: now,
        approvedBy: canApprove || !codeRule.requiresApproval ? actorName : undefined,
        approvedAt: canApprove || !codeRule.requiresApproval ? now : undefined,
        approvalStatus: canApprove || !codeRule.requiresApproval ? 'Approved' : 'Pending Approval'
      };

      for (const f of definition.fields) {
        const rawVal = getByLabelOrKey(f.key, f.label);
        if (f.type === 'boolean') {
          rec[f.key] = /^(true|yes|ya|1|aktif)$/i.test(rawVal.trim());
        } else if (f.type === 'number' || f.type === 'currency') {
          rec[f.key] = Number(rawVal.replace(/[^0-9.-]/g, '')) || 0;
        } else {
          rec[f.key] = rawVal.trim() || (f.options?.[0] ?? '');
        }
      }

      const check = validateGenericMasterRecord(definition, rec, workingList);
      if (!check.valid) {
        rowErrors.push(`Baris ${idx + 2}: ${check.errors[0]}`);
      } else {
        workingList.unshift(rec);
        importedCount += 1;
      }
    });

    if (importedCount > 0) {
      try {
        onSaveRecords(
          workingList,
          {
            submenuId: definition.id,
            submenuLabel: definition.label,
            recordId: 'IMPORT',
            recordCode: `${importedCount} baris`,
            recordName: file.name,
            action: 'IMPORT',
            actorName,
            actorRole,
            changes: [{ field: 'import', label: 'Import Excel/CSV', oldValue: String(records.length), newValue: String(workingList.length) }]
          },
          currentRule.nextSequence
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Pengajuan data impor gagal.';
        setBanner({ tone: 'err', text: message });
        setImportProgress({ ...fileProgress, phase: 'error', message });
        return;
      }
      setImportOpen(false);
    }

    setBanner({
      tone: importedCount > 0 ? 'ok' : 'err',
      text:
        rowErrors.length > 0
          ? `${importedCount} baris berhasil diimpor; ${rowErrors.length} baris dilewati (${rowErrors[0]}).`
          : `Berhasil mengimpor ${importedCount} data master dari "${file.name}".`
    });
    setImportProgress({ ...fileProgress, loaded: file.size, phase: importedCount > 0 ? 'queued' : 'error',
      message: `${importedCount} baris diajukan; ${rowErrors.length} baris dilewati.${rowErrors[0] ? ` ${rowErrors[0]}` : ''}` });
  };

  const renderCellValue = (rec: GenericMasterRecord, field: MasterFieldSchema) => {
    const val = rec[field.key];
    if (field.type === 'boolean') {
      return val ? (
        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-2xs font-semibold text-emerald-700">
          <Check className="h-3 w-3" /> Yes
        </span>
      ) : (
        <span className="inline-flex rounded bg-slate-100 px-2 py-0.5 text-2xs font-medium text-slate-500">No</span>
      );
    }
    if (field.type === 'currency') {
      return <span className="font-mono font-medium text-slate-800">{formatRupiahDisplay(Number(val) || 0)}</span>;
    }
    return <span className="text-slate-700">{String(val ?? '') || '—'}</span>;
  };

  const groupedFields = useMemo(() => {
    const groups = new Map<string, MasterFieldSchema[]>();
    for (const f of definition.fields) {
      const sec = f.section || 'Informasi Master';
      const list = groups.get(sec) ?? [];
      list.push(f);
      groups.set(sec, list);
    }
    return Array.from(groups.entries());
  }, [definition.fields]);

  const recordHistory = useMemo(
    () =>
      detailRecord
        ? auditLogs.filter((l) => l.recordId === detailRecord.id || l.recordCode === detailRecord.code)
        : [],
    [detailRecord, auditLogs]
  );

  const allPageSelected =
    pageItems.length > 0 && pageItems.every((item) => selectedIds.has(item.id));

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-2xs font-bold text-blue-700 border border-blue-200">
                {definition.numberLabel}
              </span>
              <span className="font-mono text-2xs text-slate-400">{definition.dbTableName}</span>
              {codeRule.requiresApproval && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-2xs font-semibold text-indigo-700 border border-indigo-200">
                  <ShieldCheck className="h-3 w-3" /> Maker-Checker Active
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-lg sm:text-xl font-bold text-slate-900">{definition.label}</h2>
            <p className="mt-0.5 max-w-3xl text-xs text-slate-600">{definition.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  setMigrationSource(null);
                  setImportProgress(null);
                  setImportOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-blue-600" /> Import Excel
              </button>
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
                      title: definition.label,
                      subtitle: definition.dbTableName,
                      printedBy: actorName,
                      columns: exportColumns,
                      rows: filteredAndSorted,
                      filename: `${definition.id}-report.pdf`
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
                <Plus className="h-4 w-4" /> Add New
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

      {/* Search, Status Tabs, Advanced Filter & Bulk Actions */}
      {!importOpen && <ExcelImportProgress progress={importProgress} />}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={`Cari ${definition.codeFieldLabel}, ${definition.nameFieldLabel}, atau atribut...`}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['ALL', `Semua (${records.length})`],
                ['Active', `Active (${records.filter((r) => r.status === 'Active').length})`],
                ['Inactive', 'Inactive'],
                ['Archived', 'Archived'],
                ['PENDING_APPROVAL', 'Pending Approval']
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  statusFilter === val
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                showFilters ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Filter className="h-3.5 w-3.5" /> Filter
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
            {filterField && (
              <div>
                <label className="block text-2xs font-semibold text-slate-500 mb-1">{filterField.label}</label>
                <select
                  value={secondaryFilter}
                  onChange={(e) => {
                    setSecondaryFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="ALL">Semua {filterField.label}</option>
                  {secondaryOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-2xs font-semibold text-slate-500 mb-1">Created From</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-2xs font-semibold text-slate-500 mb-1">Created To</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
        )}

        {selectedIds.size > 0 && canUpdate && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2 text-xs">
            <span className="font-semibold text-blue-900">
              {selectedIds.size} baris dipilih untuk Bulk Update:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleBulkAction('Active')}
                className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                Set Active
              </button>
              <button
                type="button"
                onClick={() => handleBulkAction('Inactive')}
                className="rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                Set Inactive
              </button>
              <button
                type="button"
                onClick={() => handleBulkAction('Archived')}
                className="rounded-lg bg-slate-700 px-2.5 py-1 font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Archive
              </button>
              {canApprove && (
                <button
                  type="button"
                  onClick={() => handleBulkAction('Approve')}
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

        {/* Data Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <th className="w-9 px-3 py-3">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua baris halaman ini"
                    checked={allPageSelected}
                    onChange={(e) => {
                      const next = new Set(selectedIds);
                      if (e.target.checked) pageItems.forEach((i) => next.add(i.id));
                      else pageItems.forEach((i) => next.delete(i.id));
                      setSelectedIds(next);
                    }}
                  />
                </th>
                <th className="px-3.5 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('code')}
                    className="inline-flex items-center gap-1 font-bold hover:text-blue-700 cursor-pointer"
                  >
                    {definition.codeFieldLabel} <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </button>
                </th>
                <th className="px-3.5 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 font-bold hover:text-blue-700 cursor-pointer"
                  >
                    {definition.nameFieldLabel} <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </button>
                </th>
                {tableFields.map((f) => (
                  <th key={f.key} className="px-3.5 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort(f.key)}
                      className="inline-flex items-center gap-1 font-bold hover:text-blue-700 cursor-pointer"
                    >
                      {f.label} <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                ))}
                <th className="px-3.5 py-3 font-bold">Status</th>
                <th className="px-3.5 py-3 font-bold">Approval</th>
                <th className="px-3.5 py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.map((rec) => (
                <tr key={rec.id} className="hover:bg-blue-50/30 transition-colors">
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(rec.id)}
                      onChange={(e) => {
                        const next = new Set(selectedIds);
                        if (e.target.checked) next.add(rec.id);
                        else next.delete(rec.id);
                        setSelectedIds(next);
                      }}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-3 font-mono font-bold text-blue-700">
                    {rec.code}
                  </td>
                  <td className="px-3.5 py-3">
                    <button
                      type="button"
                      onClick={() => setDetailRecord(rec)}
                      className="font-semibold text-slate-900 hover:text-blue-700 text-left cursor-pointer"
                    >
                      {rec.name}
                    </button>
                  </td>
                  {tableFields.map((f) => (
                    <td key={f.key} className="px-3.5 py-3">
                      {renderCellValue(rec, f)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-3.5 py-3">
                    <StatusBadge status={rec.status} />
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-3">
                    <ApprovalBadge status={rec.approvalStatus} />
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setDetailRecord(rec)}
                        title="Detail & Audit History"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      {canUpdate && (
                        <button
                          type="button"
                          onClick={() => openEdit(rec)}
                          title="Edit Master"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canUpdate &&
                        (rec.status === 'Archived' ? (
                          <button
                            type="button"
                            onClick={() => handleArchiveOrRestore(rec, 'Active')}
                            title="Pulihkan ke Active"
                            className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleArchiveOrRestore(rec, 'Archived')}
                            title="Archive (Nonaktifkan tanpa hapus histori)"
                            className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50 cursor-pointer"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                        ))}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(rec)}
                          title="Hapus jika belum dipakai transaksi"
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {pageItems.length === 0 && (
                <tr>
                  <td colSpan={tableFields.length + 6} className="px-4 py-10 text-center text-xs text-slate-500">
                    Belum ada data yang cocok dengan filter pencarian. Klik <strong>Add New</strong> untuk menambahkan data baru.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>
              Menampilkan{' '}
              <strong>
                {filteredAndSorted.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredAndSorted.length)}
              </strong>{' '}
              dari <strong>{filteredAndSorted.length}</strong> data
            </span>
            <select
              aria-label="Baris per halaman"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size} / hal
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

      {/* Create / Edit Modal */}
      {formMode && draft && (
        <Modal
          judul={formMode === 'create' ? `Tambah ${definition.label}` : `Edit ${definition.label}`}
          keterangan={`${definition.dbTableName} · Kode unik & validasi integritas aktif`}
          onClose={() => {
            setFormMode(null);
            setDraft(null);
          }}
        >
          <form onSubmit={handleSubmitForm} className="space-y-5">
            {formErrors.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-1">
                {formErrors.map((err) => (
                  <p key={err}>• {err}</p>
                ))}
              </div>
            )}
            {formWarnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                {formWarnings.map((w) => (
                  <p key={w}>• {w}</p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className={labelClass}>
                  {definition.codeFieldLabel} <span className="text-rose-600">*</span>
                </label>
                <input
                  required
                  value={String(draft.code ?? '')}
                  onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                  className={`${inputClass} font-mono font-bold`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>
                  {definition.nameFieldLabel} <span className="text-rose-600">*</span>
                </label>
                <input
                  required
                  value={String(draft.name ?? '')}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>

            {groupedFields.map(([sectionTitle, sectionFields]) => (
              <section key={sectionTitle} className="space-y-3 border-t border-slate-100 pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-blue-700">{sectionTitle}</h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {sectionFields.map((field) => {
                    const val = draft[field.key];
                    if (field.type === 'boolean') {
                      return (
                        <label
                          key={field.key}
                          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) => setDraft({ ...draft, [field.key]: e.target.checked })}
                          />
                          <span>{field.label}</span>
                        </label>
                      );
                    }
                    if (field.type === 'select') {
                      const opts = resolveFieldOptions(field);
                      return (
                        <div key={field.key}>
                          <label className={labelClass}>
                            {field.label} {field.required && <span className="text-rose-600">*</span>}
                          </label>
                          <select
                            value={String(val ?? '')}
                            onChange={(e) => setDraft({ ...draft, [field.key]: e.target.value })}
                            className={inputClass}
                          >
                            <option value="">— Pilih —</option>
                            {opts.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    }
                    if (field.type === 'textarea') {
                      return (
                        <div key={field.key} className="sm:col-span-2">
                          <label className={labelClass}>
                            {field.label} {field.required && <span className="text-rose-600">*</span>}
                          </label>
                          <textarea
                            rows={2}
                            value={String(val ?? '')}
                            placeholder={field.placeholder}
                            onChange={(e) => setDraft({ ...draft, [field.key]: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                      );
                    }
                    const htmlType =
                      field.type === 'number' || field.type === 'currency'
                        ? 'number'
                        : field.type === 'date'
                          ? 'date'
                          : field.type === 'email'
                            ? 'email'
                            : 'text';
                    return (
                      <div key={field.key}>
                        <label className={labelClass}>
                          {field.label} {field.required && <span className="text-rose-600">*</span>}
                        </label>
                        <input
                          type={htmlType}
                          min={htmlType === 'number' ? 0 : undefined}
                          value={val === undefined || val === null ? '' : String(val)}
                          placeholder={field.placeholder}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              [field.key]:
                                htmlType === 'number'
                                  ? e.target.value === ''
                                    ? 0
                                    : Number(e.target.value)
                                  : e.target.value
                            })
                          }
                          className={inputClass}
                        />
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}

            <section className="border-t border-slate-100 pt-4">
              <label className={labelClass}>Status Master</label>
              <select
                value={String(draft.status ?? 'Active')}
                onChange={(e) => setDraft({ ...draft, status: e.target.value as MasterRecordStatus })}
                className={inputClass}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Discontinued">Discontinued</option>
                <option value="Archived">Archived</option>
              </select>
            </section>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => {
                  setFormMode(null);
                  setDraft(null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Check className="h-4 w-4" /> Simpan Master Data
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Detail & Maker-Checker Modal */}
      {detailRecord && (
        <Modal
          judul={`${detailRecord.code} — ${detailRecord.name}`}
          keterangan={`Detail informasi lengkap & riwayat audit (${definition.label})`}
          onClose={() => setDetailRecord(null)}
        >
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={detailRecord.status} />
                <ApprovalBadge status={detailRecord.approvalStatus} />
              </div>
              {detailRecord.migrationNeedsReview === true && (
                <p className="rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  Migrasi belum lengkap — gunakan Edit untuk melengkapi data wajib. {String(detailRecord.migrationWarnings ?? '')}
                </p>
              )}
              {canApprove && detailRecord.approvalStatus === 'Pending Approval' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleApprovalDecision(detailRecord, true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve (Checker)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApprovalDecision(detailRecord, false)}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {definition.fields.map((f) => (
                <div key={f.key} className="rounded-lg border border-slate-100 bg-white p-2.5">
                  <p className="text-2xs font-semibold text-slate-400">{f.label}</p>
                  <div className="mt-0.5 font-medium text-slate-900">{renderCellValue(detailRecord, f)}</div>
                </div>
              ))}
            </div>

            {/* Governance Metadata */}
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
              <div>
                <p className="text-2xs font-semibold text-slate-400">Created By / Date</p>
                <p className="font-semibold text-slate-800">{detailRecord.createdBy}</p>
                <p className="font-mono text-2xs text-slate-500">{detailRecord.createdAt.slice(0, 16).replace('T', ' ')}</p>
              </div>
              <div>
                <p className="text-2xs font-semibold text-slate-400">Modified By / Date</p>
                <p className="font-semibold text-slate-800">{detailRecord.modifiedBy || '—'}</p>
                <p className="font-mono text-2xs text-slate-500">
                  {detailRecord.modifiedAt ? detailRecord.modifiedAt.slice(0, 16).replace('T', ' ') : '—'}
                </p>
              </div>
              <div>
                <p className="text-2xs font-semibold text-slate-400">Approved By / Date</p>
                <p className="font-semibold text-slate-800">{detailRecord.approvedBy || '—'}</p>
                <p className="font-mono text-2xs text-slate-500">
                  {detailRecord.approvedAt ? detailRecord.approvedAt.slice(0, 16).replace('T', ' ') : '—'}
                </p>
              </div>
            </div>

            {/* Change History */}
            <div className="space-y-2">
              <h4 className="font-bold text-slate-900">Data Change History ({recordHistory.length})</h4>
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                {recordHistory.map((h) => (
                  <div key={h.id} className="p-2.5 text-2xs">
                    <div className="flex justify-between font-semibold text-slate-800">
                      <span>
                        {h.action} oleh {h.actorName} ({h.actorRole})
                      </span>
                      <span className="font-mono text-slate-400">{h.timestamp.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    {h.changes.length > 0 && (
                      <p className="mt-1 text-slate-600">
                        {h.changes.map((c) => `${c.label}: ${c.oldValue} → ${c.newValue}`).join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
                {recordHistory.length === 0 && (
                  <p className="p-3 text-center text-2xs text-slate-400">Belum ada riwayat perubahan pada record ini.</p>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Import Excel / CSV Modal */}
      {importOpen && (
        <Modal
          judul={`Import Excel / CSV — ${definition.label}`}
          keterangan="Pilih profil impor sesuai format sumber data."
          onClose={() => setImportOpen(false)}
        >
          <div className="space-y-4 text-xs">
            {definition.id === 'customer-master' && (
              <label className="block font-semibold">Profil impor
                <select className="ml-2 rounded border p-2" value={importProfile} disabled={importBusy}
                  onChange={(e) => {
                    setMigrationSource(null);
                    setImportProgress(null);
                    setImportProfile(e.target.value === 'customer-migration' ? 'customer-migration' : 'standard');
                  }}>
                  <option value="standard">Deteksi otomatis / Template standar Excel / CSV</option>
                  <option value="customer-migration">Pratinjau / Lengkapi kolom kosong / Pemetaan otomatis</option>
                </select>
              </label>
            )}
            {definition.id === 'customer-master' && importProfile === 'customer-migration' ? (
              <CustomerMigrationImportView records={records} actorName={actorName} canCreate={canCreate} canUpdate={canUpdate} codeRule={codeRule} source={migrationSource}
                onProgress={setImportProgress}
                onImport={(nextRecords, fileName, count, nextSequenceAfter, updates = []) => {
                  onSaveRecords(nextRecords, {
                    submenuId: definition.id, submenuLabel: definition.label,
                    recordId: 'IMPORT', recordCode: `${count} baris`, recordName: fileName,
                    action: 'IMPORT', actorName, actorRole,
                    changes: [{ field: 'import', label: 'Migrasi CustomerMaster Excel',
                      oldValue: String(records.length), newValue: String(nextRecords.length) },
                      ...updates.flatMap(({ record, changes }) => changes.map((change) => ({
                        ...change, field: `${record.id}.${change.field}`, label: `${record.code} — ${change.label}`
                      })))]
                  }, nextSequenceAfter);
                  setImportOpen(false);
                  setBanner({ tone: 'ok', text: `${count} customer baru (Inactive/Pending Approval) dan ${updates.length} customer lama dilengkapi, diajukan ke sinkronisasi. Periksa status sinkronisasi dan reload sebelum verifikasi tersimpan di server.` });
                }} />
            ) : (
            <>
            <ExcelImportProgress progress={importProgress} />
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-blue-900">
              <p className="font-semibold">Panduan Import Master Data:</p>
              <ul className="mt-1 list-disc pl-4 space-y-1">
                <li>Unduh template resmi terlebih dahulu agar nama kolom sesuai skema {definition.label}.</li>
                {definition.id === 'customer-master' && <li>Variasi nama kolom Indonesia/Inggris (Kode Pelanggan, Nama Pelanggan, Telepon, Provinsi, Alamat, dan lainnya) dipetakan otomatis. Periksa pemetaan/pratinjau sebelum konfirmasi; kolom tidak dikenal dilaporkan, kolom tujuan ganda ditolak kecuali pasangan Alamat email / Email Address dengan prioritas email valid. Impor fleksibel disimpan Inactive/Pending Approval; template standar tetap memakai alur semula.</li>}
                {definition.id === 'customer-master' && <li>Pola enam kolom tanpa header: A kode, B nama, C alamat tagihan, D alamat pengiriman, E kota/provinsi dipisahkan koma, F sales. Pola dan isi diperiksa sebelum membuka pratinjau; pola lain yang ambigu ditolak, bukan ditebak.</li>}
                <li>Format: {EXCEL_FORMAT_LABEL}, .csv, .tsv, .txt. Maksimal 10 MB; {definition.id === 'customer-master' ? 'seluruh sheet diperiksa, hasil dan alasan sheet dilewati ditampilkan' : 'sheet pertama dibaca'}; macro tidak dijalankan.</li>
                <li>{definition.id === 'customer-master' ? 'Pada template standar, jika' : 'Jika'} kolom <strong>{definition.codeFieldLabel}</strong> dikosongkan, sistem menerbitkan kode unik otomatis sesuai aturan prefix ({codeRule.prefix}).{definition.id === 'customer-master' && ' Pada impor fleksibel, kode otomatis hanya jika kolom kode tidak ada; kode sumber kosong/error tetap dilewati. Kontak individu tanpa kode dideduplikasi berdasarkan nama + email + telepon, termasuk antar-sheet dan impor ulang.'}</li>
                <li>{definition.id === 'customer-master' ? 'Impor fleksibel secara default melengkapi kolom kosong jika kode dan nama sama; nilai terisi dipertahankan dan pembaruan memerlukan izin edit. Konflik nama/kode ambigu serta nama/kode sumber kosong dilewati dan dilaporkan. Mode Lewati/Tolak duplikat tetap tersedia. Untuk melengkapi data dari template standar, pilih profil Pratinjau / Lengkapi kolom kosong; deteksi otomatis template standar mempertahankan validasi semula.' : 'Baris dengan duplikasi kode atau field wajib kosong akan ditolak secara aman tanpa merusak data valid.'}</li>
              </ul>
            </div>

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
                disabled={importBusy}
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={importBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" /> Pilih File Excel / CSV untuk Diimpor
              </button>
            </div>
            </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
