import { useEffect, useId, useMemo, useState } from 'react';
import { Activity, Info } from 'lucide-react';
import { authFetch } from '../../../../utils/autentikasi';

export interface TrafficPoint {
  time: number;
  incoming: number;
  outgoing: number;
  observed: number;
}

const MINUTE = 60_000;

function localInput(time: number): string {
  const date = new Date(time);
  return new Date(time - date.getTimezoneOffset() * MINUTE).toISOString().slice(0, 16);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

export function trafficSegments(points: TrafficPoint[]): TrafficPoint[][] {
  const result: TrafficPoint[][] = [];
  let segment: TrafficPoint[] = [];
  let previous: TrafficPoint | undefined;
  for (const point of points) {
    if (point.observed < MINUTE || (previous && point.time - previous.time !== MINUTE)) {
      if (segment.length > 1) result.push(segment);
      segment = [];
    }
    if (point.observed >= MINUTE) segment.push(point);
    previous = point;
  }
  if (segment.length > 1) result.push(segment);
  return result;
}

export default function TrafficMonitor() {
  const gradientId = useId();
  const [live, setLive] = useState(true);
  const [fromInput, setFromInput] = useState(() => localInput(Date.now() - 60 * MINUTE));
  const [toInput, setToInput] = useState(() => localInput(Date.now()));
  const [manualRange, setManualRange] = useState<{ from: number; to: number } | null>(null);
  const [data, setData] = useState<{ points: TrafficPoint[]; from: number; to: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedTime, setSelectedTime] = useState<number | null>(null);

  useEffect(() => {
    if (!live && !manualRange) return;
    let active = true;
    let running = false;
    const controller = new AbortController();
    const load = async () => {
      if (running) return;
      running = true;
      try {
        const query = live ? 'live=1' : `from=${manualRange!.from}&to=${manualRange!.to}`;
        const response = await authFetch(`/api/rbac/traffic?${query}`, { signal: controller.signal });
        const result = await response.json() as { points?: TrafficPoint[]; from?: number; to?: number; pesan?: string };
        if (!response.ok || !Array.isArray(result.points) || typeof result.from !== 'number' || typeof result.to !== 'number') {
          throw new Error(result.pesan || `Gagal memuat monitoring (${response.status}).`);
        }
        if (active) {
          setData({ points: result.points, from: result.from, to: result.to });
          setError(null);
        }
      } catch (reason) {
        if (active) {
          setData(null);
          setError(reason instanceof Error ? reason.message : 'Gagal memuat monitoring.');
        }
      } finally {
        running = false;
        if (active) setLoading(false);
      }
    };
    void load();
    const timer = live ? window.setInterval(() => void load(), 5_000) : undefined;
    return () => {
      active = false;
      controller.abort();
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [live, manualRange]);

  const chart = useMemo(() => {
    if (!data) return null;
    const max = Math.max(3, ...data.points.map(point => point.incoming + point.outgoing));
    const x = (point: TrafficPoint) => 1000 * Math.max(0, Math.min(1, (point.time - data.from) / (data.to - data.from)));
    const y = (value: number) => 200 - (value / max) * 184;
    return { max, x, y, segments: trafficSegments(data.points) };
  }, [data]);

  const selected = data?.points.find(point => point.time === selectedTime);
  const latest = data?.points[data.points.length - 1];

  const showManual = () => {
    const from = new Date(fromInput).getTime();
    const to = new Date(toInput).getTime();
    if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to || to - from > 24 * 60 * MINUTE || to > Date.now() || from < Date.now() - 90 * 24 * 60 * MINUTE) {
      setError('Pilih rentang maksimal 24 jam dalam 90 hari terakhir, tanpa waktu mendatang.');
      return;
    }
    setError(null);
    setData(null);
    setLoading(true);
    setManualRange({ from, to });
    setLive(false);
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-blue-50 p-2 text-blue-700"><Activity className="h-4 w-4" /></div>
          <div>
            <h3 className="font-bold text-slate-900">Monitoring Traffic Server AMS</h3>
            <p className="mt-1 text-xs text-slate-500">Volume data per menit · Server AMS saja</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-xs text-slate-500">Total terakhir teramati</div>
            <div className="font-bold text-blue-700">{latest ? formatBytes(latest.incoming + latest.outgoing) : '—'}</div>
            {latest && <div className="text-2xs text-slate-500">{new Date(latest.time).toLocaleString()}{latest.observed < MINUTE ? ' · parsial' : ''}</div>}
          </div>
          <button type="button" onClick={() => { if (!live) { setError(null); setLoading(true); setLive(true); } }}
            className={`px-3 py-2 rounded-xl text-xs font-semibold ${live ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
            {live ? '● Live · 5 detik' : 'Kembali ke live'}
          </button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {loading && !error && <p className="text-sm text-slate-500">Memuat monitoring...</p>}
      {data && chart && !error && (
        <>
          {data.points.length === 0 ? <p className="text-sm text-slate-500">Tidak ada pengamatan pada rentang ini.</p> : (
            <div className="flex gap-2">
              <div aria-hidden="true" className="flex h-52 w-16 shrink-0 flex-col justify-between pb-3 pt-1 text-right text-2xs text-slate-500">
                {[1, 2 / 3, 1 / 3, 0].map(fraction => <span key={fraction}>{formatBytes(chart.max * fraction)}</span>)}
              </div>
              <div className="relative min-w-0 flex-1">
                <svg viewBox="0 0 1000 216" preserveAspectRatio="none" className="h-52 w-full touch-pan-y"
                  role="img" tabIndex={0} aria-label="Grafik traffic per menit. Gunakan tombol panah untuk melihat titik pengamatan."
                  onPointerMove={event => {
                    const bounds = event.currentTarget.getBoundingClientRect();
                    const position = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
                    const time = data.from + position * (data.to - data.from);
                    const nearest = data.points.reduce<TrafficPoint | null>((best, point) =>
                      !best || Math.abs(point.time - time) < Math.abs(best.time - time) ? point : best, null);
                    setSelectedTime(nearest && Math.abs(nearest.time - time) <= MINUTE / 2 ? nearest.time : null);
                  }}
                  onPointerLeave={() => setSelectedTime(null)}
                  onBlur={() => setSelectedTime(null)}
                  onKeyDown={event => {
                    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                    event.preventDefault();
                    const index = data.points.findIndex(point => point.time === selectedTime);
                    const next = index < 0 ? data.points.length - 1 : Math.max(0, Math.min(data.points.length - 1, index + (event.key === 'ArrowLeft' ? -1 : 1)));
                    setSelectedTime(data.points[next].time);
                  }}>
                  <defs>
                    <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#2a6199" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#2a6199" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[16, 77.3, 138.7, 200].map(y => <line key={y} x1="0" y1={y} x2="1000" y2={y} stroke="#e2e8f0" vectorEffect="non-scaling-stroke" />)}
                  {chart.segments.map((segment, index) => {
                    const total = segment.map(point => `${chart.x(point)},${chart.y(point.incoming + point.outgoing)}`).join(' ');
                    return <polygon key={`area${index}`} points={`${chart.x(segment[0])},200 ${total} ${chart.x(segment[segment.length - 1])},200`} fill={`url(#${gradientId})`} />;
                  })}
                  {([
                    { key: 'total', color: '#2a6199', value: (point: TrafficPoint) => point.incoming + point.outgoing },
                    { key: 'incoming', color: '#059669', value: (point: TrafficPoint) => point.incoming },
                    { key: 'outgoing', color: '#d97706', value: (point: TrafficPoint) => point.outgoing }
                  ]).map(series => chart.segments.map((segment, index) => (
                    <polyline key={`${series.key}${index}`} points={segment.map(point => `${chart.x(point)},${chart.y(series.value(point))}`).join(' ')}
                      fill="none" stroke={series.color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  )))}
                  {data.points.map(point => (
                    <g key={point.time}>
                      {[{ value: point.incoming + point.outgoing, color: '#2a6199' }, { value: point.incoming, color: '#059669' }, { value: point.outgoing, color: '#d97706' }].map((series, index) => (
                        <line key={index} x1={chart.x(point)} x2={chart.x(point) + 0.01} y1={chart.y(series.value)} y2={chart.y(series.value)}
                          stroke={series.color} strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                      ))}
                    </g>
                  ))}
                  {selected && (
                    <>
                      <line x1={chart.x(selected)} x2={chart.x(selected)} y1="16" y2="200" stroke="#94a3b8" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
                      {[{ value: selected.incoming + selected.outgoing, color: '#2a6199' }, { value: selected.incoming, color: '#059669' }, { value: selected.outgoing, color: '#d97706' }].map((point, index) => (
                        <g key={index}>
                          <line x1={chart.x(selected)} x2={chart.x(selected) + 0.01} y1={chart.y(point.value)} y2={chart.y(point.value)}
                            stroke="white" strokeWidth="9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                          <line x1={chart.x(selected)} x2={chart.x(selected) + 0.01} y1={chart.y(point.value)} y2={chart.y(point.value)}
                            stroke={point.color} strokeWidth="5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                        </g>
                      ))}
                    </>
                  )}
                </svg>
                {selected && (
                  <div role="status" className="pointer-events-none absolute top-2 z-10 w-48 max-w-full rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg"
                    style={chart.x(selected) > 500 ? { right: 0 } : { left: 0 }}>
                    <div className="mb-2 border-b border-slate-100 pb-2 font-semibold text-slate-700">{new Date(selected.time).toLocaleString()}</div>
                    <div className="space-y-1.5 text-slate-600">
                      <div><span style={{ color: '#2a6199' }}>●</span> Total: <strong>{formatBytes(selected.incoming + selected.outgoing)}</strong></div>
                      <div><span className="text-emerald-600">●</span> Masuk: <strong>{formatBytes(selected.incoming)}</strong></div>
                      <div><span className="text-amber-600">●</span> Keluar: <strong>{formatBytes(selected.outgoing)}</strong></div>
                      {selected.observed < MINUTE && <div className="text-amber-700">Parsial · {(selected.observed / 1000).toFixed(1)} detik terpantau</div>}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-slate-600">
            <span><span style={{ color: '#2a6199' }}>●</span> Total</span>
            <span><span className="text-emerald-600">●</span> Masuk</span>
            <span><span className="text-amber-600">●</span> Keluar</span>
          </div>
          <div className="flex justify-between gap-2 text-xs text-slate-500">
            <span>{new Date(data.from).toLocaleString()}</span><span>{new Date(data.to).toLocaleString()}</span>
          </div>
        </>
      )}
      <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4 text-xs">
        <label className="space-y-1 text-slate-600">Dari
          <input type="datetime-local" value={fromInput} onChange={event => setFromInput(event.target.value)}
            className="block rounded-lg border border-slate-300 px-2 py-1.5 text-slate-800" />
        </label>
        <label className="space-y-1 text-slate-600">Sampai
          <input type="datetime-local" value={toInput} onChange={event => setToInput(event.target.value)}
            className="block rounded-lg border border-slate-300 px-2 py-1.5 text-slate-800" />
        </label>
        <button type="button" onClick={showManual} className="rounded-lg bg-blue-700 text-white px-3 py-2 font-semibold hover:bg-blue-800">Tampilkan waktu</button>
        <span className="text-slate-500">Waktu lokal · maks. 24 jam · retensi 90 hari</span>
      </div>
      <details className="text-xs text-slate-500">
        <summary className="inline-flex cursor-pointer items-center gap-1 text-blue-700"><Info className="h-3.5 w-3.5" /> Cakupan dan celah pemantauan</summary>
        <p className="mt-2">Hanya koneksi masuk ke server AMS; tidak termasuk Firebase langsung, koneksi keluar server atau antrean offline. Hitungan mencakup header dan protokol, bukan bukti penerimaan klien atau audit transaksi. Riwayat lama tidak tersedia; titik parsial dan celah tidak dihubungkan, dan beberapa detik terakhir dapat hilang saat proses berhenti mendadak.</p>
      </details>
    </section>
  );
}
