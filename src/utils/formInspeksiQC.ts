import type { InspeksiQC } from '../types';

type DataInspeksi = Omit<InspeksiQC, 'id' | 'nomorLaporan'>;
type DrafInspeksi = Partial<DataInspeksi>;
const kondisiFisik: InspeksiQC['kondisiFisik'][] = ['Baik & Utuh', 'Kemasan Rusak', 'Label Tidak Jelas'];
const kebersihan: InspeksiQC['kebersihan'][] = ['Memenuhi Syarat', 'Tercemar'];
const keputusan: InspeksiQC['hasilPemeriksaan'][] = ['Lolos (Released)', 'Karantina (Hold)', 'Tolak (Rejected)'];

export function drafInspeksiQC(tanggal: string): DrafInspeksi {
  return {
    jenisInspeksi: 'Barang Masuk Gudang',
    namaBarang: '',
    nomorBatch: '',
    tanggalInspeksi: tanggal,
    inspektur: '',
    tanggalKedaluwarsa: '',
    catatanPJT: ''
  };
}

export function validasiInspeksiQC(draf: DrafInspeksi):
  | { ok: true; data: DataInspeksi }
  | { ok: false; pesan: string } {
  if (!draf.jenisInspeksi || !draf.namaBarang?.trim() || !draf.nomorBatch?.trim() ||
      !draf.inspektur?.trim() || !draf.tanggalInspeksi || !draf.tanggalKedaluwarsa) {
    return { ok: false, pesan: 'Lengkapi barang, batch, inspektur, dan tanggal pemeriksaan serta kedaluwarsa.' };
  }
  const jumlah = draf.jumlahDiperiksa;
  if (typeof jumlah !== 'number' || !Number.isSafeInteger(jumlah) || jumlah < 1) {
    return { ok: false, pesan: 'Jumlah diperiksa harus berupa bilangan bulat lebih dari nol.' };
  }
  if (!draf.kondisiFisik || !kondisiFisik.includes(draf.kondisiFisik) ||
      !draf.kebersihan || !kebersihan.includes(draf.kebersihan) ||
      !draf.hasilPemeriksaan || !keputusan.includes(draf.hasilPemeriksaan)) {
    return { ok: false, pesan: 'Pilih kondisi fisik, kebersihan, dan keputusan QC berdasarkan pemeriksaan.' };
  }
  return {
    ok: true,
    data: {
      jenisInspeksi: draf.jenisInspeksi,
      namaBarang: draf.namaBarang.trim(),
      nomorBatch: draf.nomorBatch.trim(),
      jumlahDiperiksa: jumlah,
      tanggalInspeksi: draf.tanggalInspeksi,
      inspektur: draf.inspektur.trim(),
      kondisiFisik: draf.kondisiFisik,
      kebersihan: draf.kebersihan,
      tanggalKedaluwarsa: draf.tanggalKedaluwarsa,
      hasilPemeriksaan: draf.hasilPemeriksaan,
      catatanPJT: draf.catatanPJT?.trim() ?? ''
    }
  };
}
