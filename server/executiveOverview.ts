import { normalisasiManifest, tentukanAsalRekaman } from '../src/utils/dataOrigin';
import type { ExecutiveMetric, ExecutiveSummary } from '../src/types/executiveOverview';

type Entry = { value: unknown } | undefined;
type ReadEntry = (key: string) => Entry;

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validExecutivePeriod(from: unknown, to: unknown): from is string {
  return typeof from === 'string' && typeof to === 'string' &&
    validDate(from) && validDate(to) && from <= to;
}

export function buildExecutiveSummary(read: ReadEntry, from: string, to: string, revision: number): ExecutiveSummary {
  const manifest = normalisasiManifest(read('sistem_data_manifest')?.value);

  const records = (key: string): Record<string, unknown>[] | null => {
    const entry = read(key);
    if (!entry) return null;
    if (!Array.isArray(entry.value) ||
        entry.value.some((item) => !item || typeof item !== 'object' || Array.isArray(item))) {
      throw new Error(`Koleksi ${key} bukan daftar rekaman yang valid.`);
    }
    return (entry.value as Record<string, unknown>[])
      .filter((item) => tentukanAsalRekaman(key, item, manifest) !== 'dummy');
  };

  const period = (
    module: ExecutiveMetric['module'], label: string, description: string,
    key: string, dateField: string
  ): ExecutiveMetric => {
    const items = records(key);
    if (!items) return { module, label, description, kind: 'period', value: null, undated: 0 };
    let value = 0;
    let undated = 0;
    for (const item of items) {
      const raw = item[dateField];
      const date = typeof raw === 'string' ? raw.slice(0, 10) : '';
      if (!validDate(date)) {
        undated++;
      } else if (date >= from && date <= to) {
        value++;
      }
    }
    return { module, label, description, kind: 'period', value, undated };
  };

  const current = (
    module: ExecutiveMetric['module'], label: string, description: string, key: string
  ): ExecutiveMetric => {
    const items = records(key);
    return { module, label, description, kind: 'current', value: items?.length ?? null, undated: 0 };
  };

  const website = read('website_published');
  let websiteCount: number | null = null;
  if (website) {
    const snapshot = website.value;
    if (!snapshot || typeof snapshot !== 'object' || !('produk' in snapshot)) {
      throw new Error('Snapshot Website tidak valid.');
    }
    const products = (snapshot as { produk?: { item?: unknown } }).produk?.item;
    if (!Array.isArray(products)) throw new Error('Produk pada snapshot Website tidak valid.');
    websiteCount = products.length;
  }

  const metrics: ExecutiveMetric[] = [
    { module: 'website', label: 'Website', description: 'Produk pada snapshot Website terbit; bukan kunjungan.', kind: 'current', value: websiteCount, undated: 0 },
    period('sales-marketing', 'Sales & Marketing', 'Pesanan berdasarkan tanggal pesanan, termasuk semua status.', 'penjualan', 'tanggalPesanan'),
    period('gudang-logistik', 'Gudang & Logistik', 'Dokumen penerimaan berdasarkan tanggal terima.', 'gudang_penerimaan', 'tanggalTerima'),
    period('purchasing-procurement', 'Purchasing', 'PO berdasarkan tanggal PO, termasuk semua status.', 'purchase_order', 'tanggalPO'),
    current('product-catalog', 'Product Catalog', 'Produk master saat ini; bukan riwayat perubahan.', 'product_catalog'),
    period('qc-inspeksi', 'Quality Control', 'Inspeksi berdasarkan tanggal inspeksi.', 'inspeksi_qc', 'tanggalInspeksi'),
    period('teknisi-service', 'Layanan Teknis', 'Layanan berdasarkan tanggal jadwal, bukan tanggal selesai.', 'layanan_teknis', 'tanggalJadwal'),
    period('produksi-cpakb', 'Manufaktur', 'Bets berdasarkan tanggal mulai.', 'bets_produksi', 'tanggalMulai'),
    period('hrd-pelatihan', 'HRD & GA', 'Catatan absensi berdasarkan tanggal; bukan jumlah karyawan unik.', 'hris_absensi', 'tanggal'),
    period('master-database', 'Master Database (Documents)', 'Dokumen berdasarkan tanggal dokumen.', 'dokumen_internal_v1', 'tanggalDokumen'),
    period('it-traceability', 'IT & Traceability', 'Catatan audit aplikasi berdasarkan tanggal yang tersimpan; bukan seluruh aktivitas.', 'audit_trail', 'waktu'),
    current('gudang-logistik', 'Stok Gudang', 'Jumlah baris stok saat ini; bukan jumlah unit atau riwayat.', 'stok_gudang')
  ];

  return { from, to, generatedAt: new Date().toISOString(), revision, metrics };
}
