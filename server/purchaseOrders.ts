import type { PemasokAlkes, PurchaseOrderAlkes, RoleDefinition } from '../src/types';

export type SumberPengajuanPO = 'sales' | 'gudang' | 'purchasing';

export function bolehAjukanPO(role: RoleDefinition, sumber: SumberPengajuanPO): boolean {
  const resource = sumber === 'sales' ? 'sales-marketing'
    : sumber === 'gudang' ? 'gudang-logistik' : 'purchasing-procurement';
  const izin = role.permissions[resource] ?? [];
  return izin.includes('view') && izin.includes('create');
}

export function bolehUbahStatusPO(role: RoleDefinition): boolean {
  const izin = role.permissions['purchasing-procurement'] ?? [];
  return izin.includes('view') && izin.includes('approve');
}

export function validasiPenggantianPemasok(current: unknown, requested: unknown): string | undefined {
  if ((current !== undefined && !Array.isArray(current)) || !Array.isArray(requested)) {
    return 'Data pemasok harus berbentuk daftar.';
  }
  const ids = (items: unknown[]): Set<string> | undefined => {
    const hasil = new Set<string>();
    for (const item of items) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return undefined;
      const id = (item as { id?: unknown }).id;
      if (typeof id !== 'string' || !id || hasil.has(id)) return undefined;
      hasil.add(id);
    }
    return hasil;
  };
  const lama = ids(Array.isArray(current) ? current : []);
  const baru = ids(requested);
  if (!lama || !baru) return 'ID pemasok tidak valid atau duplikat.';
  if ([...lama].some((id) => !baru.has(id))) return 'Penghapusan pemasok melalui sinkronisasi tidak diizinkan.';
  return undefined;
}

function tanggalValid(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const tanggal = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(tanggal.getTime()) && tanggal.toISOString().slice(0, 10) === value;
}

export function buatPengajuanPO(
  input: unknown,
  suppliers: unknown,
  role: RoleDefinition,
  actorId: string
): { ok: true; po: PurchaseOrderAlkes } | { ok: false; message: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, message: 'Data pengajuan PO tidak valid.' };
  const data = input as Record<string, unknown>;
  const sumber = data.sumber;
  if (sumber !== 'sales' && sumber !== 'gudang' && sumber !== 'purchasing') {
    return { ok: false, message: 'Sumber pengajuan PO tidak valid.' };
  }
  if (!bolehAjukanPO(role, sumber)) return { ok: false, message: 'Akun tidak memiliki izin mengajukan PO dari modul ini.' };
  if (typeof data.id !== 'string' || !/^PO-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.id)) {
    return { ok: false, message: 'ID pengajuan PO tidak valid.' };
  }
  if (!tanggalValid(data.tanggalPO) || !tanggalValid(data.estimasiTiba) || data.estimasiTiba < data.tanggalPO ||
      typeof data.totalNilai !== 'number' || !Number.isSafeInteger(data.totalNilai) || data.totalNilai <= 0 ||
      typeof data.jumlahUnit !== 'number' || !Number.isSafeInteger(data.jumlahUnit) || data.jumlahUnit <= 0 ||
      typeof data.hargaSatuan !== 'number' || !Number.isSafeInteger(data.hargaSatuan) || data.hargaSatuan <= 0 ||
      data.totalNilai !== data.jumlahUnit * data.hargaSatuan ||
      typeof data.namaProduk !== 'string' || !data.namaProduk.trim() || data.namaProduk.length > 300 ||
      (data.kodeSKU !== undefined && (typeof data.kodeSKU !== 'string' || data.kodeSKU.length > 100)) ||
      typeof data.catatanPJT !== 'string' || !data.catatanPJT.trim() || data.catatanPJT.length > 2000) {
    return { ok: false, message: 'Tanggal, nilai, atau catatan pengajuan PO tidak valid.' };
  }
  if (!Array.isArray(suppliers)) return { ok: false, message: 'Data pemasok di server belum tersedia; sinkronkan pemasok terlebih dahulu.' };
  const pemasok = suppliers.find((item): item is PemasokAlkes =>
    Boolean(item && typeof item === 'object' && item.id === data.pemasokId &&
      item.statusAuditMutu === 'Terkualifikasi' && typeof item.namaPemasok === 'string' && item.namaPemasok.trim())
  );
  if (!pemasok) return { ok: false, message: 'Pemasok tidak ditemukan atau belum terkualifikasi di server.' };
  const nomor = data.id.slice(3).replaceAll('-', '').toUpperCase();
  return {
    ok: true,
    po: {
      id: data.id,
      nomorPO: `PO/AMS/${data.tanggalPO.slice(0, 7).replace('-', '/')}/${nomor}`,
      pemasokId: pemasok.id,
      namaPemasok: pemasok.namaPemasok,
      tanggalPO: data.tanggalPO,
      estimasiTiba: data.estimasiTiba,
      totalNilai: data.totalNilai,
      status: 'Diajukan',
      catatanPJT: data.catatanPJT.trim(),
      sumberPengajuan: sumber,
      pengajuId: actorId,
      namaProduk: data.namaProduk.trim(),
      ...(typeof data.kodeSKU === 'string' && data.kodeSKU.trim() ? { kodeSKU: data.kodeSKU.trim() } : {}),
      jumlahUnit: data.jumlahUnit,
      hargaSatuan: data.hargaSatuan
    }
  };
}

export function statusPOBerikutnya(status: PurchaseOrderAlkes['status']): PurchaseOrderAlkes['status'] | null {
  if (status === 'Diajukan') return 'Disetujui Purchasing';
  if (status === 'Disetujui Purchasing' || status === 'Disetujui PJT') return 'Dalam Pengiriman';
  if (status === 'Dalam Pengiriman') return 'Tiba di Gudang';
  return null;
}
