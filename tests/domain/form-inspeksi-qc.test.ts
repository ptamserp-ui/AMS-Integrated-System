import { describe, expect, it } from 'vitest';
import { drafInspeksiQC, validasiInspeksiQC } from '../../src/utils/formInspeksiQC';

describe('form inspeksi QC', () => {
  const tanggal = '2026-12-01';
  const lengkap = {
    ...drafInspeksiQC(tanggal),
    namaBarang: ' Produk uji ',
    nomorBatch: ' LOT-1 ',
    inspektur: ' Inspektur uji ',
    jumlahDiperiksa: 3,
    tanggalKedaluwarsa: '2028-01-01',
    kondisiFisik: 'Baik & Utuh' as const,
    kebersihan: 'Memenuhi Syarat' as const,
    hasilPemeriksaan: 'Lolos (Released)' as const
  };

  it('menolak draf tanpa data dan setiap hasil pemeriksaan eksplisit', () => {
    expect(validasiInspeksiQC(drafInspeksiQC(tanggal)).ok).toBe(false);
    for (const field of ['kondisiFisik', 'kebersihan', 'hasilPemeriksaan'] as const) {
      expect(validasiInspeksiQC({ ...lengkap, [field]: undefined })).toMatchObject({
        ok: false, pesan: expect.stringContaining('Pilih kondisi fisik')
      });
    }
    expect(validasiInspeksiQC({ ...lengkap, inspektur: '  ' }).ok).toBe(false);
    expect(validasiInspeksiQC({ ...lengkap, tanggalKedaluwarsa: '' }).ok).toBe(false);
  });

  it('menolak jumlah kosong, pecahan, nol dan nilai tidak aman', () => {
    for (const jumlah of [undefined, 0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(validasiInspeksiQC({ ...lengkap, jumlahDiperiksa: jumlah }).ok).toBe(false);
    }
  });

  it('menyimpan hasil dan identitas yang dimasukkan tanpa menciptakan catatan kelulusan', () => {
    expect(validasiInspeksiQC({ ...lengkap, hasilPemeriksaan: 'Tolak (Rejected)' })).toEqual({
      ok: true,
      data: {
        jenisInspeksi: 'Barang Masuk Gudang',
        namaBarang: 'Produk uji',
        nomorBatch: 'LOT-1',
        jumlahDiperiksa: 3,
        tanggalInspeksi: tanggal,
        inspektur: 'Inspektur uji',
        kondisiFisik: 'Baik & Utuh',
        kebersihan: 'Memenuhi Syarat',
        tanggalKedaluwarsa: '2028-01-01',
        hasilPemeriksaan: 'Tolak (Rejected)',
        catatanPJT: ''
      }
    });
  });
});
