import { describe, expect, it } from 'vitest';
import { buildExecutiveSummary, validExecutivePeriod } from '../../server/executiveOverview';
import { INITIAL_PENJUALAN } from '../../src/data/initialData';
import { bolehAksesExecutive } from '../../src/utils/autentikasi';

describe('ringkasan Executive Overview', () => {
  it('menampilkan menu hanya kepada Manajemen berizin dan Developer tersembunyi', () => {
    expect(bolehAksesExecutive({ peran: 'management', permissions: { overview: ['view'] } })).toBe(true);
    expect(bolehAksesExecutive({ peran: 'management', permissions: {} })).toBe(false);
    expect(bolehAksesExecutive({ peran: 'sales_manager', permissions: { overview: ['view'] } })).toBe(false);
    expect(bolehAksesExecutive({ peran: 'developer_it_support', permissions: {} })).toBe(false);
    expect(bolehAksesExecutive({ peran: 'developer_it_support', permissions: {}, isHiddenDeveloper: true })).toBe(true);
  });

  it('memvalidasi tanggal dan urutannya', () => {
    expect(validExecutivePeriod('2026-02-01', '2026-02-28')).toBe(true);
    expect(validExecutivePeriod('2026-02-29', '2026-03-01')).toBe(false);
    expect(validExecutivePeriod('2026-03-01', '2026-02-28')).toBe(false);
    expect(validExecutivePeriod(['2026-02-01'], '2026-02-28')).toBe(false);
  });

  it('memfilter periode secara inklusif, mengecualikan seed, dan membedakan sumber kosong dari tidak tersedia', () => {
    const data: Record<string, unknown> = {
      penjualan: [
        ...INITIAL_PENJUALAN,
        { id: 'real-1', tanggalPesanan: '2026-12-01', nama: 'Tidak boleh keluar' },
        { id: 'real-2', tanggalPesanan: '2026-12-31' },
        { id: 'real-3', tanggalPesanan: '2027-01-01' },
        { id: 'real-4', tanggalPesanan: 'tidak valid' }
      ],
      purchase_order: [],
      product_catalog: [{ id: 'catalog-1' }, { id: 'catalog-2' }]
    };
    const summary = buildExecutiveSummary(
      (key) => Object.hasOwn(data, key) ? { value: data[key] } : undefined,
      '2026-12-01', '2026-12-31', 9
    );
    expect(summary.metrics.find((metric) => metric.module === 'sales-marketing')).toMatchObject({ value: 2, undated: 1 });
    expect(summary.metrics.find((metric) => metric.module === 'purchasing-procurement')?.value).toBe(0);
    expect(summary.metrics.find((metric) => metric.module === 'qc-inspeksi')?.value).toBeNull();
    expect(summary.metrics.find((metric) => metric.module === 'product-catalog')).toMatchObject({ kind: 'current', value: 2 });
    expect(JSON.stringify(summary)).not.toContain('Tidak boleh keluar');
  });

  it('menolak sumber yang rusak alih-alih melaporkan nol', () => {
    expect(() => buildExecutiveSummary(
      (key) => key === 'penjualan' ? { value: {} } : undefined,
      '2026-12-01', '2026-12-31', 1
    )).toThrow('penjualan');
  });
});
