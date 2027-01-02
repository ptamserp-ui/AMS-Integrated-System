import { useMemo, useState } from 'react';
import type { GenericMasterRecord, MasterCodeFormatRule } from '../../../types/masterDatabase';
import {
  applyCustomerMigrationPreview,
  buildCustomerMigrationPreview,
  readCustomerImportFile,
  type CustomerColumnMapping,
  type CustomerImportSheet,
  type CustomerMigrationRow,
  type CustomerDuplicatePolicy,
  type CustomerMigrationPreview
} from '../../../utils/customerMigrationImport';
import { SPREADSHEET_FILE_ACCEPT, EXCEL_FORMAT_LABEL } from '../../../utils/spreadsheetImport';
import ExcelImportProgress, { type ExcelImportProgressState } from './ExcelImportProgress';

interface Props {
  records: GenericMasterRecord[];
  actorName: string;
  canCreate: boolean;
  canUpdate?: boolean;
  codeRule: MasterCodeFormatRule;
  source?: { rows: CustomerMigrationRow[]; fileName: string; size: number; mapping?: CustomerColumnMapping; sheets?: CustomerImportSheet[] } | null;
  onProgress?: (progress: ExcelImportProgressState) => void;
  onImport: (records: GenericMasterRecord[], fileName: string, count: number, nextSequenceAfter?: number,
    updates?: CustomerMigrationPreview['updates']) => void | Promise<void>;
}

