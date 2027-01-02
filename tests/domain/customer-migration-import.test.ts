import ExcelJS from 'exceljs';
import { utils, write, type BookType } from 'xlsx';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CustomerMigrationImportView from '../../src/components/modules/master/CustomerMigrationImportView';
import { applyCustomerMigrationPreview, buildCustomerMigrationPreview, readCustomerImportFile, readCustomerMigrationWorkbook, type CustomerMigrationRow } from '../../src/utils/customerMigrationImport';
import { buildDefaultCodeRules } from '../../src/utils/masterDatabase';
import type { MasterCodeFormatRule } from '../../src/types/masterDatabase';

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

  it('previews partial customer layouts while still rejecting corrupt workbooks', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('CustomerMaster').addRows([
      ['KODE', 'CUSTOMER SYSTEM'], ['CUST-01', 'Customer Uji']
    ]);
    const data = new Uint8Array(await workbook.xlsx.writeBuffer()).buffer;
    const result = await readCustomerImportFile(new File([data], 'partial.xlsx'));
    expect(result.profile).toBe('customer-migration');
    if (result.profile !== 'customer-migration') throw new Error('Preview not selected');
    expect(buildCustomerMigrationPreview(result.rows, [], 'Operator').records[0]).toMatchObject({
      code: 'CUST-01', name: 'Customer Uji', status: 'Inactive', migrationNeedsReview: true
    });
    await expect(readCustomerImportFile(new File([new ArrayBuffer(4)], 'corrupt.xlsx'))).rejects.toThrow('rusak');
  });

  it('maps reordered Indonesian and English aliases after titles without mixing sales and customer PIC', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('Instructions').addRow(['Panduan']);
    workbook.addWorksheet('customer master').addRows([
      ['Daftar pelanggan'],
      [' nama_pelanggan ', 'No. Telp', 'Kode-Pelanggan', 'PIC', 'Sales 2027/PIC', 'Propinsi', 'Kota / Kabupaten',
        'Kode Pos', 'Alamat', 'Alamat Tagihan', 'Alamat Pengiriman', 'Kategori Pelanggan', 'Email', 'Limit Kredit',
        'Termin Pembayaran', 'Catatan Asing', 'Approved By'],
      ['Customer Uji', '0812345678', '00123', 'PIC Customer', 'Sales Uji', 'Jawa Barat', 'Bandung',
        '00101', 'Alamat umum', 'Alamat invoice', 'Alamat kirim', 'apotek', 'uji@example.test', '1500000',
        'net 30', 'Tidak dipetakan', 'Tidak boleh menyetujui']
    ]);
    const result = await readCustomerImportFile(new File([new Uint8Array(await workbook.xlsx.writeBuffer()).buffer], 'variasi.xlsx'));
    if (result.profile !== 'customer-migration') throw new Error('Preview not selected');
    expect(result.mapping?.columns).toContainEqual({ source: 'No. Telp', target: 'Phone' });
    expect(result.mapping?.unmapped).toEqual(['Catatan Asing', 'Approved By']);
    const preview = buildCustomerMigrationPreview(result.rows, [], 'Operator');
    expect(preview.records[0]).toMatchObject({
      code: '00123', name: 'Customer Uji', phone: '0812345678', picName: 'PIC Customer',
      assignedSalesPerson: 'Sales Uji', province: 'Jawa Barat', city: 'Bandung', postalCode: '00101',
      billingAddress: 'Alamat invoice', shippingAddress: 'Alamat kirim', customerCategory: 'Apotek',
      email: 'uji@example.test', creditLimit: '1500000', paymentTerm: 'NET 30',
      migrationSourceRow: 3, status: 'Inactive', approvalStatus: 'Pending Approval'
    });
    expect(preview.records[0].approvedBy).toBeUndefined();
    expect(preview.records[0].migrationWarnings).not.toContain('JENIS/SECTOR');
    expect(buildCustomerMigrationPreview(result.rows, preview.records, 'Operator').skipped).toBe(1);
  });

  it.each([
    ['csv', ',', ''],
    ['csv', ';', 'Daftar Pelanggan\r\n'],
    ['tsv', '\t', '']
  ])('maps %s aliases with delimiter %s, preserving formatted identifiers and quoted addresses', async (extension, delimiter, title) => {
    const data = title + [
      ['Kode Pelanggan', 'Nama Pelanggan', 'Alamat', 'Kode Pos', 'HP'].join(delimiter),
      ['00001', 'Customer Uji', '"Jalan A, blok B"', '00123', '0812345678'].join(delimiter)
    ].join('\r\n');
    const result = await readCustomerImportFile(new File([data], `customer.${extension}`));
    if (result.profile !== 'customer-migration') throw new Error('Preview not selected');
    expect(buildCustomerMigrationPreview(result.rows, [], 'Operator').records[0]).toMatchObject({
      code: '00001', postalCode: '00123', phone: '0812345678',
      billingAddress: 'Jalan A, blok B', shippingAddress: 'Jalan A, blok B'
    });
  });

  it('rejects conflicting header targets and reports unrecognized layouts before any record can be imported', async () => {
    await expect(readCustomerImportFile(new File([
      'Kode Pelanggan,Nama Pelanggan,Phone,Telepon\nC-1,Uji,0811,0822'
    ], 'ambiguous.csv'))).rejects.toThrow('Kolom ambigu');
    await expect(readCustomerImportFile(new File(['Kode Barang,Nama Barang\nB-1,Produk'], 'wrong.csv')))
      .rejects.toThrow('Header customer');
  });

  it('shows mapped and unknown columns in the actual preview component without saving before confirmation', async () => {
    const file = new File(['Kode Pelanggan,Nama Pelanggan,Telepon,Catatan\nC-1,Customer Uji,0811,Review'], 'preview.csv');
    const result = await readCustomerImportFile(file);
    if (result.profile !== 'customer-migration') throw new Error('Preview not selected');
    let submitted = false;
    const markup = renderToStaticMarkup(createElement(CustomerMigrationImportView, {
      records: [], actorName: 'Operator', canCreate: true, codeRule: buildDefaultCodeRules()['customer-master'],
      source: { rows: result.rows, mapping: result.mapping, fileName: file.name, size: file.size },
      onImport: () => { submitted = true; }
    }));
    expect(markup).toContain('Telepon → Phone');
    expect(markup).toContain('Kolom tidak diimpor (tidak dikenal): ');
    expect(markup).toContain('Catatan');
    expect(markup).toContain('1 baris dibaca');
    expect(markup).toContain('Konfirmasi Impor ke Master Customer');
    expect(submitted).toBe(false);
    const emptyMarkup = renderToStaticMarkup(createElement(CustomerMigrationImportView, {
      records: [], actorName: 'Operator', canCreate: true, codeRule: buildDefaultCodeRules()['customer-master'],
      source: { rows: [], mapping: result.mapping, fileName: file.name, size: file.size },
      onImport: () => { submitted = true; }
    }));
    expect(emptyMarkup).toContain('Pemetaan kolom otomatis');
    expect(emptyMarkup).not.toContain('Konfirmasi Impor ke Master Customer');
  });

  it('maps extra contact columns in the original migration layout and preserves zero-address cleanup', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('CustomerMaster').addRows([
      ['Judul'], [...headers, 'Telepon', 'PIC', 'Email'],
      [1, 'APT/01', '', 'Customer Uji', '0', '0', '0', '0', 'APT', 'PVT', 'Sales Uji',
        '0812345678', 'PIC Customer', 'uji@example.test']
    ]);
    const result = await readCustomerImportFile(new File([new Uint8Array(await workbook.xlsx.writeBuffer()).buffer], 'migration.xlsx'));
    if (result.profile !== 'customer-migration') throw new Error('Preview not selected');
    expect(result.mapping?.columns).toContainEqual({ source: 'Telepon', target: 'Phone' });
    expect(buildCustomerMigrationPreview(result.rows, [], 'Operator').records[0]).toMatchObject({
      phone: '0812345678', picName: 'PIC Customer', email: 'uji@example.test', assignedSalesPerson: 'Sales Uji',
      province: '', city: '', postalCode: '', billingAddress: '', shippingAddress: ''
    });
  });

  it('combines three differently formatted data sheets, excludes automation sheets, and previews configured codes without consuming sequence', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('Master').addRows([
      ['Customer Code', 'Customer Name'], ['CUST-1', 'Customer Berkode']
    ]);
    workbook.addWorksheet('Kontak Awal').addRows([
      ['Timestamp', 'No', 'Name', 'Email', 'Nomor Handphone', 'Kota Asal', 'Instansi'],
      ['', 100, 'Customer Individu', 'individu@example.test', '08112233', 'Bandung', 'Institusi Uji']
    ]);
    workbook.addWorksheet('Kontak Lanjutan').addRows([
      ['Judul'],
      ['', '', 'No', 'Email Address', 'Nama Lengkap', 'Instansi', 'Alamat email', 'No Handphone'],
      ['', '', 200, 'lain@example.test', ' customer   individu ', 'Institusi Uji', 'INDIVIDU@example.test', '(0811) 2233'],
      ['', '', 201, 'individu@example.test', 'Customer Berbeda', 'Institusi Uji', '', '08112233']
    ]);
    workbook.addWorksheet('NVScriptsProperties').addRows([
      ['autocratN', 'autocratP'], ['synthetic', 'configuration']
    ]);
    workbook.addWorksheet('AutoCrat Jobs').addRows([
      ['Job ID', 'Template ID', 'Data Sheet ID', 'File Name', 'Email To'],
      ['job', 'template', 'sheet', '<<Name>>', '<<Email>>'],
      ['job', 'template', 'sheet', 'Bukan Customer', 'bukan@example.test']
    ]);
    const file = new File([new Uint8Array(await workbook.xlsx.writeBuffer()).buffer], 'multi-sheet.xlsx');
    const parsed = await readCustomerImportFile(file);
    if (parsed.profile !== 'customer-migration') throw new Error('Preview not selected');
    expect(parsed.sheets?.map((sheet) => [sheet.name, sheet.status, sheet.rows])).toEqual([
      ['Master', 'ready', 1], ['Kontak Awal', 'ready', 1], ['Kontak Lanjutan', 'ready', 2],
      ['NVScriptsProperties', 'skipped', 0], ['AutoCrat Jobs', 'skipped', 0]
    ]);
    expect(parsed.sheets?.slice(3).every((sheet) => sheet.message?.includes('Konfigurasi'))).toBe(true);
    const rule: MasterCodeFormatRule = { ...buildDefaultCodeRules()['customer-master'], prefix: 'PERSON', separator: '/',
      includeYear: true, padDigits: 3, nextSequence: 7 };
    const existing = buildCustomerMigrationPreview([row('PERSON/2027/007', {
      'CUSTOMER SYSTEM': 'Customer Lama', email: 'lama@example.test', phone: '099'
    })], [], 'Operator').records;
    const preview = buildCustomerMigrationPreview(parsed.rows, existing, 'Operator', 'skip', '2027-01-02T00:00:00Z', rule);
    expect(preview.total).toBe(4);
    expect(preview.skipped).toBe(1);
    expect(preview.records.map((record) => record.code)).toEqual(['CUST-1', 'PERSON/2027/008', 'PERSON/2027/009']);
    expect(preview.nextSequenceAfter).toBe(10);
    expect(rule.nextSequence).toBe(7);
    expect(preview.records[1]).toMatchObject({
      name: 'Customer Individu', customerCategory: 'End User', customerType: 'Direct / End User',
      customerGroup: 'Institusi Uji', city: 'Bandung', phone: '08112233', email: 'individu@example.test',
      migrationSourceSheet: 'Kontak Awal', migrationSourceRow: 2,
      legacyCustomerCode: '', migrationGeneratedCode: true, status: 'Inactive', approvalStatus: 'Pending Approval'
    });
    expect(preview.records[1].picName).toBeUndefined();
    expect(preview.issues).toContainEqual(expect.objectContaining({
      sheetName: 'Kontak Lanjutan', rowNumber: 3, message: expect.stringContaining('Identitas')
    }));
    if (preview.nextSequenceAfter === undefined) throw new Error('Generated sequence missing');
    const repeat = buildCustomerMigrationPreview(parsed.rows, [...existing, ...preview.records], 'Operator', 'skip',
      '2027-01-02T00:00:00Z', { ...rule, nextSequence: preview.nextSequenceAfter });
    expect(repeat.records).toHaveLength(0);
    expect(repeat.skipped).toBe(4);
    expect(repeat.nextSequenceAfter).toBeUndefined();
    const markup = renderToStaticMarkup(createElement(CustomerMigrationImportView, {
      records: existing, actorName: 'Operator', canCreate: true, codeRule: rule,
      source: { rows: parsed.rows, sheets: parsed.sheets, fileName: file.name, size: file.size },
      onImport: () => { throw new Error('Must not save during preview'); }
    }));
    expect(markup).toContain('Hasil pemeriksaan 5 sheet');
    expect(markup).toContain('Dilewati: Konfigurasi otomatisasi');
    expect(markup).toContain('Nomor Handphone → Phone');
    expect(markup).toContain('Kontak Lanjutan, Baris 3');
    expect(markup).toContain('Rincian kontak dan alamat');
  });

  it.each([
    ['utama@example.test', 'lain@example.test', 'utama@example.test', true],
    ['Bukan email', 'cadangan@example.test', 'cadangan@example.test', true],
    ['', 'cadangan@example.test', 'cadangan@example.test', false],
    ['SAMA@example.test', 'sama@example.test', 'SAMA@example.test', false],
    ['Bukan email', 'Tidak valid', 'Bukan email', true],
    ['', '', '', false]
  ])('resolves approved email columns without mapping invalid email text to an address (%s / %s)', async (primary, secondary, expected, conflict) => {
    const result = await readCustomerImportFile(new File([
      `No,Email Address,Nama Lengkap,Instansi,Alamat email,No Handphone\n12,${secondary},Customer Individu,Institusi Uji,${primary},08112233`
    ], 'contacts.csv'));
    if (result.profile !== 'customer-migration') throw new Error('Preview not selected');
    const preview = buildCustomerMigrationPreview(result.rows, [], 'Operator');
    const record = preview.records[0];
    expect(record.email ?? '').toBe(expected);
    expect(record.migrationEmailPrimary).toBe(primary);
    expect(record.migrationEmailSecondary).toBe(secondary);
    expect(String(record.migrationWarnings).includes('berbeda')).toBe(conflict);
    if (primary === 'Bukan email' && secondary === 'cadangan@example.test') {
      expect(record.migrationWarnings).toContain('Email Address digunakan');
    }
    if (expected === 'Bukan email') expect(record.migrationWarnings).toContain('Format email pada "Email" tidak valid');
    expect(record.billingAddress).toBe('');
    expect(record.shippingAddress).toBe('');
    expect(record.code).not.toBe('12');
    expect(record.status).toBe('Inactive');
  });

  it('deduplicates only the combined individual identity and never generates a code for a blank source code', async () => {
    const result = await readCustomerImportFile(new File([
      'Name,Email,No Handphone,Instansi\nCustomer Uji,uji@example.test,0811,Uji\n customer  uji ,UJI@example.test,(0811),Uji\nCustomer Uji,lain@example.test,0811,Uji\nCustomer Uji,uji@example.test,0822,Uji\n,missing@example.test,0811,Uji\n,,,'
    ], 'identities.csv'));
    if (result.profile !== 'customer-migration') throw new Error('Preview not selected');
    const preview = buildCustomerMigrationPreview(result.rows, [], 'Operator');
    expect(preview.total).toBe(5);
    expect(preview.records).toHaveLength(3);
    expect(preview.skipped).toBe(2);
    expect(() => buildCustomerMigrationPreview(result.rows, [], 'Operator', 'reject')).toThrow('Identitas');
    const legacy = await readCustomerImportFile(new File(['Kode Pelanggan,Nama Pelanggan,Email\n,Customer Uji,uji@example.test'], 'source-code.csv'));
    if (legacy.profile !== 'customer-migration') throw new Error('Preview not selected');
    const rejected = buildCustomerMigrationPreview(legacy.rows, [], 'Operator');
    expect(rejected.records).toHaveLength(0);
    expect(rejected.skipped).toBe(1);
    expect(rejected.nextSequenceAfter).toBeUndefined();
  });

  it('reports unsupported and empty sheets but rejects a recognized sheet with ambiguous targets instead of silently skipping it', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('Kontak').addRows([['Name', 'Email'], ['Customer Uji', 'uji@example.test']]);
    workbook.addWorksheet('Produk').addRows([['Kode Barang', 'Nama Barang'], ['P1', 'Produk Uji']]);
    workbook.addWorksheet('Kosong');
    const result = await readCustomerImportFile(new File([new Uint8Array(await workbook.xlsx.writeBuffer()).buffer], 'sheets.xlsx'));
    if (result.profile !== 'customer-migration') throw new Error('Preview not selected');
    expect(result.rows).toHaveLength(1);
    expect(result.sheets).toContainEqual(expect.objectContaining({ name: 'Produk', status: 'skipped', message: expect.stringContaining('belum dikenali') }));
    expect(result.sheets).toContainEqual(expect.objectContaining({ name: 'Kosong', status: 'skipped', message: 'Sheet kosong.' }));
    const ambiguous = workbook.addWorksheet('Ambigu');
    ambiguous.addRows([['Nama Pelanggan', 'Phone', 'Telepon'], ['Customer Uji', '0811', '0822']]);
    await expect(readCustomerImportFile(new File([new Uint8Array(await workbook.xlsx.writeBuffer()).buffer], 'ambiguous.xlsx'))).rejects.toThrow('Sheet Ambigu: Kolom ambigu');
    const unsupported = new ExcelJS.Workbook();
    unsupported.addWorksheet('Produk').addRow(['Kode Barang', 'Nama Barang']);
    unsupported.addWorksheet('Kosong');
    await expect(readCustomerImportFile(new File([new Uint8Array(await unsupported.xlsx.writeBuffer()).buffer], 'unsupported.xlsx')))
      .rejects.toThrow('Tidak ada data customer yang dikenali. Produk:');
    await expect(readCustomerImportFile(new File([
      'Nama Pelanggan,Email Address,Alamat email,Email\nCustomer Uji,a@example.test,b@example.test,c@example.test'
    ], 'ambiguous-email.csv'))).rejects.toThrow('Kolom ambigu');
  });

  it('preserves malformed phone values for review rather than treating every nonnumeric phone as the same identity', async () => {
    const parsed = await readCustomerImportFile(new File([
      'Name,Email,No Handphone,Instansi\nCustomer Uji,uji@example.test,Tidak tersedia,Uji\nCustomer Uji,uji@example.test,Tidak diketahui,Uji\nCustomer Uji,uji@example.test,,Uji'
    ], 'phones.csv'));
    if (parsed.profile !== 'customer-migration') throw new Error('Preview not selected');
    const preview = buildCustomerMigrationPreview(parsed.rows, [], 'Operator');
    expect(preview.records).toHaveLength(3);
    expect(preview.skipped).toBe(0);
    expect(preview.records.map((record) => record.phone ?? '')).toEqual(['Tidak tersedia', 'Tidak diketahui', '']);
    expect(preview.records[0].migrationWarnings).toContain('Phone berisi format/karakter yang tidak dikenali');
    expect(buildCustomerMigrationPreview(parsed.rows, preview.records, 'Operator').records).toHaveLength(0);
  });

  it('preserves standard templates without a code column and flags unknown classifications and invalid credit amounts', async () => {
    expect(await readCustomerImportFile(new File(['Customer Name,Phone\nCustomer Uji,0811'], 'standard.csv'))).toEqual({
      profile: 'standard', rows: [{ 'Customer Name': 'Customer Uji', Phone: '0811' }]
    });
    const result = await readCustomerImportFile(new File([
      'Kode Pelanggan,Nama Pelanggan,Kategori Pelanggan,Limit Kredit\nC-1,Customer Uji,Asing,"1.500,25"'
    ], 'review.csv'));
    if (result.profile !== 'customer-migration') throw new Error('Preview not selected');
    const record = buildCustomerMigrationPreview(result.rows, [], 'Operator').records[0];
    expect(record.creditLimit).toBe('1.500,25');
    expect(record.migrationWarnings).toContain('bukan angka yang valid');
    expect(record.migrationWarnings).toContain('Customer Category belum dikenali');
    expect(record.status).toBe('Inactive');
  });

  it('detects the confirmed six-column headerless XLS layout without losing the first customer', async () => {
    const workbook = utils.book_new();
    utils.book_append_sheet(workbook, utils.aoa_to_sheet([
      [],
      ['APT/01', 'Customer Satu', 'JL. TAGIHAN 1', 'JL. KIRIM 1', 'Bandung, Jawa Barat', 'Sales Satu'],
      ['APT/02', 'Customer Dua', 'JL. TAGIHAN 2', '', 'Bekasi', 'Sales Dua'],
      ['APT/03', 'Customer Tiga', 'JL. TAGIHAN 3', '', 'Kota, Bagian, Provinsi', 'Sales Tiga']
    ]), 'Report');
    const result = await readCustomerImportFile(new File([write(workbook, { type: 'array', bookType: 'biff8' })], 'reference.xls'));
    if (result.profile !== 'customer-migration') throw new Error('Preview not selected');
    expect(result.rows.map((row) => row.rowNumber)).toEqual([2, 3, 4]);
    expect(result.mapping?.columns).toContainEqual({ source: 'F (tanpa header)', target: 'Assigned Sales Person' });
    const preview = buildCustomerMigrationPreview(result.rows, [], 'Operator');
    expect(preview.records[0]).toMatchObject({
      code: 'APT/01', billingAddress: 'JL. TAGIHAN 1', shippingAddress: 'JL. KIRIM 1',
      city: 'Bandung', province: 'Jawa Barat', assignedSalesPerson: 'Sales Satu', migrationRegionRaw: 'Bandung, Jawa Barat'
    });
    expect(preview.records[0].picName).toBeUndefined();
    expect(preview.records[1]).toMatchObject({ city: 'Bekasi', province: '', shippingAddress: '' });
    expect(preview.records[2]).toMatchObject({ city: 'Kota, Bagian, Provinsi', province: '' });
    expect(preview.records[2].migrationWarnings).toContain('lebih dari dua bagian');
  });

  it.each([false, true])('combines two-level merged headers with identity on the lower row: %s', async (lowerIdentity) => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Data');
    sheet.addRows([
      ['Daftar Pelanggan'],
      [lowerIdentity ? 'Identitas' : 'Kode Pelanggan', lowerIdentity ? '' : 'Nama Pelanggan', 'Kontak', '', 'Alamat', ''],
      [lowerIdentity ? 'Kode Pelanggan' : '', lowerIdentity ? 'Nama Pelanggan' : '', 'Telepon', 'PIC', 'Tagihan', 'Pengiriman'],
      ['C-01', 'Customer Uji', '0811', 'Kontak Uji', 'Alamat invoice', 'Alamat kirim']
    ]);
    if (lowerIdentity) sheet.mergeCells('A2:B2');
    else {
      sheet.mergeCells('A2:A3');
      sheet.mergeCells('B2:B3');
    }
    sheet.mergeCells('C2:D2');
    sheet.mergeCells('E2:F2');
    const result = await readCustomerImportFile(new File([new Uint8Array(await workbook.xlsx.writeBuffer()).buffer], 'grouped.xlsx'));
    if (result.profile !== 'customer-migration') throw new Error('Preview not selected');
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].rowNumber).toBe(4);
    expect(buildCustomerMigrationPreview(result.rows, [], 'Operator').records[0]).toMatchObject({
      code: 'C-01', phone: '0811', picName: 'Kontak Uji', billingAddress: 'Alamat invoice', shippingAddress: 'Alamat kirim'
    });
  });

  it('does not infer arbitrary headerless product tables as customers', async () => {
    await expect(readCustomerImportFile(new File([
      'PRD-1,Produk Satu,10,20,30,Unit\nPRD-2,Produk Dua,10,20,30,Unit\nPRD-3,Produk Tiga,10,20,30,Unit'
    ], 'products.csv'))).rejects.toThrow('pola tabel belum dikenali');
  });

  it.each([
    [9, 5, true], [8, 5, false], [9, 4, false]
  ])('requires sufficient identity and address evidence for headerless rows (%s/%s)', async (identities, addresses, accepted) => {
    const matrix = Array.from({ length: 10 }, (_, index) => [
      index < identities ? `C-${index}` : '', index < identities ? `Customer ${index}` : '',
      index < addresses ? `JL. TAGIHAN ${index}` : '', '', 'Bandung', 'Sales'
    ]);
    const data = matrix.map((row) => row.join(',')).join('\n');
    const imported = readCustomerImportFile(new File([data], 'headerless.csv'));
    if (accepted) expect((await imported).profile).toBe('customer-migration');
    else await expect(imported).rejects.toThrow('pola tabel belum dikenali');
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

  it('fills only empty business fields, preserves identity/approval and is idempotent after applying updates', () => {
    const existing = buildCustomerMigrationPreview([row('APT/0001')], [], 'Creator').records;
    Object.assign(existing[0], { code: 'CUST-0001', legacyCustomerCode: 'APT/0001', status: 'Active',
      approvalStatus: 'Approved', approvedBy: 'Approver', approvedAt: '2026-12-01', city: '0',
      postalCode: null, creditLimit: 0, assignedSalesPerson: 'blm transaksi' });
    const before = structuredClone(existing);
    const rows = [row(' apt/0001 ', { 'CUSTOMER SYSTEM': ' customer   uji ', ALAMAT: 'Jalan Uji',
      'KOTA/KABUPATEN': 'Bandung', PROPINSI: 'Jawa Timur', 'KODE POS': '00123', creditLimit: '500000',
      phone: '08123456789', email: 'uji@example.test' })];
    const preview = buildCustomerMigrationPreview(rows, existing, 'Editor', 'fill-empty', '2027-01-02T00:00:00Z');
    expect(preview.records).toHaveLength(0);
    expect(preview.updates).toHaveLength(1);
    expect(existing).toEqual(before);
    const persisted = JSON.parse(JSON.stringify(applyCustomerMigrationPreview(preview, existing)));
    expect(persisted).toHaveLength(1);
    expect(persisted[0]).toMatchObject({ id: existing[0].id, code: 'CUST-0001', name: 'Customer Uji',
      createdBy: 'Creator', createdAt: existing[0].createdAt, status: 'Active', approvalStatus: 'Approved',
      approvedBy: 'Approver', approvedAt: '2026-12-01', modifiedBy: 'Editor', modifiedAt: '2027-01-02T00:00:00Z',
      city: 'Bandung', postalCode: '00123', billingAddress: 'Jalan Uji', shippingAddress: 'Jalan Uji',
      province: 'Jawa Barat', creditLimit: 0, assignedSalesPerson: 'blm transaksi',
      phone: '08123456789', email: 'uji@example.test' });
    expect(preview.updates[0].changes).toContainEqual({ field: 'city', label: 'City', oldValue: '0', newValue: 'Bandung' });
    expect(preview.issues.some((issue) => issue.message.includes('nilai terisi dipertahankan'))).toBe(true);
    const repeat = buildCustomerMigrationPreview(rows, persisted, 'Editor', 'fill-empty');
    expect(repeat.records).toHaveLength(0);
    expect(repeat.updates).toHaveLength(0);
    expect(repeat.skipped).toBe(1);
    expect(repeat.nextSequenceAfter).toBeUndefined();
  });

  it('refuses conflicting names, ambiguous codes and invalid source values without fuzzy name matching', () => {
    const existing = buildCustomerMigrationPreview([row('APT/0001'), row('APT/0002')], [], 'Creator').records;
    const conflict = buildCustomerMigrationPreview([row('APT/0001', { 'CUSTOMER SYSTEM': 'Customer Berbeda', ALAMAT: 'Alamat Baru' })],
      existing, 'Editor', 'fill-empty');
    expect(conflict.updates).toHaveLength(0);
    expect(conflict.skipped).toBe(1);
    expect(conflict.issues[0].message).toContain('nama berbeda');
    const ambiguous = buildCustomerMigrationPreview([row('APT/0001', { ALAMAT: 'Alamat Baru' })],
      [existing[0], { ...existing[1], legacyCustomerCode: 'APT/0001' }], 'Editor', 'fill-empty');
    expect(ambiguous.updates).toHaveLength(0);
    expect(ambiguous.issues[0].message).toContain('beberapa customer');
    const invalid = buildCustomerMigrationPreview([row('APT/0001', { phone: '??', email: 'bukan-email',
      creditLimit: 'abc', paymentTerm: 'UNKNOWN' })], existing, 'Editor', 'fill-empty');
    expect(invalid.updates).toHaveLength(0);
    expect(invalid.issues[0].message).toContain('tidak valid');
    expect(buildCustomerMigrationPreview([row('APT/0001', { creditLimit: '-100' })],
      existing, 'Editor', 'fill-empty').updates).toHaveLength(0);
    const differentCode = buildCustomerMigrationPreview([row('APT-0001')], existing, 'Editor', 'fill-empty');
    expect(differentCode.records).toHaveLength(1);
    expect(differentCode.updates).toHaveLength(0);
  });

  it('combines complementary duplicate rows in one batch and accumulates changes across sheets', () => {
    const rows = [row('APT/0001', { 'KODE POS': '' }), row('APT/0001', { ALAMAT: 'Alamat Baru' }, 4),
      row('APT/0001', { phone: '08123456789' }, 5)];
    rows[1].sheetName = 'Alamat';
    const created = buildCustomerMigrationPreview(rows, [], 'Operator', 'fill-empty');
    expect(created.records).toHaveLength(1);
    expect(created.records[0]).toMatchObject({ billingAddress: 'Alamat Baru', postalCode: '00123', phone: '08123456789' });
    expect(created.updates).toHaveLength(0);
    expect(created.skipped).toBe(0);
    expect(created.issues.some((issue) => issue.sheetName === 'Alamat' && issue.message.includes('dilengkapi'))).toBe(true);
    const existing = buildCustomerMigrationPreview([rows[0]], [], 'Creator').records;
    const updated = buildCustomerMigrationPreview(rows.slice(1), existing, 'Editor', 'fill-empty');
    expect(updated.updates).toHaveLength(1);
    expect(updated.updates[0].changes.map((change) => change.field)).toEqual(['postalCode', 'billingAddress', 'shippingAddress', 'phone']);
  });

  it('enriches a migration XLSX from a six-column legacy XLS and previews update-only imports with edit permission', async () => {
    const draft = new ExcelJS.Workbook();
    draft.addWorksheet('CustomerMaster').addRows([['Judul'], headers,
      [1, 'APT/0001', 'kodepos-000n', 'Customer Uji', '0', '', '0', '', 'APT', 'PVT', '']]);
    const first = await readCustomerImportFile(new File([new Uint8Array(await draft.xlsx.writeBuffer())], 'draft.xlsx'));
    if (first.profile !== 'customer-migration') throw new Error('Expected migration');
    const existing = buildCustomerMigrationPreview(first.rows, [], 'Creator').records;
    const legacy = utils.book_new();
    utils.book_append_sheet(legacy, utils.aoa_to_sheet([
      ['APT/0001', 'Customer Uji', 'Jalan Tagihan', 'Jalan Kirim', 'BANDUNG, JAWA BARAT', 'SALES A'],
      ['APT/0002', 'Customer Dua', 'Jalan Dua', '', 'BANDUNG, JAWA BARAT', 'SALES B'],
      ['APT/0003', 'Customer Tiga', 'Jalan Tiga', '', 'BANDUNG, JAWA BARAT', 'SALES C']
    ]), 'Report');
    const source = await readCustomerImportFile(new File([write(legacy, { type: 'array', bookType: 'biff8' })], 'legacy.xls'));
    if (source.profile !== 'customer-migration') throw new Error('Expected migration');
    const preview = buildCustomerMigrationPreview(source.rows, existing, 'Editor', 'fill-empty');
    expect(preview.records).toHaveLength(2);
    expect(preview.updates[0].record).toMatchObject({ id: existing[0].id, billingAddress: 'Jalan Tagihan',
      shippingAddress: 'Jalan Kirim', city: 'BANDUNG', province: 'JAWA BARAT', assignedSalesPerson: 'SALES A' });
    const props = { records: existing, actorName: 'Editor', canCreate: true,
      codeRule: buildDefaultCodeRules()['customer-master'],
      source: { rows: source.rows.slice(0, 1), fileName: 'legacy.xls', size: 100 }, onImport: () => { throw new Error('No save before confirmation'); } };
    const allowed = renderToStaticMarkup(createElement(CustomerMigrationImportView, { ...props, canUpdate: true }));
    expect(allowed).toContain('1 customer diperbarui');
    expect(allowed).toContain('Jalan Tagihan');
    expect(allowed).not.toMatch(/<button[^>]*\sdisabled=""/);
    const denied = renderToStaticMarkup(createElement(CustomerMigrationImportView, { ...props, canUpdate: false }));
    expect(denied).toContain('Izin edit diperlukan');
    expect(denied).toMatch(/<button[^>]*\sdisabled=""/);
    const persisted = applyCustomerMigrationPreview(preview, existing);
    expect(persisted).toHaveLength(3);
    expect(buildCustomerMigrationPreview(source.rows, persisted, 'Editor', 'fill-empty').updates).toHaveLength(0);
  });

  it.each(['csv', 'xlsx'])('allows explicit enrichment of a standard %s template without changing automatic import behavior', async (extension) => {
    const matrix = [['Customer Code', 'Customer Name', 'Phone'], ['APT/0001', 'Customer Uji', '08123456789']];
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('Customer').addRows(matrix);
    const file = new File([extension === 'csv' ? matrix.map((cells) => cells.join(',')).join('\n')
      : new Uint8Array(await workbook.xlsx.writeBuffer())], `standard.${extension}`);
    expect((await readCustomerImportFile(file)).profile).toBe('standard');
    const source = await readCustomerImportFile(file, undefined, 'preview');
    if (source.profile !== 'customer-migration') throw new Error('Expected explicit preview');
    const existing = buildCustomerMigrationPreview([row('APT/0001')], [], 'Creator').records;
    const preview = buildCustomerMigrationPreview(source.rows, existing, 'Editor', 'fill-empty');
    expect(preview.records).toHaveLength(0);
    expect(preview.updates).toHaveLength(1);
    expect(preview.updates[0].record.phone).toBe('08123456789');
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
