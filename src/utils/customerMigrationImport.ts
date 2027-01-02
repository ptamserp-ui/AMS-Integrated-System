import type { GenericMasterRecord, MasterCodeFormatRule, MasterFieldChange } from '../types/masterDatabase';
import { buildDefaultCodeRules, generateNextUniqueCode, parseImportedSpreadsheetText, validateGenericMasterRecord } from './masterDatabase';
import { MASTER_SUBMENU_DEFINITIONS } from './masterDatabaseSchemas';
import {
  readExcelWorkbook, readExcelWorksheet,
  readSpreadsheetFileBuffer, readWorkbookWorksheetRows, spreadsheetRowsToRecords, validateSpreadsheetFile,
  type SpreadsheetReadProgress
} from './spreadsheetImport';

export interface CustomerMigrationRow {
  rowNumber: number;
  values: Record<string, string>;
  sheetName?: string;
}

export interface CustomerColumnMapping {
  columns: Array<{ source: string; target: string }>;
  unmapped: string[];
}

export interface CustomerImportSheet {
  name: string;
  rows: number;
  status: 'ready' | 'skipped';
  message?: string;
  mapping?: CustomerColumnMapping;
}

export interface CustomerMigrationPreview {
  records: GenericMasterRecord[];
  updates: Array<{ record: GenericMasterRecord; changes: MasterFieldChange[] }>;
  issues: Array<{ rowNumber: number; code: string; message: string; sheetName?: string }>;
  skipped: number;
  total: number;
  nextSequenceAfter?: number;
}

export type CustomerDuplicatePolicy = 'fill-empty' | 'skip' | 'reject';

export function applyCustomerMigrationPreview(preview: CustomerMigrationPreview, existing: GenericMasterRecord[]): GenericMasterRecord[] {
  const updates = new Map(preview.updates.map((update) => [update.record.id, update.record]));
  return [...preview.records, ...existing.map((record) => updates.get(record.id) ?? record)];
}

class UnrecognizedCustomerLayoutError extends Error {}
const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const validPhone = (value: string) => /^\+?[\d\s()./-]+$/.test(value.trim()) && /\d/.test(value);
const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toUpperCase();
const cleanOptional = (value: string) => value.trim() === '0' ? '' : value.trim();
const customerIdentity = (name: string, email: unknown, phone: unknown) => {
  const phoneText = String(phone ?? '').trim();
  return JSON.stringify([
    name.trim().replace(/\s+/g, ' ').toUpperCase(),
    String(email ?? '').trim().toLowerCase(),
    validPhone(phoneText) ? phoneText.replace(/[\s()+./-]/g, '') : phoneText.toUpperCase()
  ]);
};
const migrationHeaders = ['KODE', 'CUSTOMER SYSTEM', 'ALAMAT', 'KOTA/KABUPATEN', 'PROPINSI', 'KODE POS', 'JENIS', 'SECTOR', 'SALES 2026/PIC'];
const normalizeHeader = (value: string) => normalize(value).replace(/[^A-Z0-9]/g, '');
const customerDefinition = () => {
  const definition = MASTER_SUBMENU_DEFINITIONS.find((item) => item.id === 'customer-master');
  if (!definition) throw new Error('Skema Customer Master tidak tersedia.');
  return definition;
};
const customerAliases: Record<string, string[]> = {
  KODE: ['kode', 'kode customer', 'kode pelanggan', 'customer code', 'customer id', 'code', 'id pelanggan', 'cust code', 'cust id', 'kode cust', 'nomor pelanggan'],
  'CUSTOMER SYSTEM': ['customer system', 'customer name', 'nama customer', 'nama pelanggan', 'nama customer / pelanggan', 'nama', 'name', 'cust name', 'nama cust', 'nama perusahaan', 'company name', 'nama instansi', 'nama lengkap'],
  ALAMAT: ['alamat', 'alamat pelanggan', 'alamat customer', 'address'],
  'KODE BARU': ['kode baru'],
  JENIS: ['jenis'],
  SECTOR: ['sector', 'sektor'],
  customerCategory: ['kategori', 'kategori pelanggan', 'kategori customer'],
  customerType: ['tipe pelanggan', 'tipe customer'],
  customerGroup: ['grup', 'grup pelanggan', 'afiliasi', 'instansi', 'institusi'],
  npwp: ['nomor npwp', 'npwp / nitku'],
  nib: ['nomor nib', 'nomor induk berusaha'],
  customerLicense: ['izin pelanggan', 'izin sarana'],
  customerTaxStatus: ['status pajak', 'status pajak pelanggan'],
  picName: ['pic', 'nama pic', 'kontak', 'contact person', 'nama kontak', 'pic customer'],
  phone: ['telepon', 'telp', 'no telp', 'no telepon', 'nomor telepon', 'no hp', 'hp', 'handphone', 'whatsapp', 'no whatsapp', 'telephone', 'mobile', 'mobile phone', 'nomor handphone', 'no handphone', 'nomor hp'],
  email: ['e-mail', 'alamat email', 'email address'],
  province: ['provinsi', 'propinsi', 'prov'],
  city: ['kota', 'kabupaten', 'kota / kabupaten', 'city / regency', 'regency', 'kota asal'],
  district: ['kecamatan'],
  postalCode: ['kode pos', 'zip', 'zip code'],
  billingAddress: ['alamat tagihan', 'alamat penagihan'],
  shippingAddress: ['alamat pengiriman', 'shipping address'],
  creditLimit: ['limit kredit', 'batas kredit', 'plafon kredit'],
  paymentTerm: ['termin', 'termin pembayaran', 'syarat pembayaran', 'top'],
  salesArea: ['wilayah sales', 'area sales', 'wilayah penjualan'],
  assignedSalesPerson: ['sales', 'sales person', 'nama sales', 'pic sales', 'sales pic']
};

