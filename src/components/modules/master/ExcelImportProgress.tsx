import type { SpreadsheetReadProgress } from '../../../utils/spreadsheetImport';

export interface ExcelImportProgressState extends Omit<SpreadsheetReadProgress, 'phase'> {
  phase: SpreadsheetReadProgress['phase'] | 'preview' | 'submitting' | 'queued' | 'error';
  message?: string;
}

const labels: Record<ExcelImportProgressState['phase'], string> = {
  reading: 'Membaca file Excel',
  parsing: 'Memproses workbook dan memvalidasi data',
  preview: 'File terbaca — pratinjau siap',
  submitting: 'Mengajukan data migrasi ke sinkronisasi',
  queued: 'Data diajukan — periksa status sinkronisasi dan reload untuk verifikasi server',
  error: 'Proses impor gagal'
};

export default function ExcelImportProgress({ progress }: { progress: ExcelImportProgressState | null }) {
  if (!progress) return null;
  const measured = progress.phase === 'reading' || progress.phase === 'preview';
  const percent = progress.total > 0 ? Math.min(100, Math.round(progress.loaded / progress.total * 100)) : 0;
  return (
    <div className={`rounded-xl border p-3 text-xs ${progress.phase === 'error'
      ? 'border-red-200 bg-red-50 text-red-800' : 'border-blue-200 bg-blue-50 text-blue-900'}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 break-all font-semibold">{progress.fileName}</p>
        {measured && <span>{percent}%</span>}
      </div>
      <progress aria-label={`Progress impor ${progress.fileName}`} max={progress.total || 1}
        value={measured ? progress.loaded : progress.phase === 'error' ? 0 : undefined} className="mt-2 h-2 w-full accent-blue-600" />
      <p role={progress.phase === 'error' ? 'alert' : 'status'} className="mt-1">{labels[progress.phase]}</p>
      <p>{progress.loaded.toLocaleString('id-ID')} / {progress.total.toLocaleString('id-ID')} byte dibaca dari perangkat</p>
      {progress.message && <p className="mt-1">{progress.message}</p>}
    </div>
  );
}
