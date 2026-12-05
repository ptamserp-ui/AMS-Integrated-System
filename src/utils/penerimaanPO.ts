import type { PurchaseOrderAlkes, TerimaBarang } from '../types';
import { buatManifestDefault, tentukanAsalRekaman } from './dataOrigin';

const manifestDefault = buatManifestDefault();

export function sisaPenerimaanPO(
  po: PurchaseOrderAlkes,
  penerimaan: readonly TerimaBarang[]
): { ok: true; sisa: number; jumlah: number } | { ok: false; pesan: string } {
  if (!Number.isSafeInteger(po.jumlahUnit) || !po.jumlahUnit || po.jumlahUnit <= 0 ||
      typeof po.kodeSKU !== 'string' || !po.kodeSKU.trim()) {
    return { ok: false, pesan: 'PO belum memiliki jumlah dan SKU yang valid; rekonsiliasi di Purchasing diperlukan.' };
  }
  let diterima = 0;
  for (const dokumen of penerimaan) {
    if (tentukanAsalRekaman('gudang_penerimaan', dokumen, manifestDefault) === 'dummy') continue;
    if (dokumen.purchaseOrderId !== po.id) {
      if (dokumen.nomorPurchaseOrder === po.nomorPO) {
        return { ok: false, pesan: 'Referensi PO pada riwayat penerimaan tidak konsisten; lakukan rekonsiliasi.' };
      }
      continue;
    }
    if (dokumen.nomorPurchaseOrder !== po.nomorPO) {
      return { ok: false, pesan: 'Nomor PO pada riwayat penerimaan tidak konsisten; lakukan rekonsiliasi.' };
    }
    if (!Array.isArray(dokumen.baris) || !dokumen.baris.length) {
      return { ok: false, pesan: 'Riwayat penerimaan PO tidak lengkap; lakukan rekonsiliasi.' };
    }
    for (const baris of dokumen.baris) {
      if (!baris || baris.kodeSKU !== po.kodeSKU || !Number.isSafeInteger(baris.qtyDiterima) || baris.qtyDiterima < 0) {
        return { ok: false, pesan: 'Riwayat penerimaan PO memiliki SKU atau jumlah tidak valid; lakukan rekonsiliasi.' };
      }
      diterima += baris.qtyDiterima;
      if (!Number.isSafeInteger(diterima) || diterima > po.jumlahUnit) {
        return { ok: false, pesan: 'Riwayat penerimaan melebihi jumlah PO; lakukan rekonsiliasi.' };
      }
    }
  }
  return { ok: true, sisa: po.jumlahUnit - diterima, jumlah: po.jumlahUnit };
}
