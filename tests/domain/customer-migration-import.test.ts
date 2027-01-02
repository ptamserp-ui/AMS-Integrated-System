import ExcelJS from 'exceljs';
import { utils, write, type BookType } from 'xlsx';
import { describe, expect, it } from 'vitest';
import { buildCustomerMigrationPreview, readCustomerImportFile, readCustomerMigrationWorkbook, type CustomerMigrationRow } from '../../src/utils/customerMigrationImport';

const headers = ['NO', 'KODE ', 'KODE BARU ', 'CUSTOMER SYSTEM', 'ALAMAT', 'KOTA/KABUPATEN', 'PROPINSI', 'KODE POS', 'JENIS', 'SECTOR', 'SALES 2026/PIC'];
const row = (code: string, overrides: Record<string, string> = {}, rowNumber = 3): CustomerMigrationRow => ({
  rowNumber,
  values: { KODE: code, 'KODE BARU': 'kodepos-000n', 'CUSTOMER SYSTEM': 'Customer Uji',
    ALAMAT: '0', 'KOTA/KABUPATEN': '', PROPINSI: 'Jawa Barat', 'KODE POS': '00123',
    JENIS: 'APT', SECTOR: 'PVT', 'SALES 2026/PIC': 'TIM SALES', ...overrides }
});

