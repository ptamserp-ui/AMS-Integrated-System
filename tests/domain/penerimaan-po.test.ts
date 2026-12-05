import { describe, expect, it } from 'vitest';
import type { PurchaseOrderAlkes, TerimaBarang } from '../../src/types';
import { sisaPenerimaanPO } from '../../src/utils/penerimaanPO';
import { validasiPenerimaanPO } from '../../server/penerimaanPO';

const po: PurchaseOrderAlkes = {
  id: 'PO-REAL', nomorPO: 'PO/REAL', pemasokId: 'SUP-1', namaPemasok: 'Pemasok',
  tanggalPO: '2026-12-01', estimasiTiba: '2026-12-02', totalNilai: 1000,
  status: 'Disetujui Purchasing', catatanPJT: '', kodeSKU: 'SKU-1', jumlahUnit: 10
};

function penerimaan(id: string, diterima: number, ditolak = 0): TerimaBarang {
  return {
    id, nomorTerima: `GRN-${id}`, tanggalTerima: '2026-12-05',
    purchaseOrderId: po.id, nomorPurchaseOrder: po.nomorPO, namaPemasok: po.namaPemasok,
    statusMatching: diterima ? 'Cocok' : 'Ditolak Penerimaan',
    baris: [{
      kodeSKU: 'SKU-1', namaAlkes: 'Produk', nomorBatch: 'BATCH', tanggalKedaluwarsa: '2028-01-01',
      qtyDipesan: 10, qtyDiterima: diterima, qtyDitolak: ditolak, satuan: 'Unit',
      binTujuanId: 'BIN-1', alasanPenolakan: ditolak ? 'Rusak' : ''
    }],
    hasilQCMasuk: 'Karantina (Hold)', hasilUjiFungsi: 'Belum Diuji',
    butuhUjiFungsi: true, nomorLaporanQC: '', labelDicetak: false, rfidDitempel: false,
    sudahDipostingKeStok: false, petugas: 'Gudang', catatan: ''
  };
}

describe('validasi penerimaan parsial terhadap PO', () => {
  it('mengakumulasi barang diterima tanpa mengurangi sisa untuk barang ditolak', () => {
    const pertama = penerimaan('TRM-REAL-1', 4, 2);
    const kedua = penerimaan('TRM-REAL-2', 6);
    expect(sisaPenerimaanPO(po, [pertama])).toEqual({ ok: true, jumlah: 10, sisa: 6 });
    expect(validasiPenerimaanPO([], [pertama, kedua], [po], 'kepala_gudang', false)).toBeUndefined();
    expect(validasiPenerimaanPO([pertama], [pertama, penerimaan('TRM-REAL-3', 7)], [po], 'kepala_gudang', false))
      .toContain('melebihi sisa');
  });

  it('menahan PO lama atau riwayat yang tidak lengkap alih-alih mengarang sisa', () => {
    expect(sisaPenerimaanPO({ ...po, jumlahUnit: undefined }, [])).toMatchObject({ ok: false });
    expect(sisaPenerimaanPO({ ...po, kodeSKU: undefined }, [])).toMatchObject({ ok: false });
    const lama = penerimaan('TRM-REAL-1', 4);
    expect(sisaPenerimaanPO(po, [{ ...lama, baris: [] }])).toMatchObject({ ok: false });
    expect(sisaPenerimaanPO(po, [{ ...lama, purchaseOrderId: '' }])).toMatchObject({ ok: false });
    expect(sisaPenerimaanPO(po, [{ ...lama, nomorPurchaseOrder: 'PO-LAIN' }])).toMatchObject({ ok: false });
    expect(validasiPenerimaanPO([], [penerimaan('TRM-REAL-2', 1)], [{ ...po, status: 'Diajukan' }], 'kepala_gudang', false))
      .toContain('belum disetujui');
  });

  it('menolak pengubahan riwayat, keputusan QC palsu, ID ganda dan jumlah tidak valid', () => {
    const lama = penerimaan('TRM-REAL-1', 4);
    const ubah = { ...lama, baris: [{ ...lama.baris[0], qtyDiterima: 1 }] };
    expect(validasiPenerimaanPO([lama], [ubah], [po], 'kepala_gudang', false)).toContain('tidak dapat diubah');
    expect(validasiPenerimaanPO([lama], [], [po], 'kepala_gudang', false)).toContain('Penghapusan');
    expect(validasiPenerimaanPO([lama], [{ ...lama, hasilQCMasuk: 'Lolos (Released)' }], [po], 'kepala_gudang', false)).toContain('QC Officer');
    expect(validasiPenerimaanPO([lama], [{ ...lama, hasilQCMasuk: 'Lolos (Released)' }], [po], 'qc_officer', false)).toContain('nomor laporan');
    expect(validasiPenerimaanPO([lama], [{ ...lama, hasilQCMasuk: 'Lolos (Released)', nomorLaporanQC: 'QC-1', hasilUjiFungsi: 'Lolos Parameter Klinis' }], [po], 'qc_officer', false)).toBeUndefined();
    expect(validasiPenerimaanPO([], [lama, lama], [po], 'kepala_gudang', false)).toContain('duplikat');
    expect(validasiPenerimaanPO([], [penerimaan('TRM-REAL-2', -1)], [po], 'kepala_gudang', false)).toContain('tidak valid');
    expect(validasiPenerimaanPO([], [lama], [po], 'qc_officer', false)).toContain('Kepala Gudang');
  });
});
