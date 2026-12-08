import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import WarehouseModule from '../../src/components/modules/operations/WarehouseModule';
import { TAB_NOMOR_KE_ID, type GudangTabId } from '../../src/components/modules/operations/gudang/ui';
import type { SesiLogin } from '../../src/utils/autentikasi';

const { muatDasbor, muatKemenkes } = vi.hoisted(() => ({ muatDasbor: vi.fn(), muatKemenkes: vi.fn() }));
vi.mock('../../src/components/modules/operations/gudang/DasborAuditTab', () => {
  muatDasbor();
  return { default: () => createElement('div', null, 'Dasbor arsip') };
});
vi.mock('../../src/components/modules/operations/gudang/GerbangPemerintahTab', () => {
  muatKemenkes();
  return { default: () => createElement('div', null, 'Kemenkes arsip') };
});
vi.mock('../../src/components/modules/operations/gudang/StrukturGudangTab', () => ({
  default: () => createElement('div', null, 'Isi struktur gudang')
}));
vi.mock('../../src/components/modules/operations/gudang/StokFefoTab', () => ({
  default: () => createElement('div', null, 'Isi stok FEFO')
}));
vi.mock('../../src/components/modules/operations/gudang/PenerimaanInboundTab', () => ({
  default: () => createElement('div', null, 'Isi inbound')
}));
vi.mock('../../src/components/modules/operations/gudang/PengirimanOutboundTab', () => ({
  default: () => createElement('div', null, 'Isi outbound')
}));
vi.mock('../../src/components/modules/operations/gudang/KarantinaRecallTab', () => ({
  default: () => createElement('div', null, 'Isi recall')
}));
vi.mock('../../src/components/modules/operations/gudang/MasterDataErpTab', () => ({
  default: () => createElement('div', null, 'Isi master data')
}));

const sesi: SesiLogin = {
  userId: 'warehouse-test',
  namaPengguna: 'warehouse-test',
  namaLengkap: 'Petugas Uji',
  email: 'warehouse-test@example.test',
  departemen: 'Operations',
  peran: 'kepala_gudang',
  namaPeran: 'Kepala Gudang',
  permissions: { 'gudang-logistik': ['view'] },
  masukPada: '2026-12-05T00:00:00Z',
  expiresAt: '2026-12-06T00:00:00Z'
};

async function renderGudang(initialTab?: GudangTabId) {
  const stream = await renderToReadableStream(createElement(WarehouseModule, { sesi, initialTab }));
  await stream.allReady;
  return new Response(stream).text();
}

describe('Navigasi Gudang setelah pengarsipan Dasbor dan Kemenkes RI', () => {
  it.each([undefined, 'dasbor', 'pemerintah'] as const)('membuka struktur untuk tujuan %s tanpa memuat submenu arsip', async (tab) => {
    const html = await renderGudang(tab);
    expect(html).toContain('Isi struktur gudang');
    expect(html).not.toContain('Dasbor');
    expect(html).not.toContain('Kemenkes');
    expect(html).toContain('11 kelompok kerja');
    expect(html).toMatch(/class="[^"]*border-blue-600 text-blue-800 font-bold[^"]*"[^>]*>[\s\S]*?Struktur Gudang &amp; Bin/);
    expect(html).not.toContain('border-amber-600');
    expect(html).toContain('bg-blue-100 text-blue-900');
    expect(muatDasbor).not.toHaveBeenCalled();
    expect(muatKemenkes).not.toHaveBeenCalled();
  });

  it.each([
    [3, 'Isi stok FEFO'],
    [6, 'Isi inbound'],
    [7, 'Isi outbound'],
    [11, 'Isi recall'],
    [13, 'Isi master data']
  ] as const)('mempertahankan tujuan operasional tab %s', async (nomor, isi) => {
    const html = await renderGudang(TAB_NOMOR_KE_ID[nomor]);
    expect(html).toContain(isi);
    expect(html).not.toContain('Dasbor');
    expect(html).not.toContain('Kemenkes');
    expect(muatDasbor).not.toHaveBeenCalled();
    expect(muatKemenkes).not.toHaveBeenCalled();
  });

  it.each([1, 12])('mengalihkan tujuan nomor tab %s lama ke struktur', async (nomor) => {
    expect(await renderGudang(TAB_NOMOR_KE_ID[nomor])).toContain('Isi struktur gudang');
  });
});
