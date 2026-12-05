import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowRight, CalendarDays, RefreshCw } from 'lucide-react';
import type { AksesEfektif, ModuleId } from '../../types';
import type { ExecutiveMetric, ExecutiveSummary } from '../../types/executiveOverview';
import { db } from '../../services/pocketbase';
import { authFetch } from '../../utils/autentikasi';
import { bolehAksesModul } from '../../utils/hakAkses';

interface ExecutiveOverviewProps {
  onSelectModule: (module: ModuleId) => void;
  aksesAktif?: AksesEfektif;
}

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function initialPeriod() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 29);
  return { from: localDate(start), to: localDate(end) };
}

function isSummary(value: unknown): value is ExecutiveSummary {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<ExecutiveSummary>;
  return typeof data.from === 'string' && typeof data.to === 'string' &&
    typeof data.generatedAt === 'string' && Number.isFinite(Date.parse(data.generatedAt)) &&
    typeof data.revision === 'number' && Array.isArray(data.metrics) &&
    data.metrics.every((metric) => metric && typeof metric.module === 'string' &&
      typeof metric.label === 'string' && typeof metric.description === 'string' &&
      (metric.kind === 'period' || metric.kind === 'current') &&
      (metric.value === null || (typeof metric.value === 'number' && Number.isFinite(metric.value))) &&
      typeof metric.undated === 'number');
}

function MetricLink({ metric, akses, onSelect }: {
  metric: ExecutiveMetric;
  akses?: AksesEfektif;
  onSelect: (module: ModuleId) => void;
}) {
  if (!akses || metric.module === 'overview' || metric.module === 'website' ||
      !bolehAksesModul(metric.module, akses)) return null;
  const module = metric.module;
  return (
    <button type="button" onClick={() => onSelect(module)}
      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900">
      Buka modul <ArrowRight className="h-3 w-3" />
    </button>
  );
}