export default function CustomerMigrationImportView({ records, actorName, canCreate, canUpdate = false, codeRule, source, onProgress, onImport }: Props) {
  const [rows, setRows] = useState<CustomerMigrationRow[]>(source?.rows ?? []);
  const [fileName, setFileName] = useState(source?.fileName ?? '');
  const [mapping, setMapping] = useState<CustomerColumnMapping | undefined>(source?.mapping);
  const [sheets, setSheets] = useState<CustomerImportSheet[] | undefined>(source?.sheets);
  const [policy, setPolicy] = useState<CustomerDuplicatePolicy>('fill-empty');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<ExcelImportProgressState | null>(source
    ? { fileName: source.fileName, phase: 'preview', loaded: source.size, total: source.size } : null);
  const updateProgress = (next: ExcelImportProgressState) => {
    setProgress(next);
    onProgress?.(next);
  };
  const preview = useMemo(() => {
    if (!rows.length) return null;
    try {
      return { result: buildCustomerMigrationPreview(rows, records, actorName, policy, new Date().toISOString(), codeRule), error: '' };
    } catch (cause) {
      return { result: null, error: cause instanceof Error ? cause.message : 'Pratinjau migrasi gagal.' };
    }
  }, [rows, records, actorName, policy, codeRule]);

  return (
    <div className="space-y-3 text-xs">
      <ExcelImportProgress progress={progress} />
      {source && <p role="status" className="rounded border border-blue-200 bg-blue-50 p-3 text-blue-900">
        {sheets ? 'Seluruh sheet workbook diperiksa.' : mapping ? 'Kolom customer dipetakan otomatis.' : 'Format CustomerMaster terdeteksi otomatis.'} Periksa pemetaan dan pratinjau sebelum konfirmasi.
      </p>}
      {sheets && <div className="space-y-2 rounded border p-3">
        <p className="font-semibold">Hasil pemeriksaan {sheets.length} sheet</p>
        {sheets.map((sheet) => <details key={sheet.name}>
          <summary>{sheet.name} — {sheet.status === 'ready' ? `${sheet.rows} baris dibaca` : `Dilewati: ${sheet.message}`}</summary>
          {sheet.mapping && <>
            <ul>{sheet.mapping.columns.map((column) => <li key={column.source}>{column.source} → {column.target}</li>)}</ul>
            {sheet.mapping.unmapped.length > 0 && <p className="text-amber-900">Kolom tidak diimpor: {sheet.mapping.unmapped.join(', ')}.</p>}
          </>}
        </details>)}
      </div>}
      {mapping && <div className="rounded border border-blue-200 bg-blue-50 p-3 text-blue-900">
        <p className="font-semibold">Pemetaan kolom otomatis</p>
        <ul className="mt-1">{mapping.columns.map((column) => <li key={column.source}>{column.source} → {column.target}</li>)}</ul>
        {mapping.unmapped.length > 0 && <p role="alert" className="mt-2 text-amber-900">
          Kolom tidak diimpor (tidak dikenal): {mapping.unmapped.join(', ')}. Sesuaikan nama kolom jika data ini diperlukan.
        </p>}
      </div>}
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
        <p className="font-semibold">{mapping || sheets ? 'Impor customer dengan pemetaan otomatis' : 'Profil CustomerMigrasiDraft — sheet CustomerMaster'}</p>
        <p>Format: {EXCEL_FORMAT_LABEL}, .csv, .tsv, .txt. Maksimal 10 MB; macro tidak dijalankan.</p>
        {mapping || sheets ? <p>Nama kolom dikenal dinormalisasi tanpa membedakan kapital, spasi, garis bawah, atau tanda baca.
          Header dua tingkat dan pola enam kolom tanpa header yang telah dikonfirmasi dideteksi otomatis.
          Alamat tagihan/pengiriman dan PIC customer/sales tidak digabung; periksa hasil di bawah.
          Field yang belum lengkap atau nilainya ambigu tetap membutuhkan review, bukan diisi dengan tebakan.</p>
          : <p>KODE → Customer Code; CUSTOMER SYSTEM → Customer Name; ALAMAT → Billing/Shipping Address;
          KOTA/KABUPATEN → City; PROPINSI → Province; KODE POS → Postal Code;
          JENIS → Category; SECTOR → Group; SALES 2026/PIC → Assigned Sales Person.</p>}
        <p className="mt-2">KODE BARU hanya disimpan sebagai referensi, bukan kode customer.
          Customer baru Inactive / Pending Approval; pembaruan mempertahankan ID, kode, status dan persetujuan lama. Telepon, PIC customer, pajak, termin,
          limit kredit, dan wilayah yang kosong harus dilengkapi melalui Edit sebelum aktivasi/persetujuan.
          JENIS/SECTOR asli dipertahankan; kategori atau nilai yang belum dikenal dilaporkan untuk ditinjau.</p>
        <p className="mt-2">Seluruh sheet data customer diproses; sheet kosong, konfigurasi, atau pola tidak dikenal dilaporkan sebagai dilewati.
          Jika kolom kode tidak ada, kode diterbitkan sesuai aturan {codeRule.prefix}; nomor registrasi bukan kode customer.
          Pada tabel kontak, Nama/Nama Lengkap adalah customer individu dan Instansi adalah grup/afiliasi.
          Alamat email valid diprioritaskan, lalu Email Address; perbedaan dilaporkan.
          Baris berkode otomatis dengan kombinasi nama, email, dan telepon yang sama dilewati, termasuk antar-sheet dan impor ulang.
          Pratinjau tidak menyimpan data atau mengubah urutan kode.</p>
      </div>
      {preview?.result && preview.result.updates.length > 0 && <details open>
        <summary>{preview.result.updates.length} customer lama dilengkapi · {preview.result.updates.reduce((count, update) => count + update.changes.length, 0)} kolom</summary>
        <ul className="max-h-60 overflow-auto rounded border p-2">{preview.result.updates.map(({ record, changes }) => (
          <li key={record.id}>{record.code} — {record.name}
            <ul>{changes.map((change) => <li key={change.field}>{change.label}: {change.oldValue || '(kosong)'} → {change.newValue}</li>)}</ul>
          </li>
        ))}</ul>
      </details>}
      {(mapping || sheets) && preview?.result && <details>
        <summary>Rincian kontak dan alamat hasil pemetaan (maksimal 50 baris)</summary>
        <div className="max-h-60 overflow-auto rounded border">
          <table className="w-full text-left">
            <thead><tr>{['Kode', 'PIC Customer', 'Telepon', 'Email Terpilih', 'Alamat email (sumber)', 'Email Address (sumber)', 'Alamat Tagihan', 'Alamat Pengiriman', 'Provinsi', 'Kode Pos', 'Sales', 'Limit Kredit'].map((title) => <th key={title} className="p-2">{title}</th>)}</tr></thead>
            <tbody>{preview.result.records.slice(0, 50).map((record) => <tr key={record.id}>
              {['code', 'picName', 'phone', 'email', 'migrationEmailPrimary', 'migrationEmailSecondary', 'billingAddress', 'shippingAddress', 'province', 'postalCode', 'assignedSalesPerson', 'creditLimit'].map((field) => <td key={field} className="p-2">{String(record[field] ?? '')}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </details>}
      <label className="block">
        Penanganan kode / identitas duplikat
        <select className="ml-2 rounded border p-2" value={policy}
          disabled={loading}
          onChange={(event) => setPolicy(event.target.value === 'reject' ? 'reject' : event.target.value === 'skip' ? 'skip' : 'fill-empty')}>
          <option value="fill-empty">Lengkapi kolom kosong otomatis (kode dan nama sama)</option>
          <option value="skip">Lewati duplikat (pertahankan data lama/baris pertama)</option>
          <option value="reject">Tolak seluruh impor jika ada duplikat</option>
        </select>
      </label>
      <p>Kode (termasuk kode legacy) dan nama dicocokkan tanpa membedakan kapital/spasi. Nama saja tidak cukup.
        Kode ambigu atau nama berbeda dilewati dan dilaporkan. Nilai terisi tidak ditimpa;
        0 hanya dianggap kosong untuk alamat/wilayah/kode pos, bukan limit kredit. “blm transaksi” tetap dipertahankan.
        Pembaruan memerlukan izin edit; customer tanpa kecocokan dibuat sebagai draf baru.</p>
      <input type="file" accept={SPREADSHEET_FILE_ACCEPT} disabled={loading || !canCreate} onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        setRows([]);
        setMapping(undefined);
        setSheets(undefined);
        setError('');
        if (!file) return;
        let fileProgress = { fileName: file.name, loaded: 0, total: file.size };
        updateProgress({ ...fileProgress, phase: 'reading' });
        setFileName(file.name);
        setLoading(true);
        try {
          const parsed = await readCustomerImportFile(file, (next) => {
            fileProgress = { fileName: next.fileName, loaded: next.loaded, total: next.total };
            updateProgress(next);
          }, 'preview');
          if (parsed.profile === 'standard') throw new Error('Template standar terdeteksi. Pilih profil Deteksi otomatis / Template standar untuk mengimpor file ini.');
          setRows(parsed.rows);
          setMapping(parsed.mapping);
          setSheets(parsed.sheets);
          updateProgress({ ...fileProgress, phase: 'preview', loaded: file.size });
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : 'File Excel gagal dibaca.';
          setError(message);
          updateProgress({ ...fileProgress, phase: 'error', message });
        } finally {
          setLoading(false);
        }
      }} />
      {loading && <p role="status">Membaca file Excel…</p>}
      {(error || preview?.error) && <p role="alert" className="text-red-700">{error || preview?.error}</p>}
      {preview?.result && (
        <>
          <p className="font-semibold">{preview.result.total} baris dibaca · {preview.result.records.length} customer baru · {preview.result.updates.length} customer diperbarui · {preview.result.skipped} dilewati</p>
          <div className="max-h-60 overflow-auto rounded border">
            <table className="w-full text-left">
              <thead><tr>{['Sheet', 'Baris', 'Kode', 'Customer', 'Kategori', 'Kota'].map((title) => <th key={title} className="p-2">{title}</th>)}</tr></thead>
              <tbody>{preview.result.records.slice(0, 50).map((record) => (
                <tr key={record.id}><td className="p-2">{String(record.migrationSourceSheet ?? '')}</td><td className="p-2">{String(record.migrationSourceRow)}</td><td className="p-2">{record.code}</td>
                  <td className="p-2">{record.name}</td><td className="p-2">{String(record.customerCategory)}</td><td className="p-2">{String(record.city)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p>Pratinjau customer baru menampilkan maksimal 50 baris; konfirmasi mengajukan customer baru dan seluruh pembaruan yang dirinci di atas.</p>
          {preview.result.updates.length > 0 && !canUpdate && <p role="alert" className="text-red-700">Izin edit diperlukan untuk melengkapi customer lama. Pilih Lewati duplikat untuk mengimpor hanya customer baru.</p>}
          <details><summary>{preview.result.issues.length} baris membutuhkan perhatian (lihat semua)</summary>
            <ul className="max-h-60 overflow-auto space-y-1">{preview.result.issues.map((issue, index) => (
              <li key={index}>{issue.sheetName && `${issue.sheetName}, `}Baris {issue.rowNumber} — {issue.code}: {issue.message}</li>
            ))}</ul>
          </details>
          <button type="button" disabled={!canCreate || loading || (!preview.result.records.length && !preview.result.updates.length)
            || (preview.result.updates.length > 0 && !canUpdate)}
            className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
            onClick={async () => {
              setLoading(true);
              setError('');
              try {
                updateProgress({ fileName, loaded: progress?.loaded ?? 0, total: progress?.total ?? 0, phase: 'submitting' });
                await new Promise<void>((resolve) => setTimeout(resolve, 0));
                const current = buildCustomerMigrationPreview(rows, records, actorName, policy, new Date().toISOString(), codeRule);
                if (!current.records.length && !current.updates.length) throw new Error('Tidak ada customer baru atau kolom kosong yang dapat dilengkapi.');
                if (current.updates.length && !canUpdate) throw new Error('Izin edit diperlukan untuk melengkapi customer lama.');
                await onImport(applyCustomerMigrationPreview(current, records), fileName, current.records.length, current.nextSequenceAfter, current.updates);
                updateProgress({ fileName, loaded: progress?.loaded ?? 0, total: progress?.total ?? 0,
                  phase: 'queued', message: `${current.records.length} customer baru dan ${current.updates.length} pembaruan diajukan; ${current.skipped} baris dilewati. Ini bukan konfirmasi tersimpan di server.` });
              } catch (cause) {
                const message = cause instanceof Error ? cause.message : 'Penyimpanan migrasi gagal.';
                setError(message);
                updateProgress({ fileName, loaded: progress?.loaded ?? 0, total: progress?.total ?? 0, phase: 'error', message });
              } finally {
                setLoading(false);
              }
            }}>Konfirmasi Impor ke Master Customer</button>
        </>
      )}
    </div>
  );
}
