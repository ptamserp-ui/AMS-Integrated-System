import { parseImportedSpreadsheetText } from './masterDatabase';
import type { WorkBook } from 'xlsx';

export const EXCEL_FILE_ACCEPT = '.xls,.xlsx,.xlsm,.xlsb,.xlt,.xltx,.xltm,.xml';
export const SPREADSHEET_FILE_ACCEPT = `${EXCEL_FILE_ACCEPT},.csv,.tsv,.txt`;
export const EXCEL_FORMAT_LABEL = '.xls, .xlsx, .xlsm, .xlsb, .xlt, .xltx, .xltm, .xml';

export interface SpreadsheetReadProgress {
  fileName: string;
  phase: 'reading' | 'parsing';
  loaded: number;
  total: number;
}

export async function readSpreadsheetFileBuffer(
  file: File,
  onProgress?: (progress: SpreadsheetReadProgress) => void
): Promise<ArrayBuffer> {
  onProgress?.({ fileName: file.name, phase: 'reading', loaded: 0, total: file.size });
  const data = !onProgress || typeof FileReader === 'undefined' ? await file.arrayBuffer()
    : await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onprogress = (event) => onProgress({
        fileName: file.name, phase: 'reading', loaded: event.loaded, total: event.total || file.size
      });
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) resolve(reader.result);
        else reject(new Error('Hasil pembacaan file Excel tidak valid.'));
      };
      reader.onerror = () => reject(reader.error ?? new Error('File Excel gagal dibaca.'));
      reader.onabort = () => reject(new Error('Pembacaan file Excel dibatalkan.'));
      reader.readAsArrayBuffer(file);
    });
  onProgress?.({ fileName: file.name, phase: 'parsing', loaded: file.size, total: file.size });
  if (onProgress) await new Promise<void>((resolve) => setTimeout(resolve, 0));
  return data;
}

export function validateSpreadsheetFile(file: Pick<File, 'name' | 'size'>, excelOnly = false): void {
  const extension = `.${file.name.split('.').pop()?.toLowerCase()}`;
  const accepted = excelOnly ? EXCEL_FILE_ACCEPT : SPREADSHEET_FILE_ACCEPT;
  if (!accepted.split(',').includes(extension)) {
    throw new Error(`Format file tidak didukung. Gunakan ${excelOnly ? EXCEL_FORMAT_LABEL : `${EXCEL_FORMAT_LABEL}, .csv, .tsv, .txt`}.`);
  }
  if (file.size > 10 * 1024 * 1024) throw new Error('Ukuran file maksimal 10 MB.');
}

export async function readExcelWorkbook(data: ArrayBuffer): Promise<WorkBook> {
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
  const { read, set_cptable } = await import('xlsx');
  if (isCompound || isBiff) set_cptable(await import('xlsx/dist/cpexcel.full.mjs'));
  return read(data, { type: 'array', cellText: true });
}

export async function readWorkbookWorksheetRows(workbook: WorkBook, sheetName?: string): Promise<string[][]> {
  const name = sheetName ?? workbook.SheetNames[0];
  const sheet = name ? workbook.Sheets[name] : undefined;
  if (!sheet) throw new Error(sheetName ? `Sheet ${sheetName} tidak ditemukan.` : 'Workbook tidak memiliki sheet.');
  const { utils } = await import('xlsx');
  return utils.sheet_to_json<string[]>(sheet, {
    header: 1, raw: false, defval: '', blankrows: true, range: 0
  });
}

export async function readExcelWorksheet(data: ArrayBuffer, sheetName?: string): Promise<string[][]> {
  return readWorkbookWorksheetRows(await readExcelWorkbook(data), sheetName);
}

export async function readImportedSpreadsheetFile(
  file: File,
  onProgress?: (progress: SpreadsheetReadProgress) => void
): Promise<Array<Record<string, string>>> {
  validateSpreadsheetFile(file);
  const data = await readSpreadsheetFileBuffer(file, onProgress);
  if (/\.(csv|tsv|txt)$/i.test(file.name)) return parseImportedSpreadsheetText(new TextDecoder().decode(data));
  return spreadsheetRowsToRecords(await readExcelWorksheet(data));
}

export function spreadsheetRowsToRecords(rows: string[][]): Array<Record<string, string>> {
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
