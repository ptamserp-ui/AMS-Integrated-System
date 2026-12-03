import { useEffect, useMemo, useState } from 'react';
import { authFetch } from '../../../../utils/autentikasi';

interface TrafficPoint {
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
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

export default function TrafficMonitor() {
  const [live, setLive] = useState(true);
  const [fromInput, setFromInput] = useState(() => localInput(Date.now() - 60 * MINUTE));
  const [toInput, setToInput] = useState(() => localInput(Date.now()));
  const [manualRange, setManualRange] = useState<{ from: number; to: number } | null>(null);
  const [data, setData] = useState<{ points: TrafficPoint[]; from: number; to: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
    const max = Math.max(1, ...data.points.flatMap(point => [point.incoming, point.outgoing]));
    const x = (point: TrafficPoint) => 30 + 940 * Math.max(0, Math.min(1, (point.time - data.from) / (data.to - data.from)));
    const y = (value: number) => 210 - (value / max) * 180;
    const segments = (key: 'incoming' | 'outgoing') => {
      const result: string[] = [];
      let segment: string[] = [];
      let previous: TrafficPoint | undefined;
      for (const point of data.points) {
        if (point.observed < MINUTE || (previous && point.time - previous.time !== MINUTE)) {
          if (segment.length > 1) result.push(segment.join(' '));
          segment = [];
        }
        if (point.observed >= MINUTE) segment.push(`${x(point)},${y(point[key])}`);
        previous = point;
      }
      if (segment.length > 1) result.push(segment.join(' '));
      return result;
    };
    return { max, x, y, incoming: segments('incoming'), outgoing: segments('outgoing') };
  }, [data]);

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
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-900">Monitoring traffic server AMS</h3>
          <p className="text-xs text-slate-600 mt-1">
            Byte masuk dan keluar pada koneksi yang diterima server AMS, termasuk header HTTP, data terkompresi dan framing WebSocket.
            Byte keluar dihitung saat ditulis oleh server, bukan bukti diterima klien. Bukan audit transaksi atau ukuran jaringan internet.
          </p>
          <p className="text-xs text-amber-700 mt-1">
            Koneksi keluar dari server ke Firebase atau layanan lain, Firebase langsung dari browser dan antrean offline tidak tercakup. Riwayat sebelum monitoring dimulai tidak tersedia.
          </p>
        </div>
        <button type="button" onClick={() => { setError(null); setLoading(true); setLive(true); }}
          className={`px-3 py-2 rounded-xl text-xs font-semibold ${live ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'}`}>
          {live ? 'Live · 5 detik' : 'Kembali ke live'}
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-2 text-xs">
        <label className="space-y-1">Dari
          <input type="datetime-local" value={fromInput} onChange={event => setFromInput(event.target.value)}
            className="block rounded-lg border border-slate-300 px-2 py-1.5" />
        </label>
        <label className="space-y-1">Sampai
          <input type="datetime-local" value={toInput} onChange={event => setToInput(event.target.value)}
            className="block rounded-lg border border-slate-300 px-2 py-1.5" />
        </label>
        <button type="button" onClick={showManual} className="rounded-lg bg-blue-700 text-white px-3 py-2 font-semibold">Tampilkan waktu</button>
        <span className="text-slate-500">Waktu lokal perangkat · maksimal 24 jam per tampilan · retensi 90 hari</span>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {loading && !error && <p className="text-sm text-slate-500">Memuat monitoring...</p>}
      {data && chart && !error && (
        <>
          <div className="flex gap-4 text-xs font-semibold">
            <span className="text-blue-700">● Masuk</span><span className="text-emerald-700">● Keluar</span>
            <span className="text-slate-500">Skala maksimum {formatBytes(chart.max)} per menit</span>
          </div>
          {data.points.length === 0 ? <p className="text-sm text-slate-500">Tidak ada pengamatan pada rentang ini.</p> : (
            <svg viewBox="0 0 1000 240" className="w-full h-52" role="img" aria-label="Grafik byte masuk dan keluar server per menit">
              <line x1="30" y1="210" x2="970" y2="210" stroke="#cbd5e1" />
              {chart.incoming.map((points, index) => <polyline key={`i${index}`} points={points} fill="none" stroke="#1d4ed8" strokeWidth="2" />)}
              {chart.outgoing.map((points, index) => <polyline key={`o${index}`} points={points} fill="none" stroke="#047857" strokeWidth="2" />)}
              {data.points.map(point => (
                <g key={point.time}>
                  <circle cx={chart.x(point)} cy={chart.y(point.incoming)} r="3" fill="#1d4ed8">
                    <title>{`${new Date(point.time).toLocaleString()}: masuk ${formatBytes(point.incoming)}, teramati ${(point.observed / 1000).toFixed(1)} detik`}</title>
                  </circle>
                  <circle cx={chart.x(point)} cy={chart.y(point.outgoing)} r="3" fill="#047857">
                    <title>{`${new Date(point.time).toLocaleString()}: keluar ${formatBytes(point.outgoing)}, teramati ${(point.observed / 1000).toFixed(1)} detik`}</title>
                  </circle>
                </g>
              ))}
            </svg>
          )}
          <div className="flex justify-between text-xs text-slate-500">
            <span>{new Date(data.from).toLocaleString()}</span><span>{new Date(data.to).toLocaleString()}</span>
          </div>
          <p className="text-xs text-slate-500">
            Sampel setiap 5 detik, dikelompokkan per menit. Titik parsial tidak dihubungkan; celah berarti tidak terpantau, bukan nol.
            Data beberapa detik terakhir dapat hilang jika proses berhenti mendadak.
          </p>
        </>
      )}
    </section>
  );
}
