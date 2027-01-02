import type { GenericMasterRecord } from '../types/masterDatabase';
import { validateGenericMasterRecord } from './masterDatabase';
import { MASTER_SUBMENU_DEFINITIONS } from './masterDatabaseSchemas';
import {
  readExcelWorkbook, readExcelWorksheet, readImportedSpreadsheetFile,
  readSpreadsheetFileBuffer, readWorkbookWorksheetRows, spreadsheetRowsToRecords, validateSpreadsheetFile,
  type SpreadsheetReadProgress
} from './spreadsheetImport';

export interface CustomerMigrationRow {
  rowNumber: number;
  values: Record<string, string>;
}

export interface CustomerMigrationPreview {
  records: GenericMasterRecord[];
  issues: Array<{ rowNumber: number; code: string; message: string }>;
  skipped: number;
  total: number;
}

const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toUpperCase();
const cleanOptional = (value: string) => value.trim() === '0' ? '' : value.trim();

export async function readCustomerMigrationWorkbook(data: ArrayBuffer): Promise<CustomerMigrationRow[]> {
  return parseCustomerMigrationRows(await readExcelWorksheet(data, 'CustomerMaster'));
}

export async function readCustomerImportFile(
  file: File, onProgress?: (progress: SpreadsheetReadProgress) => void
): Promise<
  | { profile: 'standard'; rows: Array<Record<string, string>> }
  | { profile: 'customer-migration'; rows: CustomerMigrationRow[] }
> {
  validateSpreadsheetFile(file);
  if (/\.(csv|tsv|txt)$/i.test(file.name)) {
    return { profile: 'standard', rows: await readImportedSpreadsheetFile(file, onProgress) };
  }
  const workbook = await readExcelWorkbook(await readSpreadsheetFileBuffer(file, onProgress));
  if (workbook.Sheets.CustomerMaster) {
    const rows = await readWorkbookWorksheetRows(workbook, 'CustomerMaster');
    if (rows.some((row) => {
      const labels = row.map(normalize);
      return labels.includes('KODE') && labels.includes('CUSTOMER SYSTEM');
    })) {
      return { profile: 'customer-migration', rows: parseCustomerMigrationRows(rows) };
    }
  }
  return { profile: 'standard', rows: spreadsheetRowsToRecords(await readWorkbookWorksheetRows(workbook)) };
}

function parseCustomerMigrationRows(rows: string[][]): CustomerMigrationRow[] {
  let headerRow = 0;
  const columns = new Map<string, number>();
  rows.forEach((row, index) => {
    if (headerRow) return;
    const candidate = new Map<string, number>();
    row.forEach((cell, col) => candidate.set(normalize(cell), col));
    if (candidate.has('KODE') && candidate.has('CUSTOMER SYSTEM')) {
      headerRow = index + 1;
      candidate.forEach((col, label) => columns.set(label, col));
    }
  });
  const required = ['KODE', 'CUSTOMER SYSTEM', 'ALAMAT', 'KOTA/KABUPATEN', 'PROPINSI', 'KODE POS', 'JENIS', 'SECTOR', 'SALES 2026/PIC'];
  const missing = required.filter((label) => !columns.has(label));
  if (!headerRow || missing.length) throw new Error(`Header migrasi tidak sesuai: ${missing.join(', ')}.`);
  const result: CustomerMigrationRow[] = [];
  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    if (rowNumber <= headerRow) return;
    const values: Record<string, string> = {};
    columns.forEach((col, label) => { values[label] = (row[col] ?? '').trim(); });
    if (Object.values(values).some(Boolean)) result.push({ rowNumber, values });
  });
  if (!result.length) throw new Error('Sheet CustomerMaster tidak berisi data customer.');
  return result;
}

export function buildCustomerMigrationPreview(
  rows: CustomerMigrationRow[],
  existing: GenericMasterRecord[],
  actorName: string,
  duplicatePolicy: 'skip' | 'reject' = 'skip',
  now = new Date().toISOString()
): CustomerMigrationPreview {
  const definition = MASTER_SUBMENU_DEFINITIONS.find((item) => item.id === 'customer-master');
  if (!definition) throw new Error('Skema Customer Master tidak tersedia.');
  const knownCodes = new Set(existing.map((record) => normalize(record.code)));
  const result: CustomerMigrationPreview = { records: [], issues: [], skipped: 0, total: rows.length };
  const categories: Record<string, string> = {
    APT: 'Apotek', KLI: 'Klinik', PKM: 'Puskesmas', LAB: 'Laboratorium',
    TOK: 'Toko Alat Kesehatan', DK: 'Institusi Pemerintah', INS: 'Institusi Pemerintah',
    KKP: 'Institusi Pemerintah', PER: 'Perusahaan Swasta', IDV: 'End User',
    OTH: 'End User', OFF: 'End User'
  };
  for (const { rowNumber, values } of rows) {
    const code = (values.KODE ?? '').trim();
    const name = (values['CUSTOMER SYSTEM'] ?? '').trim();
    const key = normalize(code);
    if (!code || !name || knownCodes.has(key)) {
      const message = !code || !name ? 'KODE dan CUSTOMER SYSTEM wajib diisi.' : 'Kode duplikat; data lama/baris pertama dipertahankan.';
      if (duplicatePolicy === 'reject' && code && name) throw new Error(`Baris ${rowNumber}: ${message}`);
      result.issues.push({ rowNumber, code, message });
      result.skipped += 1;
      continue;
    }
    const kind = normalize(values.JENIS ?? '');
    const sector = normalize(values.SECTOR ?? '');
    const category = kind === 'RS'
      ? sector === 'GVT' ? 'Rumah Sakit Pemerintah' : sector === 'PVT' ? 'Rumah Sakit Swasta' : ''
      : categories[kind] ?? '';
    const record: GenericMasterRecord = {
      id: `customer-master-imp-${crypto.randomUUID()}`,
      code, name, status: 'Inactive', approvalStatus: 'Pending Approval',
      createdBy: actorName, createdAt: now,
      customerCategory: category,
      customerType: sector === 'SUB' ? 'Sub-Distributor Resmi' : kind === 'IDV' ? 'Direct / End User' : '',
      customerGroup: sector,
      province: cleanOptional(values.PROPINSI ?? ''),
      city: cleanOptional(values['KOTA/KABUPATEN'] ?? ''),
      postalCode: cleanOptional(values['KODE POS'] ?? ''),
      billingAddress: cleanOptional(values.ALAMAT ?? ''),
      shippingAddress: cleanOptional(values.ALAMAT ?? ''),
      assignedSalesPerson: (values['SALES 2026/PIC'] ?? '').trim(),
      legacyCustomerCode: code,
      migrationNewCode: (values['KODE BARU'] ?? '').trim(),
      migrationKind: kind, migrationSector: sector,
      migrationSourceRow: rowNumber,
      migrationNeedsReview: true
    };
    const validation = validateGenericMasterRecord(definition, record, [...existing, ...result.records]);
    const warnings = [...validation.errors];
    if (!category) warnings.push(`JENIS/SECTOR belum dipetakan (${kind}/${sector}).`);
    record.migrationWarnings = warnings.join(' ');
    if (warnings.length) result.issues.push({ rowNumber, code, message: warnings.join(' ') });
    result.records.push(record);
    knownCodes.add(key);
  }
  return result;
}
