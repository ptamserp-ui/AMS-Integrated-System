import { parseImportedSpreadsheetText } from './masterDatabase';

export const EXCEL_FILE_ACCEPT = '.xls,.xlsx,.xlsm,.xlsb,.xlt,.xltx,.xltm,.xml';
export const SPREADSHEET_FILE_ACCEPT = `${EXCEL_FILE_ACCEPT},.csv,.tsv,.txt`;
export const EXCEL_FORMAT_LABEL = '.xls, .xlsx, .xlsm, .xlsb, .xlt, .xltx, .xltm, .xml';

export function validateSpreadsheetFile(file: Pick<File, 'name' | 'size'>, excelOnly = false): void {
  const extension = `.${file.name.split('.').pop()?.toLowerCase()}`;
  const accepted = excelOnly ? EXCEL_FILE_ACCEPT : SPREADSHEET_FILE_ACCEPT;
  if (!accepted.split(',').includes(extension)) {
    throw new Error(`Format file tidak didukung. Gunakan ${excelOnly ? EXCEL_FORMAT_LABEL : `${EXCEL_FORMAT_LABEL}, .csv, .tsv, .txt`}.`);
  }
  if (file.size > 10 * 1024 * 1024) throw new Error('Ukuran file maksimal 10 MB.');
}

export async function readExcelWorksheet(data: ArrayBuffer, sheetName?: string): Promise<string[][]> {
  const bytes = new Uint8Array(data);
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  const isCompound = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((value, index) => bytes[index] === value);
  const isBiff = bytes[0] === 0x09 && [0x00, 0x02, 0x04, 0x08].includes(bytes[1]);
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
    : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  const prefix = new TextDecoder(encoding).decode(bytes.subarray(0, 512)).trimStart();
  const isXmlOrHtml = /^<(?:\?xml|(?:\w+:)?Workbook\b|html\b|table\b|!doctype\s+html\b)/i.test(prefix);
  // SheetJS otherwise treats arbitrary text or zero-filled data as a CSV workbook.
  if (!isZip && !isCompound && !isBiff && !isXmlOrHtml) throw new Error('File bukan workbook Excel yang valid atau file rusak.');
  const { read, utils, set_cptable } = await import('xlsx');
  if (isCompound || isBiff) set_cptable(await import('xlsx/dist/cpexcel.full.mjs'));
  const workbook = read(data, { type: 'array', cellText: true });
  const name = sheetName ?? workbook.SheetNames[0];
  const sheet = name ? workbook.Sheets[name] : undefined;
  if (!sheet) throw new Error(sheetName ? `Sheet ${sheetName} tidak ditemukan.` : 'Workbook tidak memiliki sheet.');
  return utils.sheet_to_json<string[]>(sheet, {
    header: 1, raw: false, defval: '', blankrows: true, range: 0
  });
}

export async function readImportedSpreadsheetFile(file: File): Promise<Array<Record<string, string>>> {
  validateSpreadsheetFile(file);
  if (/\.(csv|tsv|txt)$/i.test(file.name)) return parseImportedSpreadsheetText(await file.text());
  const rows = await readExcelWorksheet(await file.arrayBuffer());
  const headerIndex = rows.findIndex((row) => row.some((cell) => cell.trim()));
  if (headerIndex < 0) return [];
  const headers = rows[headerIndex].map((cell) => cell.trim());
  return rows.slice(headerIndex + 1).map((row) => {
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      if (header) record[header] = (row[index] ?? '').trim();
    });
    return record;
  }).filter((record) => Object.values(record).some(Boolean));
}
