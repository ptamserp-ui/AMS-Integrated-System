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
    getGudangFisik: () => [],
    getKonfigurasiGudang: () => ({ umurKunciEdHari: 30 })
  }
}));

import OptimasiStokTab from '../../src/components/modules/operations/gudang/OptimasiStokTab';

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
});
