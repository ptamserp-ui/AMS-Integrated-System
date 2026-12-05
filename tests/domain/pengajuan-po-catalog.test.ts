import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ isHiddenDeveloper: true }));
vi.mock('../../src/hooks/useDbSync', () => ({ useDbTick: () => 0 }));
vi.mock('../../src/utils/autentikasi', () => ({
  bacaSesi: () => session,
  punyaIzin: () => false
}));
vi.mock('../../src/services/pocketbase', () => ({
  db: {
    hasProdukKatalogTersimpan: () => true,
    getProdukKatalog: () => [
      { id: 'real', nama: 'Produk Katalog', kodeSKU: 'SKU-REAL', varianSku: [] },
      { id: 'referensi', nama: 'Produk Daftar Harga', kodeSKU: 'REF-DH-V6-001', sumberId: 'daftar-harga-ams-v6:1', varianSku: [] }
    ],
    getPemasok: () => []
  }
}));

import PengajuanPOModal from '../../src/components/modules/operations/PengajuanPOModal';

describe('pengajuan PO dari katalog', () => {
  it('menampilkan produk katalog dan meminta SKU nyata jika kode sementara', () => {
    session.isHiddenDeveloper = true;
    const html = renderToStaticMarkup(React.createElement(PengajuanPOModal, {
      sumber: 'gudang', onClose: () => undefined, onSaved: () => undefined
    }));
    expect(html).toContain('Produk Katalog');
    expect(html).toContain('SKU-REAL');
    expect(html).toContain('Produk Daftar Harga');
    expect(html).toContain('SKU perlu diisi');
    expect(html).not.toContain('REF-DH-V6-001');
    expect(html).toContain('harga dan jumlah tetap diisi terpisah');
  });

  it('tidak menampilkan pilihan katalog ketika sesi tidak berizin', () => {
    session.isHiddenDeveloper = false;
    const html = renderToStaticMarkup(React.createElement(PengajuanPOModal, {
      sumber: 'gudang', onClose: () => undefined, onSaved: () => undefined
    }));
    expect(html).not.toContain('SKU-REAL');
    expect(html).toContain('Akses Product Catalog diperlukan');
  });
});
