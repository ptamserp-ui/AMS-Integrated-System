import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import WarehouseModule from '../../src/components/modules/operations/WarehouseModule';
import { TAB_NOMOR_KE_ID, type GudangTabId } from '../../src/components/modules/operations/gudang/ui';
import type { SesiLogin } from '../../src/utils/autentikasi';

const { muatDasbor } = vi.hoisted(() => ({ muatDasbor: vi.fn() }));
vi.mock('../../src/components/modules/operations/gudang/DasborAuditTab', () => {
  muatDasbor();
  return { default: () => createElement('div', null, 'Dasbor arsip') };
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

describe('Navigasi Gudang setelah pengarsipan Dasbor & Kesiapan Audit', () => {
  it.each([undefined, 'dasbor'] as const)('membuka struktur untuk tujuan %s tanpa memuat dasbor', async (tab) => {
    const html = await renderGudang(tab);
    expect(html).toContain('Isi struktur gudang');
    expect(html).not.toContain('Dasbor');
    expect(html).toContain('12 kelompok kerja');
    expect(muatDasbor).not.toHaveBeenCalled();
  });

  it.each([
    [3, 'Isi stok FEFO'],
    [6, 'Isi inbound'],
    [7, 'Isi outbound'],
    [11, 'Isi recall']
  ] as const)('mempertahankan tujuan operasional tab %s', async (nomor, isi) => {
    const html = await renderGudang(TAB_NOMOR_KE_ID[nomor]);
    expect(html).toContain(isi);
    expect(html).not.toContain('Dasbor');
    expect(muatDasbor).not.toHaveBeenCalled();
  });

  it('mengalihkan tujuan nomor tab 1 lama ke struktur', async () => {
    expect(await renderGudang(TAB_NOMOR_KE_ID[1])).toContain('Isi struktur gudang');
  });
});