/** Match known labels only; fuzzy matches can put customer data in the wrong field. */
function mapCustomerRows(matrix: string[][], sheetName?: string): { rows: CustomerMigrationRow[]; mapping: CustomerColumnMapping; standard: boolean } {
  const definition = customerDefinition();
  const targets = new Map<string, string>();
  const labels = new Map<string, string>([['KODE', definition.codeFieldLabel], ['CUSTOMER SYSTEM', definition.nameFieldLabel]]);
  for (const [target, aliases] of Object.entries(customerAliases)) {
    for (const alias of aliases) targets.set(normalizeHeader(alias), target);
  }
  for (const field of definition.fields) {
    targets.set(normalizeHeader(field.key), field.key);
    targets.set(normalizeHeader(field.label), field.key);
    labels.set(field.key, field.label);
  }
  const targetFor = (label: string) => /^SALES\d{4}PIC$/.test(normalizeHeader(label))
    ? 'assignedSalesPerson' : targets.get(normalizeHeader(label));
  const headerIndex = matrix.findIndex((row) => row.some((cell) => targetFor(cell) === 'CUSTOMER SYSTEM')
    && (row.filter((cell) => targetFor(cell)).length >= 2
      || row.some((cell) => cell.trim() === 'Customer Name' || cell.trim() === 'name')));
  if (headerIndex < 0) return mapHeaderlessCustomerRows(matrix);
  let headerEnd = headerIndex;
  let headers = matrix[headerIndex];
  const previous = matrix[headerIndex - 1];
  if (previous) {
    let parent = '';
    headers = headers.map((cell, index) => {
      if (previous[index]?.trim()) parent = previous[index].trim();
      if (!cell.trim() || targetFor(cell)) return cell;
      return [`${parent} ${cell}`, `${cell} ${parent}`].find((label) => targetFor(label)) ?? cell;
    });
  }
  const next = matrix[headerIndex + 1];
  const identityColumns = headers.flatMap((cell, index) =>
    ['KODE', 'CUSTOMER SYSTEM'].includes(targetFor(cell) ?? '') ? [index] : []);
  if (next && identityColumns.every((index) => !next[index]?.trim())) {
    let parent = '';
    const combined = headers.map((cell, index) => {
      if (cell.trim()) parent = cell.trim();
      const child = next[index]?.trim() ?? '';
      if (!child) return cell;
      return [child, `${parent} ${child}`, `${child} ${parent}`].find((label) => targetFor(label)) ?? `${parent} ${child}`;
    });
    if (combined.filter((cell, index) => next[index]?.trim() && targetFor(cell)).length >= 2) {
      headers = combined;
      headerEnd += 1;
    }
  }
  const columns = headers.map((source, index) => ({ source: source.trim(), index, target: targetFor(source) }));
  const emailColumns = columns.filter((column) => column.target === 'email');
  const primaryEmailColumn = emailColumns.find((column) => normalizeHeader(column.source) === 'ALAMATEMAIL');
  const secondaryEmailColumn = emailColumns.find((column) => normalizeHeader(column.source) === 'EMAILADDRESS');
  const emailPair = emailColumns.length === 2 && primaryEmailColumn !== undefined && secondaryEmailColumn !== undefined;
  const assigned = new Set<string>();
  for (const column of columns) {
    if (!column.target) continue;
    if (assigned.has(column.target) && !(column.target === 'email' && emailPair)) throw new Error(`${sheetName ? `Sheet ${sheetName}: ` : ''}Kolom ambigu: lebih dari satu kolom dipetakan ke ${labels.get(column.target) ?? column.target}. Hapus atau gabungkan kolom sumber sebelum impor.`);
    assigned.add(column.target);
  }
  const mapping: CustomerColumnMapping = {
    columns: columns.flatMap((column) => column.target
      ? [{ source: column.source, target: labels.get(column.target) ?? column.target }] : []),
    unmapped: columns.filter((column) => column.source && !column.target).map((column) => column.source)
  };
  const rows = matrix.slice(headerEnd + 1).map((row, index) => {
    const values: Record<string, string> = {};
    for (const column of columns) {
      if (column.target) values[column.target] = (row[column.index] ?? '').trim();
    }
    if (emailPair && primaryEmailColumn && secondaryEmailColumn) {
      const primary = (row[primaryEmailColumn.index] ?? '').trim();
      const secondary = (row[secondaryEmailColumn.index] ?? '').trim();
      values.email = validEmail(primary) ? primary : validEmail(secondary) ? secondary : primary || secondary;
      values.migrationEmailPrimary = primary;
      values.migrationEmailSecondary = secondary;
      if (primary && secondary && primary.toLowerCase() !== secondary.toLowerCase()) {
        values.migrationSourceWarning = `Alamat email dan Email Address berbeda. ${validEmail(primary)
          ? 'Alamat email valid digunakan.' : validEmail(secondary) ? 'Email Address valid digunakan.'
            : 'Tidak ada email valid; nilai sumber dipertahankan untuk review.'} Tinjau kedua nilai sumber.`;
      }
      if (primary && !validEmail(primary) && validEmail(secondary)) {
        values.migrationSourceWarning = `${values.migrationSourceWarning ?? ''} Alamat email tidak valid; Email Address digunakan.`.trim();
      }
    }
    if (!assigned.has('KODE')) {
      values.migrationAutoCode = 'true';
      if (assigned.has('customerGroup') && columns.some((column) => ['NAME', 'NAMALENGKAP'].includes(normalizeHeader(column.source)))) {
        values.migrationIndividual = 'true';
      }
    }
    return { rowNumber: headerEnd + index + 2, values };
  }).filter((row) => Object.entries(row.values).some(([key, value]) => !key.startsWith('migration') && Boolean(value)));
  const standard = headerEnd === headerIndex && headerIndex === matrix.findIndex((row) => row.some((cell) => cell.trim()))
    && columns.every((column) => !column.source || column.source === 'Status'
      || column.source === labels.get(column.target ?? '') || definition.fields.some((field) => field.key === column.source)
      || column.source === 'code' || column.source === 'name');
  return { rows, mapping, standard };
}

