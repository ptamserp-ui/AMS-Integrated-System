import type { PurchaseOrderAlkes, TerimaBarang } from '../src/types';
import { buatManifestDefault, tentukanAsalRekaman } from '../src/utils/dataOrigin';
import { sisaPenerimaanPO } from '../src/utils/penerimaanPO';

const manifestDefault = buatManifestDefault();

export function validasiPenerimaanPO(
  current: unknown, requested: unknown, purchaseOrders: unknown,
  roleId: string, isHiddenDeveloper: boolean, allowInitialSeed = true
): string | undefined {
  if ((current !== undefined && !Array.isArray(current)) || !Array.isArray(requested)) {
    return 'Data penerimaan harus berupa daftar.';
  }
  const asMap = (data: unknown[]): Map<string, TerimaBarang> | undefined => {
    const result = new Map<string, TerimaBarang>();
    for (const item of data) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return undefined;
      const dokumen = item as TerimaBarang;
      if (typeof dokumen.id !== 'string' || !dokumen.id.trim() || result.has(dokumen.id)) return undefined;
      result.set(dokumen.id, dokumen);
    }
    return result;
  };
  const lama = asMap(current ?? []);
  const baru = asMap(requested);
  if (!lama || !baru) return 'ID penerimaan tidak valid atau duplikat; lakukan rekonsiliasi.';
  for (const [id, dokumen] of lama) {
    const revisi = baru.get(id);
    if (!revisi) return 'Penghapusan penerimaan melalui sinkronisasi tidak diizinkan.';
    for (const field of ['purchaseOrderId', 'nomorPurchaseOrder', 'namaPemasok', 'baris', 'butuhUjiFungsi'] as const) {
      if (JSON.stringify(dokumen[field]) !== JSON.stringify(revisi[field])) {
        return 'PO dan baris penerimaan yang tersimpan tidak dapat diubah melalui sinkronisasi.';
      }
    }
    const qcBerubah = (['hasilQCMasuk', 'hasilUjiFungsi', 'nomorLaporanQC', 'statusMatching'] as const)
      .some((field) => dokumen[field] !== revisi[field]);
    if (qcBerubah && roleId !== 'qc_officer' && !isHiddenDeveloper) {
      return 'Keputusan QC hanya dapat diubah oleh QC Officer.';
    }
    if (qcBerubah && revisi.hasilQCMasuk === 'Lolos (Released)' &&
        (typeof revisi.nomorLaporanQC !== 'string' || !revisi.nomorLaporanQC.trim() ||
          (revisi.butuhUjiFungsi && revisi.hasilUjiFungsi !== 'Lolos Parameter Klinis'))) {
      return 'QC released memerlukan nomor laporan dan uji fungsi yang diwajibkan harus lulus.';
    }
  }
  const riwayat = [...lama.values()];
  for (const [id, dokumen] of baru) {
    if (lama.has(id)) continue;
    if (allowInitialSeed && current === undefined && tentukanAsalRekaman('gudang_penerimaan', dokumen, manifestDefault) === 'dummy') {
      continue;
    }
    if (roleId !== 'kepala_gudang' && !isHiddenDeveloper) return 'Hanya Kepala Gudang dapat mencatat penerimaan baru.';
    if (!Array.isArray(purchaseOrders)) return 'Daftar PO server belum tersedia.';
    const po = (purchaseOrders as PurchaseOrderAlkes[]).find((item) => item?.id === dokumen.purchaseOrderId);
    if (!po || !['Disetujui Purchasing', 'Disetujui PJT', 'Dalam Pengiriman', 'Tiba di Gudang'].includes(po.status)) {
      return 'PO tidak ditemukan atau belum disetujui.';
    }
    const sisa = sisaPenerimaanPO(po, riwayat);
    if (!sisa.ok) return sisa.pesan;
    if (!Array.isArray(dokumen.baris) || dokumen.baris.length !== 1) return 'Penerimaan baru harus memiliki satu baris PO.';
    const baris = dokumen.baris[0];
    if (!baris || baris.kodeSKU !== po.kodeSKU || baris.qtyDipesan !== po.jumlahUnit ||
        !Number.isSafeInteger(baris.qtyDiterima) || baris.qtyDiterima < 0 ||
        !Number.isSafeInteger(baris.qtyDitolak) || baris.qtyDitolak < 0 ||
        (baris.qtyDiterima === 0 && baris.qtyDitolak === 0) ||
        (baris.qtyDitolak > 0 && (typeof baris.alasanPenolakan !== 'string' || !baris.alasanPenolakan.trim()))) {
      return 'SKU, jumlah atau alasan penolakan penerimaan tidak valid.';
    }
    if (baris.qtyDiterima > sisa.sisa) return `Jumlah diterima melebihi sisa PO (${sisa.sisa}).`;
    if (dokumen.nomorPurchaseOrder !== po.nomorPO || dokumen.namaPemasok !== po.namaPemasok ||
        dokumen.hasilQCMasuk !== 'Karantina (Hold)' || dokumen.hasilUjiFungsi !== 'Belum Diuji' ||
        dokumen.nomorLaporanQC !== '' || typeof dokumen.butuhUjiFungsi !== 'boolean' || dokumen.sudahDipostingKeStok ||
        dokumen.statusMatching !== (baris.qtyDiterima > 0 ? 'Cocok' : 'Ditolak Penerimaan')) {
      return 'Identitas PO atau status awal penerimaan tidak valid.';
    }
    riwayat.push(dokumen);
  }
  return undefined;
}
