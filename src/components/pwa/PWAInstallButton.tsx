import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from './usePWAInstall';

export const PWAInstallButton: React.FC<{ mobile?: boolean }> = ({ mobile = false }) => {
  const { isInstallable, isInstalled, isStandalone, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const secure = typeof window === 'undefined' || window.isSecureContext;

  const startInstall = async () => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const result = await install();
      if (result === 'accepted') setMessage('Permintaan diterima browser. Selesaikan pemasangan melalui browser atau perangkat.');
      else if (result === 'dismissed') setMessage('Pemasangan dibatalkan. Gunakan panduan untuk mencoba lagi.');
      else setMessage('Tombol pemasangan browser belum tersedia. Gunakan panduan pemasangan.');
      setShowGuide(result !== 'accepted');
    } catch (reason) {
      setError(reason instanceof Error ? `Pemasangan gagal: ${reason.message}` : 'Pemasangan gagal. Coba melalui menu browser.');
      setShowGuide(true);
    } finally {
      setBusy(false);
    }
  };

  if (isInstalled) {
    return <div role="status" className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 text-emerald-700 text-xs font-semibold rounded-lg border border-emerald-200">
      <Smartphone className="w-4 h-4" /><span>{isStandalone ? 'AMS Mobile dibuka sebagai aplikasi' : 'AMS Mobile terpasang. Buka melalui ikon di perangkat.'}</span>
    </div>;
  }

  if (!mobile && !isInstallable && !isIOS && !message && !error) return null;

  return (
    <div className={mobile ? 'space-y-2' : 'space-y-2 text-left'}>
      {isInstallable && secure && (
        <button type="button" onClick={() => void startInstall()} disabled={busy}
          className={mobile ? 'mobile-primary w-full' : 'flex items-center gap-2 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700'}>
          <Download className="w-4 h-4" />{busy ? 'Membuka pemasangan...' : 'Pasang AMS Mobile'}
        </button>
      )}
      {(mobile || isIOS || message || error) && (
        <button type="button" onClick={() => setShowGuide((open) => !open)} aria-expanded={showGuide}
          className={mobile ? 'mobile-outline w-full' : 'flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700'}>
          <Smartphone className="w-4 h-4" />{showGuide ? 'Tutup panduan pemasangan' : 'Cara memasang di ponsel'}
        </button>
      )}
      {!secure && mobile && <p role="alert" className="text-xs text-rose-700">Pemasangan memerlukan koneksi aman HTTPS. Buka alamat AMS melalui HTTPS.</p>}
      {message && <p role="status" className="text-xs text-slate-600">{message}</p>}
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      {showGuide && (
        <div className="rounded-xl bg-blue-50 p-3 text-xs leading-relaxed text-slate-700 space-y-2">
          <p>Gunakan halaman <strong>/mobile</strong> pada alamat AMS yang aman. Pemasangan PWA tidak melalui Play Store atau App Store.</p>
          <p><strong>Android:</strong> buka di Chrome, ketuk menu ⋮ lalu pilih “Instal aplikasi” atau “Tambahkan ke layar utama”; nama menu dapat berbeda.</p>
          <p><strong>iPhone/iPad:</strong> buka di Safari, ketuk Bagikan lalu “Tambah ke Layar Utama”.</p>
          <p>Setelah terpasang, buka ikon AMS Mobile dan masuk dengan akun masing-masing. Fitur yang belum aktif tetap tidak tersedia.</p>
        </div>
      )}
    </div>
  );
};
