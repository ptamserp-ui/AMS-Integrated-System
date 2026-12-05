import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/hooks/useDbSync', () => ({ useDbTick: () => 0 }));
vi.mock('../../src/services/pocketbase', () => ({
  db: {
    getAmbangStok: () => [],
    getStokGudang: () => [],
    getPurchaseOrder: () => [],
    getPemasok: () => [],
    getProdukKatalog: () => [],
    getGudangFisik: () => [],
    getKonfigurasiGudang: () => ({ umurKunciEdHari: 30 })
  }
}));

import OptimasiStokTab from '../../src/components/modules/operations/gudang/OptimasiStokTab';
import ProductCatalogModule from '../../src/components/modules/commercial/ProductCatalogModule';
import DivisionWorkspace from '../../src/components/layout/DivisionWorkspace';

describe('integrasi Purchasing di Gudang', () => {
  it('menampilkan tautan Purchasing hanya untuk pengguna berizin', () => {
    const html = renderToStaticMarkup(React.createElement(OptimasiStokTab, {
      dariAcuan: new Date('2026-12-05T00:00:00.000Z'),
      onPerubahanData: () => undefined,
      onNavigateModule: () => undefined,
      bolehBukaPurchasing: true
    }));

    expect(html).toContain('Buka Purchasing');
    expect(html).not.toContain('Purchasing diarsipkan');
    const tanpaIzin = renderToStaticMarkup(React.createElement(OptimasiStokTab, {
      dariAcuan: new Date('2026-12-05T00:00:00.000Z'),
      onPerubahanData: () => undefined,
      onNavigateModule: () => undefined
    }));
    expect(tanpaIzin).not.toContain('Buka Purchasing');
  });

  describe('Product Catalog di Operations', () => {
    it('menampilkan kartu modul hanya untuk pengguna berizin', () => {
      const render = (modulDiizinkan: Array<'product-catalog'>) => renderToStaticMarkup(
        React.createElement(DivisionWorkspace, {
          division: 'operations',
          aksesAktif: { aksesPenuh: false, modulDiizinkan, sumber: 'role' },
          onSelectModule: () => undefined
        })
      );
      expect(render(['product-catalog'])).toContain('Product Catalog');
      expect(render(['product-catalog'])).not.toContain('Product Catalog &amp; SKU');
      expect(render([])).not.toContain('Product Catalog');
    });

    it('menampilkan nama After-Sales Service pada kartu modul berizin', () => {
      const html = renderToStaticMarkup(React.createElement(DivisionWorkspace, {
        division: 'operations',
        aksesAktif: { aksesPenuh: false, modulDiizinkan: ['teknisi-service'], sumber: 'role' },
        onSelectModule: () => undefined
      }));
      expect(html).toContain('After-Sales Service');
      expect(html).not.toContain('Technical &amp; After-Sales Service');
    });

    it('menampilkan layar katalog di Operations dalam mode baca-saja', () => {
      const html = renderToStaticMarkup(React.createElement(ProductCatalogModule, {
        currentRole: 'pjt',
        sesi: {
          userId: 'test', namaPengguna: 'test', namaLengkap: 'Test', email: '', departemen: '',
          peran: 'pjt', namaPeran: 'PJT', permissions: { 'product-catalog': ['view'] },
          masukPada: '', expiresAt: ''
        }
      }));
      expect(html).toContain('Operations');
      expect(html).toContain('Product Catalog');
      expect(html).toContain('Akses baca-saja');
    });
  });
});