function mapHeaderlessCustomerRows(matrix: string[][]): { rows: CustomerMigrationRow[]; mapping: CustomerColumnMapping; standard: false } {
  const populated = matrix.filter((row) => row.some((cell) => cell.trim()));
  const identities = populated.filter((row) => /^[A-Z0-9][A-Z0-9/_. -]{0,63}$/i.test(row[0]?.trim() ?? '')
    && /[A-Z]/i.test(row[1] ?? ''));
  const addresses = populated.filter((row) => /\b(JL|JALAN|RUKO|KOMP|GEDUNG|BLOK|RT|RW|NO)\b/i.test(row.slice(2, 4).join(' ')));
  if (populated.length < 3 || populated.some((row) => row.length !== 6)
    || identities.length / populated.length < 0.9 || addresses.length / populated.length < 0.5) {
    throw new UnrecognizedCustomerLayoutError('Header customer atau pola tabel belum dikenali. Gunakan header Kode Pelanggan / Customer Code dan Nama Pelanggan / Customer Name; tabel tanpa header hanya didukung untuk pola enam kolom yang telah dikonfirmasi.');
  }
  const rows = matrix.map((row, index) => {
    const region = (row[4] ?? '').trim();
    const parts = region.split(',').map((part) => part.trim());
    const values: Record<string, string> = {
      KODE: (row[0] ?? '').trim(), 'CUSTOMER SYSTEM': (row[1] ?? '').trim(),
      billingAddress: (row[2] ?? '').trim(), shippingAddress: (row[3] ?? '').trim(),
      city: parts.length <= 2 ? parts[0] : region,
      province: parts.length === 2 ? parts[1] : '',
      assignedSalesPerson: (row[5] ?? '').trim(),
      migrationRegionRaw: region,
      migrationSourceWarning: parts.length > 2 ? 'Wilayah berisi lebih dari dua bagian; kota/provinsi perlu ditinjau.' : ''
    };
    return { rowNumber: index + 1, values };
  }).filter((row) => Object.values(row.values).some(Boolean));
  return { rows, standard: false, mapping: { unmapped: [], columns: [
    { source: 'A (tanpa header)', target: 'Customer Code' },
    { source: 'B (tanpa header)', target: 'Customer Name' },
    { source: 'C (tanpa header)', target: 'Billing Address' },
    { source: 'D (tanpa header)', target: 'Shipping Address Utama' },
    { source: 'E (tanpa header)', target: 'City / Province (dipisahkan koma)' },
    { source: 'F (tanpa header)', target: 'Assigned Sales Person' }
  ] } };
}

