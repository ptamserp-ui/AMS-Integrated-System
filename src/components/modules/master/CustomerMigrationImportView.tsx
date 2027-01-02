import { useMemo, useState } from 'react';
import type { GenericMasterRecord } from '../../../types/masterDatabase';
import {
  buildCustomerMigrationPreview,
  readCustomerMigrationWorkbook,
  type CustomerMigrationRow
} from '../../../utils/customerMigrationImport';
import { EXCEL_FILE_ACCEPT, EXCEL_FORMAT_LABEL, validateSpreadsheetFile } from '../../../utils/spreadsheetImport';

interface Props {
  records: GenericMasterRecord[];
  actorName: string;
  canCreate: boolean;
  onImport: (records: GenericMasterRecord[], fileName: string, count: number) => void;
}

export default function CustomerMigrationImportView({ records, actorName, canCreate, onImport }: Props) {
  const [rows, setRows] = useState<CustomerMigrationRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [policy, setPolicy] = useState<'skip' | 'reject'>('skip');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const preview = useMemo(() => {
    if (!rows.length) return null;
    try {
      return { result: buildCustomerMigrationPreview(rows, records, actorName, policy), error: '' };
    } catch (cause) {
      return { result: null, error: cause instanceof Error ? cause.message : 'Pratinjau migrasi gagal.' };
    }
  }, [rows, records, actorName, policy]);

  return (
    <div className="space-y-3 text-xs">
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
        <p className="font-semibold">Profil CustomerMigrasiDraft — sheet CustomerMaster</p>
        <p>Format Excel: {EXCEL_FORMAT_LABEL}. Maksimal 10 MB; macro tidak dijalankan.</p>
        <p>KODE → Customer Code; CUSTOMER SYSTEM → Customer Name; ALAMAT → Billing/Shipping Address;
          KOTA/KABUPATEN → City; PROPINSI → Province; KODE POS → Postal Code;
          JENIS → Category; SECTOR → Group; SALES 2026/PIC → Assigned Sales Person.</p>
        <p className="mt-2">KODE BARU hanya disimpan sebagai referensi, bukan kode customer.
          Semua hasil migrasi Inactive / Pending Approval. Telepon, PIC customer, pajak, termin,
          limit kredit, dan wilayah yang kosong harus dilengkapi melalui Edit sebelum aktivasi/persetujuan.
          JENIS/SECTOR asli dipertahankan; kategori yang tidak dikenal dibiarkan kosong untuk ditinjau.</p>
      </div>
      <label className="block">
        Penanganan kode duplikat
        <select className="ml-2 rounded border p-2" value={policy}
          onChange={(event) => setPolicy(event.target.value === 'reject' ? 'reject' : 'skip')}>
          <option value="skip">Lewati duplikat (pertahankan data lama/baris pertama)</option>
          <option value="reject">Tolak seluruh impor jika ada duplikat</option>
        </select>
      </label>
      <input type="file" accept={EXCEL_FILE_ACCEPT} disabled={loading || !canCreate} onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        setRows([]);
        setError('');
        if (!file) return;
        setLoading(true);
        try {
          validateSpreadsheetFile(file, true);
          const parsed = await readCustomerMigrationWorkbook(await file.arrayBuffer());
          setRows(parsed);
          setFileName(file.name);
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'File Excel gagal dibaca.');
        } finally {
          setLoading(false);
        }
      }} />
      {loading && <p role="status">Membaca file Excel…</p>}
      {(error || preview?.error) && <p role="alert" className="text-red-700">{error || preview?.error}</p>}
      {preview?.result && (
        <>
          <p className="font-semibold">{preview.result.total} baris dibaca · {preview.result.records.length} siap dimigrasi · {preview.result.skipped} dilewati</p>
          <div className="max-h-60 overflow-auto rounded border">
            <table className="w-full text-left">
              <thead><tr>{['Baris', 'Kode', 'Customer', 'Kategori', 'Kota'].map((title) => <th key={title} className="p-2">{title}</th>)}</tr></thead>
              <tbody>{preview.result.records.slice(0, 50).map((record) => (
                <tr key={record.id}><td className="p-2">{String(record.migrationSourceRow)}</td><td className="p-2">{record.code}</td>
                  <td className="p-2">{record.name}</td><td className="p-2">{String(record.customerCategory)}</td><td className="p-2">{String(record.city)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p>Pratinjau menampilkan maksimal 50 baris; konfirmasi menyimpan seluruh baris valid.</p>
          <details><summary>{preview.result.issues.length} baris membutuhkan perhatian (lihat semua)</summary>
            <ul className="max-h-60 overflow-auto space-y-1">{preview.result.issues.map((issue, index) => (
              <li key={index}>Baris {issue.rowNumber} — {issue.code}: {issue.message}</li>
            ))}</ul>
          </details>
          <button type="button" disabled={!canCreate || loading || !preview.result.records.length}
            className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
            onClick={() => {
              try {
                const current = buildCustomerMigrationPreview(rows, records, actorName, policy);
                if (!current.records.length) { setError('Tidak ada baris baru yang dapat diimpor.'); return; }
                onImport([...current.records, ...records], fileName, current.records.length);
              } catch (cause) {
                setError(cause instanceof Error ? cause.message : 'Penyimpanan migrasi gagal.');
              }
            }}>Konfirmasi Impor ke Master Customer</button>
        </>
      )}
    </div>
  );
}