describe('CustomerMaster Excel migration', () => {
  it.each(['biff8', 'xlsb', 'xlsm'] satisfies BookType[])('reads CustomerMaster from %s without changing migration rules', async (bookType) => {
    const workbook = utils.book_new();
    const sheet = utils.aoa_to_sheet([
      ['Judul migrasi'], headers,
      [1, 'APT/0001', '', 'Customer Uji', '', '', '', 123, 'APT', 'PVT', 'TIM SALES'],
      [],
      [2, 'APT/0001', '', 'Duplikat']
    ]);
    sheet.H3.z = '00000';
    utils.book_append_sheet(workbook, sheet, 'CustomerMaster');
    const data: ArrayBuffer = write(workbook, { type: 'array', bookType });
    const parsed = await readCustomerMigrationWorkbook(data);
    expect(await readCustomerImportFile(new File([data], `migration.${bookType === 'biff8' ? 'xls' : bookType}`))).toEqual({
      profile: 'customer-migration', rows: parsed
    });
    expect(parsed.map((item) => item.rowNumber)).toEqual([3, 5]);
    expect(parsed[0].values['KODE POS']).toBe('00123');
    const preview = buildCustomerMigrationPreview(parsed, [], 'Operator');
    expect(preview.skipped).toBe(1);
    expect(preview.records).toHaveLength(1);
    expect(preview.records[0]).toMatchObject({
      code: 'APT/0001', postalCode: '00123', status: 'Inactive', approvalStatus: 'Pending Approval'
    });
  });

  it('automatically detects CustomerMaster after a different first sheet and title rows', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('Instructions').addRow(['Panduan migrasi']);
    const sheet = workbook.addWorksheet('CustomerMaster');
    sheet.addRow(['Judul migrasi']);
    sheet.addRow(headers);
    sheet.addRow([1, 'APT/0001', '', 'Customer Uji', '', '', '', '00123', 'APT', 'PVT', 'TIM SALES']);
    const data = new Uint8Array(await workbook.xlsx.writeBuffer()).buffer;
    const result = await readCustomerImportFile(new File([data], 'migration.xlsx'));
    expect(result.profile).toBe('customer-migration');
    if (result.profile !== 'customer-migration') throw new Error('Migration not detected');
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ rowNumber: 3, values: { KODE: 'APT/0001', 'CUSTOMER SYSTEM': 'Customer Uji' } });
  });

  it('keeps standard Excel and CSV imports on their original profile', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('CustomerMaster').addRows([
      ['Customer Code', 'Customer Name'], ['CUST-01', 'Customer Standar']
    ]);
    const data = new Uint8Array(await workbook.xlsx.writeBuffer()).buffer;
    const expected = { profile: 'standard', rows: [{ 'Customer Code': 'CUST-01', 'Customer Name': 'Customer Standar' }] };
    expect(await readCustomerImportFile(new File([data], 'standard.xlsx'))).toEqual(expected);
    expect(await readCustomerImportFile(new File(['Customer Code,Customer Name\nCUST-01,Customer Standar'], 'standard.csv'))).toEqual(expected);
  });

  it('reports missing migration columns and corrupt workbooks instead of falling back to standard import', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('CustomerMaster').addRows([
      ['KODE', 'CUSTOMER SYSTEM'], ['CUST-01', 'Customer Uji']
    ]);
    const data = new Uint8Array(await workbook.xlsx.writeBuffer()).buffer;
    await expect(readCustomerImportFile(new File([data], 'missing.xlsx'))).rejects.toThrow('Header migrasi');
    await expect(readCustomerImportFile(new File([new ArrayBuffer(4)], 'corrupt.xlsx'))).rejects.toThrow('rusak');
  });

  it('skips an Excel error in KODE rather than importing an error string as a customer code', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('CustomerMaster');
    sheet.addRow(['Judul migrasi']);
    sheet.addRow(headers);
    sheet.addRow([1, '', '', 'Customer Uji', '', '', '', '', 'APT', 'PVT', 'TIM SALES']);
    sheet.getCell('B3').value = { error: '#N/A' };
    const result = await readCustomerImportFile(new File([new Uint8Array(await workbook.xlsx.writeBuffer()).buffer], 'migration.xlsx'));
    if (result.profile !== 'customer-migration') throw new Error('Migration not detected');
    const preview = buildCustomerMigrationPreview(result.rows, [], 'Operator');
    expect(preview.records).toHaveLength(0);
    expect(preview.skipped).toBe(1);
    expect(preview.issues[0]).toMatchObject({ rowNumber: 3, code: '', message: 'KODE dan CUSTOMER SYSTEM wajib diisi.' });
  });

  it('reads real XLSX bytes, locating headers after title and retaining Excel row numbers', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('CustomerMaster');
    sheet.addRow(['End User, Area, Region, Teritory']);
    sheet.addRow(headers);
    sheet.addRow([1, 'APT/0001', 'kodepos-000n', 'Customer Uji', '', '', '', '00123', 'APT', 'PVT', 'TIM SALES']);
    sheet.addRow([]);
    sheet.addRow([2, 'APT/0002', '', 'Customer Kedua']);
    const bytes = await workbook.xlsx.writeBuffer();
    const parsed = await readCustomerMigrationWorkbook(new Uint8Array(bytes).buffer);
    expect(parsed.map((item) => item.rowNumber)).toEqual([3, 5]);
    expect(parsed[0].values.KODE).toBe('APT/0001');
    expect(parsed[0].values['KODE POS']).toBe('00123');
  });

  it('rejects wrong sheet, missing headers and malformed XLSX', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('Other');
    await expect(readCustomerMigrationWorkbook(new Uint8Array(await workbook.xlsx.writeBuffer()).buffer)).rejects.toThrow('CustomerMaster');
    workbook.addWorksheet('CustomerMaster').addRow(['KODE', 'CUSTOMER SYSTEM']);
    await expect(readCustomerMigrationWorkbook(new Uint8Array(await workbook.xlsx.writeBuffer()).buffer)).rejects.toThrow('Header');
    await expect(readCustomerMigrationWorkbook(new ArrayBuffer(4))).rejects.toThrow();
  });

  it('preserves legacy codes and missing values without inventing PIC, phone or commercial data', () => {
    const preview = buildCustomerMigrationPreview([row('APT/0001')], [], 'Operator');
    const record = preview.records[0];
    expect(record).toMatchObject({ code: 'APT/0001', customerCategory: 'Apotek',
      status: 'Inactive', approvalStatus: 'Pending Approval', migrationNeedsReview: true,
      migrationNewCode: 'kodepos-000n', billingAddress: '', city: '', postalCode: '00123', assignedSalesPerson: 'TIM SALES' });
    expect(record.picName).toBeUndefined();
    expect(record.phone).toBeUndefined();
    expect(record.approvedBy).toBeUndefined();
    expect(record.customerTaxStatus).toBeUndefined();
    expect(record.migrationWarnings).toContain('Phone');
  });

  it('skips duplicate codes across file and existing records; rejection policy prevents batch import', () => {
    const first = buildCustomerMigrationPreview([row('APT/0001')], [], 'Operator').records;
    const rows = [row('apt/0001'), row('RS/02', { JENIS: 'RS', SECTOR: 'GVT' }, 4), row('rs/02', {}, 5), row('', {}, 6)];
    const preview = buildCustomerMigrationPreview(rows, first, 'Operator');
    expect(preview.total).toBe(4);
    expect(preview.skipped).toBe(3);
    expect(preview.records).toHaveLength(1);
    expect(preview.records[0].customerCategory).toBe('Rumah Sakit Pemerintah');
    expect(first[0].code).toBe('APT/0001');
    expect(() => buildCustomerMigrationPreview(rows, first, 'Operator', 'reject')).toThrow('Baris 3');
  });

  it('keeps ambiguous categories and sales types unset and retains original classifications', () => {
    const records = buildCustomerMigrationPreview([
      row('X1', { JENIS: 'UNKNOWN', SECTOR: 'BUMN' }),
      row('X2', { JENIS: 'PER', SECTOR: 'SUB' })
    ], [], 'Operator').records;
    expect(records[0]).toMatchObject({ customerCategory: '', customerType: '', migrationKind: 'UNKNOWN', migrationSector: 'BUMN' });
    expect(records[1].customerType).toBe('Sub-Distributor Resmi');
  });
});