export async function readCustomerMigrationWorkbook(data: ArrayBuffer): Promise<CustomerMigrationRow[]> {
  return parseCustomerMigrationRows(await readExcelWorksheet(data, 'CustomerMaster'));
}

export async function readCustomerImportFile(
  file: File, onProgress?: (progress: SpreadsheetReadProgress) => void, profile: 'auto' | 'preview' = 'auto'
): Promise<
  | { profile: 'standard'; rows: Array<Record<string, string>> }
  | { profile: 'customer-migration'; rows: CustomerMigrationRow[]; mapping?: CustomerColumnMapping; sheets?: CustomerImportSheet[] }
> {
  validateSpreadsheetFile(file);
  if (/\.(csv|tsv|txt)$/i.test(file.name)) {
    const data = await readSpreadsheetFileBuffer(file, onProgress);
    const { read } = await import('xlsx');
    const workbook = read(new TextDecoder().decode(data), { type: 'string', raw: true });
    const matrix = await readWorkbookWorksheetRows(workbook);
    const mapped = mapCustomerRows(matrix);
    if (mapped.standard && profile === 'auto') {
      return { profile: 'standard', rows: parseImportedSpreadsheetText(new TextDecoder().decode(data)) };
    }
    return { profile: 'customer-migration', rows: mapped.rows, mapping: mapped.mapping };
  }
  const workbook = await readExcelWorkbook(await readSpreadsheetFileBuffer(file, onProgress));
  const allRows: CustomerMigrationRow[] = [];
  const sheets: CustomerImportSheet[] = [];
  for (const sheetName of workbook.SheetNames) {
    const matrix = await readWorkbookWorksheetRows(workbook, sheetName);
    const configuration = matrix.slice(0, 25).some((row) => {
      const labels = row.map(normalizeHeader);
      return (labels.includes('AUTOCRATN') && labels.includes('AUTOCRATP'))
        || (labels.includes('JOBID') && labels.includes('TEMPLATEID') && labels.includes('DATASHEETID'));
    });
    if (configuration || !matrix.some((row) => row.some((cell) => cell.trim()))) {
      sheets.push({ name: sheetName, status: 'skipped', rows: 0,
        message: configuration ? 'Konfigurasi otomatisasi, bukan data customer.' : 'Sheet kosong.' });
      continue;
    }
    let mapped: ReturnType<typeof mapCustomerRows>;
    try {
      mapped = mapCustomerRows(matrix, sheetName);
    } catch (cause) {
      if (!(cause instanceof UnrecognizedCustomerLayoutError)) throw cause;
      sheets.push({ name: sheetName, status: 'skipped', rows: 0, message: cause.message });
      continue;
    }
    const legacy = matrix.some((row) => migrationHeaders.every((header) => row.map(normalize).includes(header)));
    const rows = legacy ? parseCustomerMigrationRows(matrix) : mapped.rows;
    const legacyLabels = new Set(['NO', 'KODE BARU', ...migrationHeaders].map(normalizeHeader));
    const mapping = !legacy || [...mapped.mapping.columns.map((column) => column.source), ...mapped.mapping.unmapped]
      .some((label) => !legacyLabels.has(normalizeHeader(label))) ? mapped.mapping : undefined;
    if (workbook.SheetNames.length === 1) {
      return mapped.standard && !legacy && profile === 'auto'
        ? { profile: 'standard', rows: spreadsheetRowsToRecords(matrix) }
        : { profile: 'customer-migration', rows, ...(mapping ? { mapping } : {}) };
    }
    allRows.push(...rows.map((row) => ({ ...row, sheetName })));
    sheets.push({ name: sheetName, status: 'ready', rows: rows.length, mapping });
  }
  if (!allRows.length) throw new UnrecognizedCustomerLayoutError(`Tidak ada data customer yang dikenali. ${sheets.map((sheet) => `${sheet.name}: ${sheet.message ?? 'Tidak berisi data.'}`).join(' ')}`);
  const readySheets = sheets.filter((sheet) => sheet.status === 'ready');
  return { profile: 'customer-migration', rows: allRows, sheets,
    ...(readySheets.length === 1 && readySheets[0].mapping ? { mapping: readySheets[0].mapping } : {}) };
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
  const missing = migrationHeaders.filter((label) => !columns.has(label));
  if (!headerRow || missing.length) throw new Error(`Header migrasi tidak sesuai: ${missing.join(', ')}.`);
  const mappedRows = new Map(mapCustomerRows(rows).rows.map((row) => [row.rowNumber, row.values]));
  const result: CustomerMigrationRow[] = [];
  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    if (rowNumber <= headerRow) return;
    const values: Record<string, string> = {};
    columns.forEach((col, label) => { values[label] = (row[col] ?? '').trim(); });
    Object.assign(values, mappedRows.get(rowNumber));
    if (Object.values(values).some(Boolean)) result.push({ rowNumber, values });
  });
  if (!result.length) throw new Error('Sheet CustomerMaster tidak berisi data customer.');
  return result;
}