export default function ExecutiveOverview({ onSelectModule, aksesAktif }: ExecutiveOverviewProps) {
  const initial = useMemo(initialPeriod, []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [period, setPeriod] = useState(initial);
  const [refresh, setRefresh] = useState(0);
  const [summary, setSummary] = useState<ExecutiveSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [realtime, setRealtime] = useState(() => db.getConnectionStatus().isRealtimeSyncConnected);

  useEffect(() => db.subscribe('connection_status', () => {
    setRealtime(db.getConnectionStatus().isRealtimeSyncConnected);
  }), []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let inFlight = false;
    let pending = false;
    const load = async () => {
      if (inFlight) {
        pending = true;
        return;
      }
      inFlight = true;
      const requestController = new AbortController();
      const cancelRequest = () => requestController.abort();
      controller.signal.addEventListener('abort', cancelRequest, { once: true });
      let timedOut = false;
      const timeout = window.setTimeout(() => {
        timedOut = true;
        requestController.abort();
      }, 10000);
      try {
        const query = new URLSearchParams(period);
        const response = await authFetch(`/api/executive/overview?${query}`, { signal: requestController.signal });
        if (!response.ok) throw new Error(`Ringkasan tidak dapat dimuat (HTTP ${response.status}).`);
        const payload: unknown = await response.json();
        if (!isSummary(payload) || payload.from !== period.from || payload.to !== period.to) {
          throw new Error('Respons ringkasan tidak valid.');
        }
        if (active) {
          setSummary(payload);
          setError(null);
        }
      } catch (cause) {
        if (active && !controller.signal.aborted) {
          setSummary(null);
          setError(timedOut ? 'Permintaan ringkasan melewati batas waktu. Periksa koneksi dan coba lagi.' :
            cause instanceof Error ? cause.message : 'Ringkasan tidak dapat dimuat.');
        }
      } finally {
        window.clearTimeout(timeout);
        controller.signal.removeEventListener('abort', cancelRequest);
        inFlight = false;
        if (active) setLoading(false);
        if (active && pending) {
          pending = false;
          void load();
        }
      }
    };
    setLoading(true);
    setSummary(null);
    setError(null);
    void load();
    const unsubscribe = db.subscribeExecutiveUpdate(() => { void load(); });
    const timer = window.setInterval(() => { void load(); }, 15000);
    return () => {
      active = false;
      controller.abort();
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [period, refresh]);

  const periodMetrics = summary?.metrics.filter((metric) => metric.kind === 'period') ?? [];
  const currentMetrics = summary?.metrics.filter((metric) => metric.kind === 'current') ?? [];
  const max = Math.max(1, ...periodMetrics.map((metric) => metric.value ?? 0));
  const dateInvalid = !from || !to || from > to;

  return (
    <div className="space-y-6">
      <header className="rounded-2xl bg-blue-700 p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-100">Manajemen · Ringkasan lintas modul</p>
            <h1 className="mt-1 text-2xl font-bold">Executive Overview</h1>
            <p className="mt-2 max-w-3xl text-sm text-blue-100">
              Agregat dari data server diperbarui saat ada perubahan dan diperiksa ulang setiap 15 detik. Tidak mencakup perubahan yang masih menunggu sinkronisasi.
            </p>
          </div>
          <button type="button" onClick={() => setRefresh((value) => value + 1)}
            className="inline-flex items-center gap-2 rounded-lg border border-white/30 px-3 py-2 text-sm font-semibold hover:bg-white/10">
            <RefreshCw className="h-4 w-4" /> Perbarui
          </button>
        </div>
        <p className="mt-4 text-xs text-blue-100" role="status">
          {loading ? 'Memuat data server…' : error ? 'Pembaruan gagal.' : summary
            ? `Diperbarui ${new Date(summary.generatedAt).toLocaleString('id-ID')} · revisi sync ${summary.revision} · ${realtime ? 'realtime terhubung' : 'realtime terputus; pemeriksaan berkala'}`
            : 'Data belum tersedia.'}
        </p>
      </header>

      <form className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!dateInvalid) setPeriod({ from, to });
        }}>
        <div className="flex items-center gap-2 self-center text-sm font-semibold text-slate-700">
          <CalendarDays className="h-4 w-4" /> Periode
        </div>
        <label className="text-xs font-semibold text-slate-600">Tanggal awal
          <input type="date" required value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)}
            className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
        <label className="text-xs font-semibold text-slate-600">Tanggal akhir
          <input type="date" required value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)}
            className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
        <button type="submit" disabled={dateInvalid}
          className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Terapkan</button>
        {dateInvalid && <p className="text-xs text-rose-700">Tanggal awal harus sama atau sebelum tanggal akhir.</p>}
      </form>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
      {summary && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900"><Activity className="h-5 w-5 text-blue-700" /> Rekaman dalam periode</h2>
            <p className="mt-1 text-xs text-slate-500">
              {summary.from} sampai {summary.to}, inklusif. Setiap batang menghitung jenis rekaman berbeda, bukan seluruh aktivitas atau transaksi selesai.
            </p>
            <div className="mt-5 space-y-4">
              {periodMetrics.map((metric) => (
                <div key={metric.module}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-800">{metric.label}</span>
                    <span className="text-sm font-bold text-slate-900">{metric.value === null ? 'Belum tersedia' : metric.value.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="mt-1 h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                    {metric.value !== null && <div className="h-full rounded-full bg-blue-600" style={{ width: `${metric.value / max * 100}%` }} />}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{metric.description}{metric.undated > 0 ? ` ${metric.undated} rekaman tanpa tanggal valid tidak dihitung.` : ''}</span>
                    <MetricLink metric={metric} akses={aksesAktif} onSelect={onSelectModule} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-900">Kondisi saat ini</h2>
            <p className="mt-1 text-xs text-slate-500">Angka berikut tidak difilter tanggal karena riwayat perubahan per item tidak tersedia.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {currentMetrics.map((metric) => (
                <div key={`${metric.module}-${metric.label}`} className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-sm font-semibold text-slate-700">{metric.label}</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{metric.value === null ? '—' : metric.value.toLocaleString('id-ID')}</p>
                  <p className="mt-1 text-xs text-slate-500">{metric.value === null ? 'Data server belum tersedia. ' : ''}{metric.description}</p>
                  <div className="mt-2"><MetricLink metric={metric} akses={aksesAktif} onSelect={onSelectModule} /></div>
                </div>
              ))}
            </div>
          </section>
          <p className="text-xs text-slate-500">
            Catatan: benih contoh yang dapat dikenali dikecualikan dari koleksi operasional. Snapshot Website dan data yang belum dapat dibedakan dari data nyata memerlukan verifikasi pemilik data.
          </p>
        </>
      )}
    </div>
  );
}
