import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { PropsSeksi } from './SiteSections';
import { TombolSitus } from './SiteSections';
import { selesaikanGambar, ecommerceEfektif } from '../../../../utils/websitePrimitives';
import { translateWebsiteUi, useWebsiteLanguage } from './WebsiteLanguage';

export function HeroModern({ cfg, ke }: PropsSeksi) {
  const [indeks, setIndeks] = useState(0);
  const [gagalGambar, setGagalGambar] = useState('');
  const bahasa = useWebsiteLanguage();
  const t = (teks: string) => translateWebsiteUi(teks, bahasa);
  const hero = cfg.hero;
  const banners = Array.isArray(hero.banner)
    ? hero.banner.filter((banner) => banner.isActive && banner.imageUrl)
    : [];
  if (!hero.isActive) return null;

  const aktif = banners.length ? indeks % banners.length : 0;
  const banner = banners[aktif];
  const judul = banner?.judul || hero.judul;
  const gambar = selesaikanGambar(banner?.imageUrl ?? hero.gambarUrl);

  return (
    <section className="modern-hero" aria-label={t('Hero utama')}>
      <div className="modern-hero__inner">
        <div key={`content-${banner?.id ?? 'utama'}`} className="modern-hero__content">
          {(banner?.eyebrow ?? hero.badge) && <p className="modern-hero__eyebrow">{banner?.eyebrow ?? hero.badge}</p>}
          <h1>{judul}</h1>
          {(banner?.subjudul ?? hero.subjudul) && <p className="modern-hero__description">{banner?.subjudul ?? hero.subjudul}</p>}
          <div className="modern-hero__actions">
            {(banner?.teksCtaUtama || hero.teksCtaUtama) && (() => {
              const rawTeks = banner?.teksCtaUtama || hero.teksCtaUtama;
              const isLegacyRfq = ecommerceEfektif(cfg).aktif && /^request for quotation$/i.test(rawTeks.trim());
              return (
                <TombolSitus
                  teks={isLegacyRfq ? t('Belanja Sekarang') : rawTeks}
                  tautan={isLegacyRfq ? { tipe: 'halaman', nilai: 'produk' } : (banner?.tautanCtaUtama ?? hero.tautanCtaUtama)}
                  cfg={cfg}
                  ke={ke}
                />
              );
            })()}
            {(banner?.teksCtaCadangan || hero.teksCtaCadangan) && (
              <TombolSitus teks={banner?.teksCtaCadangan || hero.teksCtaCadangan} tautan={banner?.tautanCtaCadangan ?? hero.tautanCtaCadangan} cfg={cfg} ke={ke} varian="garis" />
            )}
          </div>
        </div>
        <div key={`media-${banner?.id ?? 'utama'}`} className="modern-hero__media">
          {gambar && gagalGambar !== gambar ? (
            <img src={gambar} alt={judul} onError={() => setGagalGambar(gambar)} fetchPriority="high" />
          ) : (
            <span>{cfg.identitas.nama}</span>
          )}
        </div>
      </div>
      {banners.length > 1 && (
        <div className="modern-hero__controls">
          <button type="button" onClick={() => setIndeks((aktif - 1 + banners.length) % banners.length)} aria-label={t('Banner sebelumnya')}>
            <ArrowLeft size={18} />
          </button>
          <span aria-live="polite">{aktif + 1} / {banners.length}</span>
          <button type="button" onClick={() => setIndeks((aktif + 1) % banners.length)} aria-label={t('Banner berikutnya')}>
            <ArrowRight size={18} />
          </button>
        </div>
      )}
    </section>
  );
}