export function buildCustomerMigrationPreview(
  rows: CustomerMigrationRow[],
  existing: GenericMasterRecord[],
  actorName: string,
  duplicatePolicy: CustomerDuplicatePolicy = 'skip',
  now = new Date().toISOString(),
  codeRule: MasterCodeFormatRule = buildDefaultCodeRules()['customer-master']
): CustomerMigrationPreview {
  const definition = customerDefinition();
  const knownCodes = new Set(existing.map((record) => normalize(record.code)));
  const knownIdentities = new Set(existing.map((record) => customerIdentity(record.name, record.email, record.phone)));
  const byCode = new Map<string, Map<string, GenericMasterRecord>>();
  const indexRecord = (record: GenericMasterRecord) => {
    for (const value of [record.code, String(record.legacyCustomerCode ?? '')]) {
      const key = normalize(value);
      if (!key) continue;
      const matches = byCode.get(key) ?? new Map<string, GenericMasterRecord>();
      matches.set(record.id, record);
      byCode.set(key, matches);
    }
  };
  existing.forEach(indexRecord);
  if (duplicatePolicy === 'fill-empty') byCode.forEach((_, code) => knownCodes.add(code));
  const existingIds = new Set(existing.map((record) => record.id));
  let nextSequence = codeRule.nextSequence;
  const result: CustomerMigrationPreview = { records: [], updates: [], issues: [], skipped: 0, total: rows.length };
  const categories: Record<string, string> = {
    APT: 'Apotek', KLI: 'Klinik', PKM: 'Puskesmas', LAB: 'Laboratorium',
    TOK: 'Toko Alat Kesehatan', DK: 'Institusi Pemerintah', INS: 'Institusi Pemerintah',
    KKP: 'Institusi Pemerintah', PER: 'Perusahaan Swasta', IDV: 'End User',
    OTH: 'End User', OFF: 'End User'
  };
  for (const { rowNumber, values, sheetName } of rows) {
    let code = (values.KODE ?? '').trim();
    const name = (values['CUSTOMER SYSTEM'] ?? '').trim();
    const autoCode = values.migrationAutoCode === 'true';
    const identity = customerIdentity(name, values.email, values.phone);
    const duplicateIdentity = autoCode && knownIdentities.has(identity);
    const matches = code ? [...(byCode.get(normalize(code))?.values() ?? [])] : [];
    const duplicateCode = code && (knownCodes.has(normalize(code)) || (duplicatePolicy === 'fill-empty' && matches.length > 0));
    if ((!code && !autoCode) || !name || (duplicateCode && duplicatePolicy !== 'fill-empty') || duplicateIdentity) {
      const message = !name || (!code && !autoCode) ? 'KODE dan CUSTOMER SYSTEM wajib diisi.'
        : duplicateIdentity ? 'Identitas nama + email + telepon duplikat; data lama/baris pertama dipertahankan.'
          : 'Kode duplikat; data lama/baris pertama dipertahankan.';
      if (duplicatePolicy === 'reject' && name && (code || duplicateIdentity)) throw new Error(`${sheetName ? `${sheetName}, ` : ''}Baris ${rowNumber}: ${message}`);
      result.issues.push({ rowNumber, code, message: [message, values.migrationSourceWarning].filter(Boolean).join(' '), sheetName });
      result.skipped += 1;
      continue;
    }
    if (autoCode) {
      const generated = generateNextUniqueCode({ ...codeRule, nextSequence }, knownCodes, new Date(now));
      if (knownCodes.has(normalize(generated.code))) throw new Error('Kode customer unik tidak dapat diterbitkan. Periksa aturan dan urutan kode sebelum impor.');
      code = generated.code;
      nextSequence = generated.nextSequenceAfter;
      result.nextSequenceAfter = nextSequence;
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
      customerCategory: values.migrationIndividual === 'true' ? 'End User' : category,
      customerType: sector === 'SUB' ? 'Sub-Distributor Resmi' : kind === 'IDV' || values.migrationIndividual === 'true' ? 'Direct / End User' : '',
      customerGroup: sector,
      province: cleanOptional(values.PROPINSI ?? ''),
      city: cleanOptional(values['KOTA/KABUPATEN'] ?? ''),
      postalCode: cleanOptional(values['KODE POS'] ?? ''),
      billingAddress: cleanOptional(values.ALAMAT ?? ''),
      shippingAddress: cleanOptional(values.ALAMAT ?? ''),
      assignedSalesPerson: (values['SALES 2026/PIC'] ?? '').trim(),
      legacyCustomerCode: autoCode ? '' : code,
      migrationNewCode: (values['KODE BARU'] ?? '').trim(),
      migrationKind: kind, migrationSector: sector,
      migrationSourceRow: rowNumber,
      migrationNeedsReview: true
    };
    if (sheetName) record.migrationSourceSheet = sheetName;
    if (autoCode) record.migrationGeneratedCode = true;
    for (const field of ['migrationEmailPrimary', 'migrationEmailSecondary']) {
      if (values[field] !== undefined) record[field] = values[field];
    }
    if (values.migrationRegionRaw !== undefined) record.migrationRegionRaw = values.migrationRegionRaw;
    for (const field of definition.fields) {
      const value = values[field.key];
      if (!value?.trim()) continue;
      const cleaned = ['province', 'city', 'postalCode', 'billingAddress', 'shippingAddress'].includes(field.key)
        ? cleanOptional(value) : value.trim();
      record[field.key] = field.options?.find((option) => normalizeHeader(option) === normalizeHeader(cleaned)) ?? cleaned;
    }
    if (values.ALAMAT?.trim()) {
      if (!values.billingAddress?.trim()) record.billingAddress = cleanOptional(values.ALAMAT);
      if (!values.shippingAddress?.trim()) record.shippingAddress = cleanOptional(values.ALAMAT);
    }
    if (duplicatePolicy === 'fill-empty' && matches.length) {
      const target = matches.length === 1 ? matches[0] : undefined;
      if (!target || normalize(target.name) !== normalize(name)) {
        result.issues.push({ rowNumber, code, sheetName, message: [
          target ? 'Kode sama tetapi nama berbeda; tidak digabung.' : 'Kode cocok dengan beberapa customer; tidak digabung.',
          values.migrationSourceWarning
        ].filter(Boolean).join(' ') });
        result.skipped += 1;
        continue;
      }
      const merged = { ...target };
      const changes: MasterFieldChange[] = [];
      const notices: string[] = [];
      for (const field of definition.fields) {
        const oldValue = target[field.key];
        const newValue = record[field.key];
        const zeroIsEmpty = ['province', 'city', 'postalCode', 'billingAddress', 'shippingAddress'].includes(field.key);
        const empty = (value: unknown) => value == null || String(value).trim() === '' || (zeroIsEmpty && String(value).trim() === '0');
        if (empty(newValue)) continue;
        if (!empty(oldValue)) {
          if (normalize(String(oldValue)) !== normalize(String(newValue))) notices.push(`${field.label}: nilai terisi dipertahankan.`);
          continue;
        }
        if ((field.options && !field.options.includes(String(newValue)))
          || ((field.type === 'number' || field.type === 'currency') && (!Number.isFinite(Number(newValue)) || Number(newValue) < 0))
          || (field.key === 'email' && !validEmail(String(newValue)))
          || (field.key === 'phone' && !validPhone(String(newValue)))) {
          notices.push(`${field.label}: nilai sumber tidak valid/belum dikenali; tidak diisikan.`);
          continue;
        }
        merged[field.key] = newValue;
        changes.push({ field: field.key, label: field.label, oldValue: String(oldValue ?? ''), newValue: String(newValue) });
      }
      if (changes.length) {
        merged.modifiedBy = actorName;
        merged.modifiedAt = now;
        if (existingIds.has(target.id)) {
          const previous = result.updates.find((update) => update.record.id === target.id);
          if (previous) {
            previous.record = merged;
            previous.changes.push(...changes);
          } else result.updates.push({ record: merged, changes });
        } else {
          const index = result.records.findIndex((item) => item.id === target.id);
          result.records[index] = merged;
        }
        indexRecord(merged);
        knownIdentities.add(customerIdentity(merged.name, merged.email, merged.phone));
        notices.unshift(`Kolom kosong dilengkapi: ${changes.map((change) => change.label).join(', ')}.`);
      } else {
        result.skipped += 1;
        notices.unshift('Tidak ada kolom kosong yang dapat dilengkapi; data dipertahankan.');
      }
      if (values.migrationSourceWarning) notices.push(values.migrationSourceWarning);
      result.issues.push({ rowNumber, code, sheetName, message: notices.join(' ') });
      continue;
    }
    const validation = validateGenericMasterRecord(definition, record, [...existing, ...result.records]);
    const warnings = [...validation.errors];
    if (record.phone && !validPhone(String(record.phone))) warnings.push('Phone berisi format/karakter yang tidak dikenali; nilai asli dipertahankan untuk review, tanpa menebak nomor.');
    if (values.migrationSourceWarning) warnings.push(values.migrationSourceWarning);
    for (const field of definition.fields) {
      const value = record[field.key];
      if (field.options && String(value ?? '').trim() && !field.options.includes(String(value))) {
        warnings.push(`${field.label} belum dikenali (${String(value)}); tinjau melalui Edit.`);
      }
      if ((field.type === 'currency' || field.type === 'number') && value !== undefined && value !== ''
        && !Number.isFinite(Number(value))) warnings.push(`${field.label} bukan angka yang valid; gunakan angka tanpa pemisah ribuan.`);
    }
    if (!record.customerCategory && (kind || sector)) warnings.push(`JENIS/SECTOR belum dipetakan (${kind}/${sector}).`);
    record.migrationWarnings = warnings.join(' ');
    if (warnings.length) result.issues.push({ rowNumber, code, message: warnings.join(' '), sheetName });
    result.records.push(record);
    indexRecord(record);
    knownCodes.add(normalize(code));
    knownIdentities.add(identity);
  }
  return result;
}
