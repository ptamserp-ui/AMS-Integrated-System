import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INITIAL_IZIN_EDAR,
  INITIAL_JEJAK_PERGERAKAN,
  INITIAL_LOKASI_BIN,
  INITIAL_STOK_GUDANG,
  INITIAL_TERIMA_BARANG
} from '../../src/data/initialData';
import {
  INITIAL_COA,
  INITIAL_JURNAL_KEUANGAN,
  INITIAL_TETAPAN_PAJAK,
  INITIAL_VALUASI_BATCH
} from '../../src/data/seedKeuangan';
import { db } from '../../src/services/pocketbase';
import type { IzinEdarAlkes, JurnalKeuangan, RoleDefinition, TerimaBarang } from '../../src/types';
import { GENESIS_JURNAL, hashJurnal, verifikasiRantaiJurnal } from '../../src/utils/akuntansi';
import {
  bangunUlangRantaiJurnal,
  bangunUlangRantaiPergerakan,
  buatManifestDefault,
  kumpulkanIdSeedDiedit,
  saringHanyaDataUser,
  tentukanAsalRekaman
} from '../../src/utils/dataOrigin';
import { tambahJejakPergerakan, verifikasiRantaiHash } from '../../src/utils/gudang';
import { bolehAksesModul as bolehAksesModulUi, SEMUA_ID_MODUL } from '../../src/utils/hakAkses';
import { bolehAksesModul as bolehAksesModulSesi } from '../../src/utils/autentikasi';
import { ALL_TABS, DIVISION_ORDER, MAIN_MENU } from '../../src/components/layout/Navbar';
import {
  PUBLIC_SYNC_KEYS,
  ServerDataSyncStore,
  SyncVersionConflictError,
  canReadSyncKey,
  canDeleteSyncKey,
  canWriteSyncKey,
  filterSyncValueForRole,
  isLegacyRbacSyncKey,
  mapSyncKeyToResource
} from '../../server/dataSyncStore';
import { purgeDirectoryNonPreserved } from '../../scripts/purge-non-preserved-data';

class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  key(index: number): string | null {
    const keys = Array.from(this.store.keys());
    return keys[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

describe('dataOrigin.ts — klasifikasi asal data & penyaringan selektif', () => {
  describe('tinjauan kandidat dummy lokal', () => {
    const originalLocalStorage = globalThis.localStorage;

    beforeEach(() => {
      Object.defineProperty(globalThis, 'localStorage', {
        value: new MemoryStorage(), configurable: true, writable: true
      });
    });

    afterEach(() => {
      if (originalLocalStorage === undefined) Reflect.deleteProperty(globalThis, 'localStorage');
      else Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage, configurable: true, writable: true
      });
    });

    it('menampilkan seed identik dan diedit tanpa mengubah data atau memasukkan data baru', () => {
      const entries = [
        INITIAL_IZIN_EDAR[0],
        { ...INITIAL_IZIN_EDAR[1], keterangan: 'Diedit pengguna' },
        { ...INITIAL_IZIN_EDAR[0], id: 'INPUT-USER' }
      ];
      const original = JSON.stringify(entries);
      localStorage.setItem('ams_alkes_izin_edar', original);
      localStorage.setItem('ams_alkes_gudang_penerimaan', JSON.stringify([INITIAL_TERIMA_BARANG[0]]));
      const before = localStorage.length;

      const result = db.getTinjauanDataDummy();
      expect(result.kandidat).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: INITIAL_IZIN_EDAR[0].id, asal: 'dummy', dilindungi: false }),
        expect.objectContaining({ id: INITIAL_IZIN_EDAR[1].id, asal: 'user-diedit', dilindungi: false }),
        expect.objectContaining({ id: INITIAL_TERIMA_BARANG[0].id, asal: 'dummy', dilindungi: true })
      ]));
      expect(result.kandidat.some((item) => item.id === 'INPUT-USER')).toBe(false);
      expect(result.koleksiBelumTersedia).toBeGreaterThan(0);
      expect(localStorage.length).toBe(before);
      expect(localStorage.getItem('ams_alkes_izin_edar')).toBe(original);
    });

    it('menolak data lokal yang rusak alih-alih menyajikan daftar kosong', () => {
      localStorage.setItem('ams_alkes_izin_edar', '{invalid');
      expect(() => db.getTinjauanDataDummy()).toThrow();
      expect(localStorage.getItem('ams_alkes_izin_edar')).toBe('{invalid');
    });
  });

  it('membedakan rekaman dummy, user-diedit, dan user-baru secara akurat', () => {
    const manifest = buatManifestDefault();
    const dummyItem = { ...INITIAL_IZIN_EDAR[0] };
    const editedItem: IzinEdarAlkes = {
      ...INITIAL_IZIN_EDAR[0],
      keterangan: 'Diperbarui oleh PJT setelah verifikasi AKL'
    };
    const userNewItem: IzinEdarAlkes = {
      ...INITIAL_IZIN_EDAR[0],
      id: 'NIE-USER-001',
      nomorIzinEdar: 'KEMENKES RI AKL 99999999'
    };

    expect(tentukanAsalRekaman('izin_edar', dummyItem, manifest)).toBe('dummy');
    expect(tentukanAsalRekaman('izin_edar', editedItem, manifest)).toBe('user-diedit');
    expect(tentukanAsalRekaman('izin_edar', userNewItem, manifest)).toBe('user-baru');

    const detectedEditedIds = kumpulkanIdSeedDiedit('izin_edar', [dummyItem, editedItem, userNewItem]);
    expect(detectedEditedIds).toEqual([INITIAL_IZIN_EDAR[0].id]);
  });

  describe('db.pindahkanStokAntarBin() — hanya memindahkan saldo bebas', () => {
    const originalLocalStorage = globalThis.localStorage;

    beforeEach(() => {
      Object.defineProperty(globalThis, 'localStorage', {
        value: new MemoryStorage(),
        configurable: true,
        writable: true
      });
    });

    afterEach(() => {
      if (originalLocalStorage === undefined) {
        Reflect.deleteProperty(globalThis, 'localStorage');
      } else {
        Object.defineProperty(globalThis, 'localStorage', {
          value: originalLocalStorage,
          configurable: true,
          writable: true
        });
      }
    });

    it('menolak pemindahan yang akan mengambil unit yang sudah dipesan', () => {
      const binAsal = INITIAL_LOKASI_BIN[0];
      const binTujuan = INITIAL_LOKASI_BIN.find((bin) => bin.id !== binAsal.id && bin.zonaSuhu === binAsal.zonaSuhu);
      if (!binTujuan) throw new Error('fixture tidak memiliki bin tujuan dengan zona yang sama');

      db.saveLokasiBin([binAsal, binTujuan]);
      db.saveStokGudang([
        {
          ...INITIAL_STOK_GUDANG[0],
          id: 'TEST-MUTASI-RESERVED',
          binId: binAsal.id,
          gudangId: binAsal.gudangId,
          zonaSuhu: binAsal.zonaSuhu,
          satuan: binAsal.satuan,
          statusStok: 'AVAILABLE',
          jumlahStok: 10,
          qtyDipesan: 8
        }
      ]);

      const hasil = db.pindahkanStokAntarBin(
        'TEST-MUTASI-RESERVED',
        binTujuan.id,
        3,
        { pengguna: 'Kepala Gudang', peran: 'Operations & Technical' },
        new Date('2026-11-15T10:00:00.000Z')
      );

      expect(hasil).toMatchObject({ boleh: false });
      expect(hasil.keterangan).toContain('stok bebas 2');
      expect(db.getStokGudang()).toHaveLength(1);
      expect(db.getStokGudang()[0]).toMatchObject({ jumlahStok: 10, qtyDipesan: 8 });
    });

    it('mengizinkan pemindahan sampai batas stok bebas dan mempertahankan reservasi di bin asal', () => {
      const binAsal = INITIAL_LOKASI_BIN[0];
      const binTujuan = INITIAL_LOKASI_BIN.find((bin) => bin.id !== binAsal.id && bin.zonaSuhu === binAsal.zonaSuhu);
      if (!binTujuan) throw new Error('fixture tidak memiliki bin tujuan dengan zona yang sama');

      db.saveLokasiBin([binAsal, binTujuan]);
      db.saveStokGudang([
        {
          ...INITIAL_STOK_GUDANG[0],
          id: 'TEST-MUTASI-FREE',
          binId: binAsal.id,
          gudangId: binAsal.gudangId,
          zonaSuhu: binAsal.zonaSuhu,
          satuan: binAsal.satuan,
          statusStok: 'AVAILABLE',
          jumlahStok: 10,
          qtyDipesan: 8
        }
      ]);

      const hasil = db.pindahkanStokAntarBin(
        'TEST-MUTASI-FREE',
        binTujuan.id,
        2,
        { pengguna: 'Kepala Gudang', peran: 'Operations & Technical' },
        new Date('2026-11-15T10:00:00.000Z')
      );

      expect(hasil.boleh).toBe(true);
      expect(db.getStokGudang()).toHaveLength(2);
      expect(db.getStokGudang().find((stok) => stok.binId === binAsal.id)).toMatchObject({
        jumlahStok: 8,
        qtyDipesan: 8
      });
      expect(db.getStokGudang().find((stok) => stok.binId === binTujuan.id)).toMatchObject({
        jumlahStok: 2,
        qtyDipesan: 0
      });
    });
  });

  it('menggunakan kunci majemuk nomorBatch|kodeSKU untuk keuangan_valuasi_batch', () => {
    const manifest = buatManifestDefault();
    const seedVal = INITIAL_VALUASI_BATCH[0];
    expect(tentukanAsalRekaman('keuangan_valuasi_batch', seedVal, manifest)).toBe('dummy');

    const editedVal = { ...seedVal, asal: 'USER' as const, nilaiPerUnit: seedVal.nilaiPerUnit + 1000 };
    expect(tentukanAsalRekaman('keuangan_valuasi_batch', editedVal, manifest)).toBe('user-diedit');

    const userNewVal = {
      ...seedVal,
      nomorBatch: 'BATCH-USER-2026',
      asal: 'USER' as const
    };
    expect(tentukanAsalRekaman('keuangan_valuasi_batch', userNewVal, manifest)).toBe('user-baru');
  });

  it('mengabaikan perbedaan field terpakai pada gudang_bin dan memakai seededAuditIds pada audit_internal_iso', () => {
    const manifest = buatManifestDefault();
    manifest.seededAuditIds = ['AUD-SEED-001'];

    const binDenganTerpakaiBerubah = {
      ...INITIAL_LOKASI_BIN[0],
      terpakai: INITIAL_LOKASI_BIN[0].terpakai + 50
    };
    expect(tentukanAsalRekaman('gudang_bin', binDenganTerpakaiBerubah, manifest)).toBe('dummy');

    const binDieditNama = {
      ...INITIAL_LOKASI_BIN[0],
      labelLokasi: 'Rak Karantina Diubah User'
    };
    expect(tentukanAsalRekaman('gudang_bin', binDieditNama, manifest)).toBe('user-diedit');

    expect(tentukanAsalRekaman('audit_internal_iso', { id: 'AUD-SEED-001' }, manifest)).toBe('dummy');
    expect(tentukanAsalRekaman('audit_internal_iso', { id: 'AUD-USER-001' }, manifest)).toBe('user-baru');
  });

  it('saringHanyaDataUser menghormati pertahankanEditUser, pertahankanStrukturGudang, serta selalu menjaga master_sistem & konfigurasi_user', () => {
    const manifest = buatManifestDefault();
    const seedDummy = { ...INITIAL_IZIN_EDAR[0] };
    const seedEdited = { ...INITIAL_IZIN_EDAR[1], keterangan: 'Suntingan PJT' };
    const userCreated = { ...INITIAL_IZIN_EDAR[0], id: 'NIE-USER-NEW' };

    const keepEdited = saringHanyaDataUser(
      'izin_edar',
      [seedDummy, seedEdited, userCreated],
      manifest,
      { pertahankanEditUser: true }
    );
    expect(keepEdited.map((x) => x.id)).toEqual([seedEdited.id, userCreated.id]);

    const dropEdited = saringHanyaDataUser(
      'izin_edar',
      [seedDummy, seedEdited, userCreated],
      manifest,
      { pertahankanEditUser: false }
    );
    expect(dropEdited.map((x) => x.id)).toEqual([userCreated.id]);

    // Struktur gudang: dipertahankan jika pertahankanStrukturGudang = true
    const binList = [{ ...INITIAL_LOKASI_BIN[0] }];
    expect(
      saringHanyaDataUser('gudang_bin', binList, manifest, {
        pertahankanEditUser: true,
        pertahankanStrukturGudang: true
      })
    ).toHaveLength(1);
    expect(
      saringHanyaDataUser('gudang_bin', binList, manifest, {
        pertahankanEditUser: true,
        pertahankanStrukturGudang: false
      })
    ).toHaveLength(0);

    // Master sistem & konfigurasi user selalu utuh
    expect(saringHanyaDataUser('keuangan_coa', INITIAL_COA, manifest)).toHaveLength(INITIAL_COA.length);
    expect(saringHanyaDataUser('website_draft', [{ judul: 'Situs PT' }], manifest)).toHaveLength(1);
  });

  it('menyambung ulang rantai hash gudang_pergerakan dan keuangan_jurnal dari genesis dengan hasil valid 100%', () => {
    const pergerakanUser = tambahJejakPergerakan([...INITIAL_JEJAK_PERGERAKAN], {
      waktu: '2026-11-15 09:30',
      kodeSKU: INITIAL_JEJAK_PERGERAKAN[0].kodeSKU,
      namaAlkes: INITIAL_JEJAK_PERGERAKAN[0].namaAlkes,
      nomorBatch: 'BATCH-USER-MOV',
      dariBin: 'INBOUND',
      keBin: INITIAL_LOKASI_BIN[0].id,
      jumlah: 5,
      satuan: INITIAL_STOK_GUDANG[0].satuan,
      tipe: 'Penerimaan',
      pengguna: 'Staf Gudang',
      peran: 'Warehouse',
      dokumenRujukan: 'GRN-USER-001',
      alasan: 'Uji rantai pasca-purge'
    });
    // Ambil hanya baris user (index terakhir), lalu bangun ulang rantai dari genesis
    const sisaUser = [pergerakanUser[pergerakanUser.length - 1]];
    const rebuiltMov = bangunUlangRantaiPergerakan(sisaUser);
    const verifMov = verifikasiRantaiHash(rebuiltMov);
    expect(verifMov.utuh).toBe(true);
    expect(verifMov.mulaiDariGenesis).toBe(true);
    expect(verifMov.jumlahBaris).toBe(1);

    const baseJurnal = INITIAL_JURNAL_KEUANGAN[INITIAL_JURNAL_KEUANGAN.length - 1];
    const jurnalUser: JurnalKeuangan = {
      ...baseJurnal,
      id: 'JRN-USER-001',
      nomorJournal: 'JRN-2026-USER-001',
      hashSebelum: baseJurnal.hash,
      hash: hashJurnal(baseJurnal, baseJurnal.hash)
    };
    const rebuiltJrn = bangunUlangRantaiJurnal([jurnalUser]);
    expect(rebuiltJrn[0].hashSebelum).toBe(GENESIS_JURNAL);
    const verifJrn = verifikasiRantaiJurnal(rebuiltJrn);
    expect(verifJrn.valid).toBe(true);
    expect(verifJrn.sejakGenesis).toBe(true);
    expect(verifJrn.jumlahMata).toBe(1);
  });
});

describe('Pengiriman setelah Kemenkes RI diarsipkan', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: new MemoryStorage(), configurable: true, writable: true
    });
  });

  afterEach(() => {
    if (originalLocalStorage === undefined) {
      Reflect.deleteProperty(globalThis, 'localStorage');
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage, configurable: true, writable: true
      });
    }
  });

  it('mengirim pesanan e-Katalog dengan FEFO tanpa menambah atau mengubah antrean Kemenkes', () => {
    const acuan = new Date('2024-06-15T08:00:00');
    const pesanan = db.getPenjualan().find((s) => s.id === 'SO-2024-119');
    if (!pesanan) throw new Error('Fixture Sales Order tidak tersedia');
    db.savePenjualan([{ ...pesanan, jalurPenjualan: 'e-Katalog LKPP' }]);
    const arsip = structuredClone({
      lkpp: db.getSinkronisasiLkpp(),
      fhir: db.getKirimanSatuSehat(),
      eReport: db.getRiwayatEksporEReport()
    });
    const hasil = db.catatPengirimanSalesOrder(pesanan.id, acuan);
    expect(hasil.boleh).toBe(true);
    expect(db.getStokGudang().find((s) => s.id === 'STK-002')?.jumlahStok).toBe(41);
    expect(db.getSuratJalan().find((s) => s.penjualanId === pesanan.id)?.status).toBe('Terkirim');
    expect(db.getPenjualan().find((s) => s.id === pesanan.id)?.jalurPenjualan).toBe('e-Katalog LKPP');
    expect({
      lkpp: db.getSinkronisasiLkpp(),
      fhir: db.getKirimanSatuSehat(),
      eReport: db.getRiwayatEksporEReport()
    }).toEqual(arsip);
  });

  it('mencatat POD dan DELIVERED tanpa antrean e-Report atau mengubah penanda ekspor historis', () => {
    const acuan = new Date('2024-06-15T08:00:00');
    const sj = db.getSuratJalan().find((s) => s.id === 'SJT-003');
    if (!sj) throw new Error('Fixture Surat Jalan tidak tersedia');
    db.saveSuratJalan([{ ...sj, sudahEksporEReport: true }]);
    const arsip = structuredClone(db.getRiwayatEksporEReport());
    const hasil = db.unggahPodSuratJalan(
      sj.id, { buktiTerimaUrl: '/docs/pod/uji.pdf', namaPenerimaPod: 'Petugas Uji' }, undefined, acuan
    );
    expect(hasil).toMatchObject({ boleh: true, antreEReport: false });
    expect(db.getSuratJalan()[0]).toMatchObject({
      status: 'Diterima Penerima',
      namaPenerimaPod: 'Petugas Uji',
      buktiTerimaUrl: '/docs/pod/uji.pdf',
      sudahEksporEReport: true
    });
    expect(db.getRiwayatEksporEReport()).toEqual(arsip);
    expect(hasil.keterangan).not.toContain('e-Report');
  });
});

describe('db.releasePenerimaanKeStok() — valuasi penerimaan berbasis biaya aktual', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: new MemoryStorage(),
      configurable: true,
      writable: true
    });
  });

  afterEach(() => {
    if (originalLocalStorage === undefined) {
      Reflect.deleteProperty(globalThis, 'localStorage');
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true,
        writable: true
      });
    }
  });

  it('menolak posting langsung jika pencocokan PO belum selesai atau uji fungsi belum lulus', () => {
    const dokumen: TerimaBarang = {
      ...INITIAL_TERIMA_BARANG[0],
      id: 'TRM-GUARD-UJI',
      nomorTerima: 'GRN-GUARD-UJI',
      statusMatching: 'Selisih Jumlah',
      hasilQCMasuk: 'Lolos (Released)',
      butuhUjiFungsi: true,
      hasilUjiFungsi: 'Belum Diuji',
      sudahDipostingKeStok: false
    };
    db.saveStokGudang([]);
    db.saveJejakPergerakan([]);
    db.saveTerimaBarang([dokumen]);
    expect(db.releasePenerimaanKeStok(dokumen.id)).toMatchObject({ boleh: false, barisDiposting: 0 });

    db.saveTerimaBarang([{ ...dokumen, statusMatching: 'Cocok' }]);
    expect(db.releasePenerimaanKeStok(dokumen.id)).toMatchObject({ boleh: false, barisDiposting: 0 });
    expect(db.getStokGudang()).toEqual([]);
    expect(db.getJejakPergerakan()).toEqual([]);
  });

  it('melaporkan kegagalan penyimpanan lokal saat mencatat penerimaan', () => {
    const gagalSimpan = vi.spyOn(globalThis.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('Penyimpanan penuh');
    });
    try {
      expect(() => db.addTerimaBarang(INITIAL_TERIMA_BARANG[0])).toThrow('Penyimpanan penuh');
    } finally {
      gagalSimpan.mockRestore();
    }
  });

  it('menghitung moving weighted average dari harga beli dan tidak memasukkan ongkir', () => {
    const bin = { ...INITIAL_LOKASI_BIN[0], id: 'BIN-VALUASI-UJI', kapasitas: 10_000, terpakai: 0 };
    db.saveLokasiBin([bin]);
    db.saveStokGudang([]);
    db.saveTerimaBarang([]);
    db.saveJejakPergerakan([]);
    db.saveValuasiBatch([]);

    const buatDokumen = (nomor: string, batch: string, qty: number, harga: number, ongkir: number): TerimaBarang => ({
      id: `TRM-${nomor}`,
      nomorTerima: `GRN-${nomor}`,
      tanggalTerima: '2026-01-15',
      purchaseOrderId: `PO-${nomor}`,
      nomorPurchaseOrder: `PO/${nomor}`,
      namaPemasok: 'Pemasok Uji',
      biayaPengirimanIDR: ongkir,
      statusMatching: 'Cocok',
      baris: [{
        kodeSKU: 'SKU-VALUASI-UJI',
        namaAlkes: 'Produk Uji',
        nomorBatch: batch,
        tanggalKedaluwarsa: '2028-01-15',
        qtyDipesan: qty,
        qtyDiterima: qty,
        qtyDitolak: 0,
        satuan: 'Unit',
        binTujuanId: bin.id,
        alasanPenolakan: '',
        hargaBeliUnitIDR: harga
      }],
      hasilQCMasuk: 'Lolos (Released)',
      butuhUjiFungsi: false,
      hasilUjiFungsi: 'Lolos Parameter Klinis',
      nomorLaporanQC: '',
      labelDicetak: false,
      rfidDitempel: false,
      petugas: 'Kepala Gudang',
      catatan: ''
    });

    const pertama = buatDokumen('001', 'BATCH-VALUASI-01', 10, 100, 50_000);
    db.saveTerimaBarang([pertama]);
    expect(db.releasePenerimaanKeStok(pertama.id).boleh).toBe(true);

    const kedua = buatDokumen('002', 'BATCH-VALUASI-02', 10, 300, 75_000);
    db.saveTerimaBarang([kedua, pertama]);
    expect(db.releasePenerimaanKeStok(kedua.id).boleh).toBe(true);

    const valuasi = db.getValuasiBatch().filter((item) => item.kodeSKU === 'SKU-VALUASI-UJI');
    expect(valuasi.map((item) => item.nilaiPerUnit)).toEqual([200, 200]);
    expect(valuasi.every((item) => item.asal === 'ASLI' && item.metode === 'Rata-rata Tertimbang')).toBe(true);
  });
});

describe('db.purgeDummyData() & db.pulihkanDataDummy() — isolasi localStorage end-to-end', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: new MemoryStorage(),
      configurable: true,
      writable: true
    });

  });

  afterEach(() => {
    if (originalLocalStorage === undefined) {
      Reflect.deleteProperty(globalThis, 'localStorage');
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true,
        writable: true
      });
    }
  });

  it('melaporkan kegagalan penyimpanan lokal Product Catalog', () => {
    const storage = vi.spyOn(globalThis.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('Penyimpanan penuh');
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(() => db.simpanProdukKatalog([])).toThrow('Penyimpanan penuh');
    } finally {
      storage.mockRestore();
      log.mockRestore();
    }
  });

  it('membersihkan dummy sambil mempertahankan data user baru, editan user, master sistem, konfigurasi situs, & membangun ulang hash chain + kapasitas bin', async () => {
    // 1. Pastikan benih awal termuat
    expect(db.getIzinEdar().length).toBeGreaterThan(0);
    expect(db.getCoA().length).toBe(INITIAL_COA.length);
    expect(db.getTetapanPajak().length).toBe(INITIAL_TETAPAN_PAJAK.length);

    // 2. Simulasikan input user: tambah 1 Izin Edar baru + edit 1 Izin Edar bawaan
    const userIzinBaru: IzinEdarAlkes = {
      ...INITIAL_IZIN_EDAR[0],
      id: 'NIE-USER-REAL-01',
      namaAlkes: 'Ventilator ICU Seri User',
      nomorIzinEdar: 'KEMENKES RI AKL 88888888'
    };
    const izinSekarang = db.getIzinEdar();
    const izinDiedit = { ...izinSekarang[0], keterangan: 'Verifikasi resmi PJT' };
    db.saveIzinEdar([userIzinBaru, izinDiedit, ...izinSekarang.slice(1)]);

    // 3. Tambahkan stok user pada bin pertama & pergerakan user
    const targetBin = INITIAL_LOKASI_BIN[0];
    const stokSekarang = db.getStokGudang();
    db.saveStokGudang([
      ...stokSekarang,
      {
        ...stokSekarang[0],
        id: 'STK-USER-REAL-01',
        nomorBatch: 'BTH-USER-99',
        jumlahStok: 12,
        binId: targetBin.id,
        gudangId: targetBin.gudangId
      }
    ]);

    const movUserList = tambahJejakPergerakan(db.getJejakPergerakan(), {
      waktu: '2026-11-15 10:15',
      kodeSKU: INITIAL_STOK_GUDANG[0].kodeSKU,
      namaAlkes: INITIAL_STOK_GUDANG[0].namaAlkes,
      nomorBatch: 'BTH-USER-99',
      dariBin: 'INBOUND',
      keBin: targetBin.id,
      jumlah: 12,
      satuan: INITIAL_STOK_GUDANG[0].satuan,
      tipe: 'Penerimaan',
      pengguna: 'Kepala Gudang',
      peran: 'Warehouse',
      dokumenRujukan: 'GRN-REAL-001',
      alasan: 'Penerimaan riil user'
    });
    db.saveJejakPergerakan(movUserList);

    // 4. Tambahkan jurnal user di akhir rantai jurnal pada periode terbuka (2024-06)
    const jrnList = db.getJurnalKeuangan();
    const lastJrn = jrnList[jrnList.length - 1];
    const tambahRes = db.tambahJurnalKeuangan(
      {
        nomorJournal: 'JRN-2024-REAL-01',
        tanggalTransaksi: '2024-06-20',
        periode: '2024-06',
        sumberRujukan: lastJrn.sumberRujukan,
        idRujukan: 'DOC-USER-01',
        uraian: 'Jurnal operasional user',
        baris: lastJrn.baris,
        status: 'Posted',
        dibuatOleh: 'Finance Lead',
        peranPembuat: 'Finance',
        tanggalPosting: '2024-06-20'
      },
      {
        langsungPosting: true,
        tanggalPosting: '2024-06-20',
        petugas: 'Finance Lead',
        peran: 'Finance'
      }
    );
    expect(tambahRes.jurnal).not.toBeNull();
    const idJurnalUser = tambahRes.jurnal!.id;
    const financeArchiveSebelumPurge = {
      transaksi: db.getTransaksi(),
      jurnal: db.getJurnalKeuangan(),
      valuasi: db.getValuasiBatch(),
      ringkasanKeys: db.getRingkasanAsalData().koleksi.map((item) => item.key)
    };
    expect(financeArchiveSebelumPurge.ringkasanKeys).not.toContain('transaksi');
    expect(financeArchiveSebelumPurge.ringkasanKeys).not.toContain('keuangan_jurnal');

    // 5. Simpan konfigurasi user (katalog & situs web)
    db.saveCatalogSettings({ judulKatalog: 'Katalog Resmi User 2026' });
    db.setSettingJson('quotation_identitas_v1', { namaPerusahaan: 'PT User Medika' });
    const katalogAsli = JSON.stringify([{ id: 'produk-asli', nama: 'Produk Asli', varianSku: [] }]);
    const drafAsli = JSON.stringify({ judul: 'Website Asli' });
    localStorage.setItem('ams_alkes_product_catalog', katalogAsli);
    localStorage.setItem('ams_alkes_website_draft', drafAsli);

    // 6. Pantau notifikasi reaktif db.subscribe saat purge berjalan
    let notifikasiIzin = 0;
    let notifikasiAll = 0;
    const unsubIzin = db.subscribe('izin_edar', () => {
      notifikasiIzin += 1;
    });
    const unsubAll = db.subscribe('all', () => {
      notifikasiAll += 1;
    });

    // 7. Jalankan selective purge (mempertahankan edit user + struktur gudang)
    const hasilPurge = await db.purgeDummyData({
      pertahankanEditUser: true,
      pertahankanStrukturGudang: true,
      pelaku: 'PJT Resmi',
      peran: 'PJT'
    });

    unsubIzin();
    unsubAll();

    expect(hasilPurge.ok).toBe(true);
    expect(localStorage.getItem('ams_alkes_product_catalog')).toBe(katalogAsli);
    expect(localStorage.getItem('ams_alkes_website_draft')).toBe(drafAsli);
    expect(hasilPurge.terhapusDummy).toBeGreaterThan(0);
    expect(notifikasiIzin).toBeGreaterThan(0);
    expect(notifikasiAll).toBeGreaterThan(0);

    // Manifest terupdate
    const manifest = db.getManifestData();
    expect(manifest.dummyDihapus).toBe(true);
    expect(manifest.dummyDihapusOleh).toBe('PJT Resmi');

    // Izin edar hanya menyisakan user baru + editan user
    const izinPascaPurge = db.getIzinEdar();
    expect(izinPascaPurge.map((x) => x.id)).toEqual(['NIE-USER-REAL-01', INITIAL_IZIN_EDAR[0].id]);

    // Koleksi tanpa input user kosong dan TIDAK re-seed zombie saat dipanggil berulang kali
    expect(db.getKaryawanHRIS()).toEqual([]);
    expect(db.getKaryawanHRIS()).toEqual([]);
    expect(db.getAuditInternal()).toEqual([]);

    // Audit trail tetap mencatat minimal log purge resmi
    expect(db.getAuditTrail().some((l) => l.nomorReferensi.startsWith('PURGE-'))).toBe(true);

    // Kapasitas terpakai bin dihitung ulang dari stok user tersisa (12 unit pada targetBin.id)
    const binPascaPurge = db.getLokasiBin().find((b) => b.id === targetBin.id);
    expect(binPascaPurge?.terpakai).toBe(12);

    // Rantai hash pergerakan dibangun ulang; data dan jurnal arsip tetap tidak berubah.
    const verifMov = verifikasiRantaiHash(db.getJejakPergerakan());
    expect(verifMov.utuh).toBe(true);
    expect(verifMov.mulaiDariGenesis).toBe(true);
    expect(db.getJejakPergerakan().map((m) => m.dokumenRujukan)).toEqual(['GRN-REAL-001']);

    const verifJrn = verifikasiRantaiJurnal(db.getJurnalKeuangan());
    expect(verifJrn.valid).toBe(true);
    expect(verifJrn.sejakGenesis).toBe(true);
    expect(db.getJurnalKeuangan()).toEqual(financeArchiveSebelumPurge.jurnal);
    expect(db.getTransaksi()).toEqual(financeArchiveSebelumPurge.transaksi);
    expect(db.getValuasiBatch()).toEqual(financeArchiveSebelumPurge.valuasi);
    expect(db.getJurnalKeuangan().some((j) => j.id === idJurnalUser)).toBe(true);

    // Master sistem & konfigurasi user tetap utuh 100%
    expect(db.getCoA().length).toBe(INITIAL_COA.length);
    expect(db.getTetapanPajak().length).toBe(INITIAL_TETAPAN_PAJAK.length);
    expect(db.getPeriodeBuku().some((p) => p.status === 'Terbuka')).toBe(true);
    expect(db.getCatalogSettings({ judulKatalog: '' })).toEqual({
      judulKatalog: 'Katalog Resmi User 2026'
    });
    expect(db.getSettingJson<{ namaPerusahaan: string }>('quotation_identitas_v1')?.namaPerusahaan).toBe(
      'PT User Medika'
    );

    // 8. Pulihkan kembali data dummy dan verifikasi kondisi kembali normal
    const hasilRestore = await db.pulihkanDataDummy('PJT Resmi', 'PJT');
    expect(hasilRestore.ok).toBe(true);
    expect(db.getManifestData().dummyDihapus).toBe(false);
    expect(db.getIzinEdar().length).toBe(INITIAL_IZIN_EDAR.length);
    expect(db.getTransaksi()).toEqual(financeArchiveSebelumPurge.transaksi);
    expect(db.getJurnalKeuangan()).toEqual(financeArchiveSebelumPurge.jurnal);
    expect(db.getValuasiBatch()).toEqual(financeArchiveSebelumPurge.valuasi);
    expect(db.getCatalogSettings({ judulKatalog: '' })).toEqual({
      judulKatalog: 'Katalog Resmi User 2026'
    });
  });

  it('membatalkan purge lokal saat server menolak versi basi tanpa mengantrekan overwrite', async () => {
    const storage = globalThis.localStorage as MemoryStorage;
    db.saveIzinEdar([
      ...INITIAL_IZIN_EDAR,
      { ...INITIAL_IZIN_EDAR[0], id: 'NIE-LOCAL-DRAFT', nomorIzinEdar: 'KEMENKES RI AKL 12345678' }
    ]);
    const beforeIzinEdar = db.getIzinEdar();
    storage.setItem('ams_alkes_sesi_login_v2', JSON.stringify({
      token: 'test-token',
      expiresAt: new Date(Date.now() + 60_000).toISOString()
    }));
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: 'SYNC_VERSION_CONFLICT',
      pesan: 'Data berubah di server.'
    }), { status: 409, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', request);

    try {
      const result = await db.purgeDummyData();
      expect(result.ok).toBe(false);
      expect(result.pesan).toContain('Data berubah di server.');
      expect(db.getIzinEdar()).toEqual(beforeIzinEdar);
      expect(db.hasPendingOfflineChanges()).toBe(false);

      const payload = JSON.parse(String(request.mock.calls[0][1]?.body)) as {
        updates: Record<string, unknown>;
        expectedVersions: Record<string, number>;
      };
      expect(Object.keys(payload.expectedVersions).sort()).toEqual(Object.keys(payload.updates).sort());
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('ServerDataSyncStore & otorisasi kunci sinkronisasi server', () => {
  const tempDirs: string[] = [];

  function createTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ams-sync-test-'));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each([
    '{invalid json',
    'null',
    '{"entries":[]}',
    '{"entries":{"website_draft":null}}',
    '{"revision":"invalid","entries":{}}'
  ])('menolak state sinkronisasi rusak tanpa menimpa berkas: %s', (content) => {
    const dir = createTempDir();
    const file = path.join(dir, 'app-state.json');
    fs.writeFileSync(file, content);
    expect(() => new ServerDataSyncStore(dir)).toThrow(/(rusak|tidak valid)/);
    expect(fs.readFileSync(file, 'utf8')).toBe(content);
    expect(fs.existsSync(`${file}.tmp`)).toBe(false);
  });

  it('menolak state yang tidak dapat dibaca dan tetap membuat state baru saat belum ada', () => {
    const dir = createTempDir();
    const file = path.join(dir, 'app-state.json');
    fs.mkdirSync(file);
    expect(() => new ServerDataSyncStore(dir)).toThrow(/Gagal membaca State sinkronisasi/);
    expect(fs.statSync(file).isDirectory()).toBe(true);

    const freshDir = createTempDir();
    const store = new ServerDataSyncStore(freshDir);
    store.setKey('website_draft', { judul: 'Draf tersimpan' }, 'admin');
    expect(new ServerDataSyncStore(freshDir).getEntry('website_draft')?.value).toEqual({ judul: 'Draf tersimpan' });
  });

  it('tidak membuat state kosong ketika state hilang dan file sementara masih ada', () => {
    const dir = createTempDir();
    const file = path.join(dir, 'app-state.json');
    const pending = `${file}.tmp`;
    const content = '{"entries":{"draft":"pending"}}';
    fs.writeFileSync(pending, content);

    expect(() => new ServerDataSyncStore(dir)).toThrow(/hilang.*berkas sementara/);
    expect(fs.existsSync(file)).toBe(false);
    expect(fs.readFileSync(pending, 'utf8')).toBe(content);
  });

  it('tidak menimpa file sementara yang belum direkonsiliasi saat menulis state', () => {
    const dir = createTempDir();
    const store = new ServerDataSyncStore(dir);
    store.setKey('website_draft', { judul: 'Semula' }, 'admin');
    const pending = path.join(dir, 'app-state.json.tmp');
    const content = '{"belumDirekonsiliasi":true}';
    fs.writeFileSync(pending, content);

    expect(() => store.setKey('website_draft', { judul: 'Baru' }, 'admin')).toThrow();
    expect(store.getEntry('website_draft')?.value).toEqual({ judul: 'Semula' });
    expect(new ServerDataSyncStore(dir).getEntry('website_draft')?.value).toEqual({ judul: 'Semula' });
    expect(fs.readFileSync(pending, 'utf8')).toBe(content);
  });

  it('membaca state lama tanpa version dan revision tingkat teratas', () => {
    const dir = createTempDir();
    fs.writeFileSync(path.join(dir, 'app-state.json'), JSON.stringify({
      entries: {
        website_draft: { value: { judul: 'Draf lama' }, version: 1, updatedAt: '2026-01-01', updatedBy: 'admin' }
      }
    }));
    const store = new ServerDataSyncStore(dir);
    expect(store.getRevision()).toBe(0);
    expect(store.getEntry('website_draft')?.value).toEqual({ judul: 'Draf lama' });
  });

  it('membandingkan versi sebelum mutasi batch dan mempertahankan versi tombstone setelah hapus', () => {
    const dir = createTempDir();
    const store = new ServerDataSyncStore(dir);
    store.setKey('website_draft', { judul: 'Awal' }, 'admin', 0);

    expect(() => store.setKey('website_draft', { judul: 'Basi' }, 'admin', 0))
      .toThrow(SyncVersionConflictError);
    expect(() => store.setBatch(
      { website_draft: { judul: 'Basi' }, website_content_v: 1 },
      [],
      'admin',
      { website_draft: 0, website_content_v: 0 }
    )).toThrow(SyncVersionConflictError);
    expect(store.getEntry('website_content_v')).toBeUndefined();
    expect(store.getEntry('website_draft')?.value).toEqual({ judul: 'Awal' });

    store.deleteKey('website_draft', 1);
    expect(store.getVersions(['website_draft'])).toEqual({ website_draft: 2 });
    const reloaded = new ServerDataSyncStore(dir);
    expect(reloaded.getVersions(['website_draft'])).toEqual({ website_draft: 2 });
    expect(reloaded.setKey('website_draft', { judul: 'Buat ulang' }, 'admin', 2).entry.version).toBe(3);
  });

  it('setBatch menulis pembaruan dan penghapusan secara atomik, memelihara versi, delta query, dan persistensi disk', () => {
    const dir = createTempDir();
    const store = new ServerDataSyncStore(dir);

    const res1 = store.setBatch(
      {
        izin_edar: [{ id: 'NIE-1' }],
        website_published: { isPublished: true, hero: { imageUrl: 'media:hero-1' } },
        website_draft: { heroTitle: 'Draf privat' },
        website_media_v1: [{ id: 'hero-1', dataUrl: 'data:image/png;base64,abc' }],
        'kunci tidak valid!': { ignored: true }
      },
      [],
      'pjt.admin'
    );

    expect(res1.revision).toBe(1);
    expect(Object.keys(res1.updated)).toEqual([
      'izin_edar',
      'website_published',
      'website_draft',
      'website_media_v1'
    ]);
    expect(res1.updated.izin_edar.version).toBe(1);
    expect(res1.updated.izin_edar.updatedBy).toBe('pjt.admin');

    // Endpoint publik hanya mengembalikan konten terbit; draf dan galeri diambil secara privat/on-demand.
    const publicState = store.getPublicState();
    expect(Object.keys(publicState.entries)).toEqual(['website_published']);
    expect(PUBLIC_SYNC_KEYS.has('izin_edar')).toBe(false);
    expect(publicState.entries.website_draft).toBeUndefined();
    expect(publicState.entries.website_media_v1).toBeUndefined();
    expect(store.getEntry('website_media_v1')?.value).toEqual([
      { id: 'hero-1', dataUrl: 'data:image/png;base64,abc' }
    ]);
    expect(store.getPublicWebsiteMedia('hero-1', publicState.entries.website_published.value)).toMatchObject({
      contentType: 'image/png',
      bytes: Buffer.from('abc', 'base64')
    });
    expect(store.getPublicWebsiteMedia('hero-1', { isPublished: false, hero: { imageUrl: 'media:hero-1' } })).toBeNull();
    expect(store.getPublicWebsiteMedia('unpublished', publicState.entries.website_published.value)).toBeNull();

    // Delta query dengan sinceVersionMap hanya mengembalikan entri yang lebih baru
    const res2 = store.setBatch(
      { izin_edar: [{ id: 'NIE-1' }, { id: 'NIE-2' }] },
      ['website_published'],
      'pjt.admin'
    );
    expect(res2.revision).toBe(2);
    expect(res2.updated.izin_edar.version).toBe(2);
    expect(res2.deleted).toEqual(['website_published']);

    const delta = store.getAllState({ izin_edar: 1, website_draft: 1, website_media_v1: 1 });
    expect(Object.keys(delta.entries)).toEqual(['izin_edar']);
    expect(delta.entries.izin_edar.version).toBe(2);

    // Instansiasi ulang dari disk memastikan persistensi atomik tetap utuh
    const reloaded = new ServerDataSyncStore(dir);
    expect(reloaded.getRevision()).toBe(2);
    expect(reloaded.hasKey('izin_edar')).toBe(true);
    expect(reloaded.hasKey('website_published')).toBe(false);
    expect((reloaded.getAllState().entries.izin_edar.value as unknown[]).length).toBe(2);
  });

  it('resetAll mempertahankan Finance, katalog dan CMS serta menghapus koleksi lain', () => {
    const dir = createTempDir();
    const store = new ServerDataSyncStore(dir);
    const financialData = [{ id: 'JRN-ARCHIVE-001', nilai: 123 }];
    store.setBatch(
      {
        keuangan_jurnal: financialData, transaksi: [{ id: 'TRX-ARCHIVE-001' }],
        website_draft: { judul: 'Draf' }, website_content_v: 1,
        product_catalog: [{ id: 'produk-asli' }], catalog_settings_v1: { aktif: true },
        sales_prospek: [{ id: 'hapus' }]
      },
      [],
      'admin'
    );
    const expectedRevision = store.getRevision();
    const financeVersion = store.getVersions(['keuangan_jurnal']).keuangan_jurnal;

    expect(store.resetAll(expectedRevision)).toBe(expectedRevision + 1);
    const reloaded = new ServerDataSyncStore(dir);
    expect(reloaded.getEntry('keuangan_jurnal')?.value).toEqual(financialData);
    expect(reloaded.getVersions(['keuangan_jurnal']).keuangan_jurnal).toBe(financeVersion);
    expect(reloaded.getEntry('transaksi')?.value).toEqual([{ id: 'TRX-ARCHIVE-001' }]);
    expect(reloaded.getEntry('website_draft')?.value).toEqual({ judul: 'Draf' });
    expect(reloaded.getEntry('website_content_v')?.value).toBe(1);
    expect(reloaded.getEntry('product_catalog')?.value).toEqual([{ id: 'produk-asli' }]);
    expect(reloaded.getEntry('catalog_settings_v1')?.value).toEqual({ aktif: true });
    expect(reloaded.getEntry('sales_prospek')).toBeUndefined();
  });

  it('kegagalan menyimpan batch draf tidak mengubah state di memori maupun di disk', () => {
    const dir = createTempDir();
    const store = new ServerDataSyncStore(dir);
    store.setBatch({ website_draft: { judul: 'Semula' }, website_content_v: 1 }, [], 'admin');
    const sebelum = store.getAllState();
    const tmp = path.join(dir, 'app-state.json.tmp');
    fs.mkdirSync(tmp);
    try {
      expect(() => store.setBatch({ website_draft: { judul: 'Baru' } }, ['website_content_v'], 'admin')).toThrow();
      expect(store.getAllState()).toEqual(sebelum);
      expect(new ServerDataSyncStore(dir).getAllState()).toEqual(sebelum);
    } finally {
      fs.rmdirSync(tmp);
    }
  });

  it('mempertahankan PO, pemasok dan penerimaan saat reset dan hydrate cloud', () => {
    const dir = createTempDir();
    const store = new ServerDataSyncStore(dir);
    const po = [{ id: 'PO-TERCATAT', status: 'Diajukan' }];
    const pemasok = [{ id: 'SUP-TERCATAT' }];
    const penerimaan = [{ id: 'TRM-TERCATAT' }];
    store.setBatch({ purchase_order: po, pemasok, gudang_penerimaan: penerimaan }, [], 'purchasing');
    const versions = store.getVersions(['purchase_order', 'pemasok', 'gudang_penerimaan']);
    expect(store.hydrateFromCloud({
      purchase_order: { value: [{ id: 'PO-LAMA', status: 'Tiba di Gudang' }], version: 999, updatedAt: '2099-01-01T00:00:00.000Z' },
      gudang_penerimaan: { value: [], version: 999, updatedAt: '2099-01-01T00:00:00.000Z' }
    }).appliedKeys).toEqual([]);
    store.resetAll(store.getRevision());
    const reloaded = new ServerDataSyncStore(dir);
    expect(reloaded.getEntry('purchase_order')?.value).toEqual(po);
    expect(reloaded.getEntry('pemasok')?.value).toEqual(pemasok);
    expect(reloaded.getEntry('gudang_penerimaan')?.value).toEqual(penerimaan);
    expect(reloaded.getVersions(['purchase_order', 'pemasok', 'gudang_penerimaan'])).toEqual(versions);
  });

  it('mapSyncKeyToResource, canWriteSyncKey, dan canDeleteSyncKey menegakkan batas RBAC dengan tepat', () => {
    expect(mapSyncKeyToResource('izin_edar')).toBe('ra-pjt');
    expect(mapSyncKeyToResource('keuangan_jurnal')).toBe('finance-akuntansi');
    expect(mapSyncKeyToResource('gudang_pergerakan')).toBe('gudang-mutasi');
    expect(mapSyncKeyToResource('gudang_penerimaan')).toBe('gudang-penerimaan');
    expect(mapSyncKeyToResource('hris_karyawan')).toBe('hrd-pelatihan');
    expect(mapSyncKeyToResource('website_published')).toBe('website');
    expect(mapSyncKeyToResource('sistem_data_manifest')).toBe('it-traceability');

    const roleGudangTerbatas: RoleDefinition = {
      id: 'staf_gudang_terbatas',
      name: 'Staf Gudang Terbatas',
      description: 'Hanya baca dan tambah data gudang tanpa hapus atau terbit situs',
      isSystem: false,
      permissions: {
        'gudang-logistik': ['view'],
        'gudang-mutasi': ['view', 'create'],
        website: ['view', 'update']
      },
      updatedAt: '2026-11-15T00:00:00.000Z'
    };

    // Write stock requires the dedicated mutation permission; system keys stay automatic.
    expect(canWriteSyncKey(roleGudangTerbatas, 'stok_gudang')).toBe(true);
    expect(canWriteSyncKey(roleGudangTerbatas, 'gudang_penerimaan')).toBe(false);
    expect(canWriteSyncKey(roleGudangTerbatas, 'audit_trail')).toBe(true);
    expect(canWriteSyncKey(roleGudangTerbatas, 'sistem_data_manifest')).toBe(true);

    // website_published membutuhkan izin 'publish'
    expect(canWriteSyncKey(roleGudangTerbatas, 'website_draft')).toBe(true);
    expect(canWriteSyncKey(roleGudangTerbatas, 'website_published')).toBe(false);

    // Tidak boleh tulis modul keuangan maupun menghapus key gudang jika hanya punya ['view', 'create']
    expect(canWriteSyncKey(roleGudangTerbatas, 'keuangan_jurnal')).toBe(false);
    expect(canDeleteSyncKey(roleGudangTerbatas, 'stok_gudang')).toBe(false);

    const qcRole: RoleDefinition = {
      ...roleGudangTerbatas,
      permissions: { 'gudang-penerimaan': ['view', 'update'] }
    };
    expect(canWriteSyncKey(qcRole, 'gudang_penerimaan')).toBe(true);
    expect(canDeleteSyncKey(qcRole, 'gudang_penerimaan')).toBe(false);
  });

  it('mengarsipkan Finance dari navigasi dan menolak akses serta perubahan sinkronisasi tanpa menghapus bacaan historis', () => {
    expect(SEMUA_ID_MODUL).not.toContain('finance-akuntansi');
    expect(DIVISION_ORDER).not.toContain('finance');
    expect(ALL_TABS.some((tab) => tab.id === 'finance-akuntansi')).toBe(false);
    expect(bolehAksesModulUi('finance-akuntansi', { aksesPenuh: true, modulDiizinkan: ['finance-akuntansi'] })).toBe(false);
    expect(bolehAksesModulSesi({ permissions: { 'finance-akuntansi': ['view'] } }, 'finance-akuntansi')).toBe(false);

    const roleFinanceLegacy: RoleDefinition = {
      id: 'finance-legacy',
      name: 'Finance Legacy',
      description: 'Hak historis untuk data Finance',
      isSystem: false,
      permissions: { 'finance-akuntansi': ['view', 'update', 'delete'] },
      updatedAt: '2026-12-05T00:00:00.000Z'
    };
    for (const key of ['transaksi', 'transaksi_keuangan', 'keuangan_jurnal', 'keuangan_coa']) {
      expect(canReadSyncKey(roleFinanceLegacy, key)).toBe(true);
      expect(canWriteSyncKey(roleFinanceLegacy, key)).toBe(false);
      expect(canDeleteSyncKey(roleFinanceLegacy, key)).toBe(false);
    }

    const developerRole: RoleDefinition = { ...roleFinanceLegacy, id: 'developer_it_support' };
    expect(canReadSyncKey(developerRole, 'keuangan_jurnal')).toBe(true);
    expect(canWriteSyncKey(developerRole, 'keuangan_jurnal')).toBe(false);
    expect(canDeleteSyncKey(developerRole, 'keuangan_jurnal')).toBe(false);
  });

  it('menempatkan Product Catalog di Operations dan tetap menolak modul yang diarsipkan', () => {
    expect(DIVISION_ORDER).toEqual(['operations', 'support']);
    expect(MAIN_MENU).toContainEqual({ kind: 'tab', id: 'sales-marketing' });
    expect(ALL_TABS.find((tab) => tab.id === 'sales-marketing')?.group).toBeUndefined();
    expect(ALL_TABS.find((tab) => tab.id === 'purchasing-procurement')?.group).toBe('operations');
    expect(SEMUA_ID_MODUL).toContain('purchasing-procurement');
    expect(bolehAksesModulSesi({ permissions: { 'purchasing-procurement': ['view'] } }, 'purchasing-procurement')).toBe(true);
    expect(ALL_TABS.find((tab) => tab.id === 'product-catalog')?.group).toBe('operations');
    expect(SEMUA_ID_MODUL).toContain('product-catalog');
    expect(bolehAksesModulSesi({ permissions: { 'product-catalog': ['view'] } }, 'product-catalog')).toBe(true);
    expect(bolehAksesModulSesi({ permissions: {} }, 'product-catalog')).toBe(false);
    expect(bolehAksesModulUi('product-catalog', { aksesPenuh: false, modulDiizinkan: [] })).toBe(false);
    for (const id of ['ra-pjt', 'qa-mutu', 'pms-vigilance'] as const) {
      expect(ALL_TABS.some((tab) => tab.id === id)).toBe(false);
      expect(SEMUA_ID_MODUL).not.toContain(id);
      expect(bolehAksesModulUi(id, { aksesPenuh: true, modulDiizinkan: [id] })).toBe(false);
      expect(bolehAksesModulSesi({ permissions: { [id]: ['view'] } }, id)).toBe(false);
    }
    expect(bolehAksesModulUi('sales-marketing', { aksesPenuh: false, modulDiizinkan: ['sales-marketing'] })).toBe(true);
  });

  it('mempertahankan izin data bersama untuk Sales, audit QC, dan recall gudang', () => {
    const role: RoleDefinition = {
      id: 'shared-integration',
      name: 'Shared Integration',
      description: 'Data bersama modul aktif',
      isSystem: false,
      permissions: {
        'sales-marketing': ['view'],
        'product-catalog': ['view'],
        'ra-pjt': ['view'],
        'qc-inspeksi': ['view', 'update'],
        'pms-vigilance': ['view', 'create']
      },
      updatedAt: '2026-12-05T00:00:00.000Z'
    };
    expect(canReadSyncKey(role, 'product_catalog')).toBe(true);
    expect(canReadSyncKey(role, 'izin_edar')).toBe(true);
    expect(canWriteSyncKey(role, 'audit_internal_iso')).toBe(true);
    expect(canWriteSyncKey(role, 'penarikan_produk')).toBe(true);
  });

  it('menonaktifkan koleksi RBAC lama agar akun dan role hanya tersimpan di RBAC server', () => {
    const dir = createTempDir();
    const legacyEntry = {
      value: [{ id: 'legacy-user', username: 'admin' }],
      version: 1,
      updatedAt: '2026-01-01T00:00:00.000Z',
      updatedBy: 'legacy-rbac'
    };
    fs.writeFileSync(
      path.join(dir, 'app-state.json'),
      JSON.stringify({
        version: 1,
        revision: 1,
        entries: { rb_akun: legacyEntry, rb_role: legacyEntry }
      }),
      'utf8'
    );
    const store = new ServerDataSyncStore(dir);
    const fullAccessRole: RoleDefinition = {
      id: 'test',
      name: 'Test',
      description: 'Test',
      isSystem: false,
      permissions: {
        overview: ['view', 'create', 'update', 'delete'],
        'rbac-admin': ['view', 'create', 'update', 'delete']
      },
      updatedAt: '2026-01-01T00:00:00.000Z'
    };

    expect(isLegacyRbacSyncKey('rb_akun')).toBe(true);
    expect(store.hasKey('rb_akun')).toBe(false);
    expect(store.getAllState().entries).toEqual({});
    expect(store.getAllState({}).entries).toEqual({});
    expect(canWriteSyncKey(fullAccessRole, 'rb_akun')).toBe(false);
    expect(canDeleteSyncKey(fullAccessRole, 'rb_role')).toBe(false);
    expect(() => store.setBatch({ rb_akun: [] }, [], 'admin')).toThrow(/no longer supported/);
    expect(store.hydrateFromCloud({ rb_role: legacyEntry }).appliedKeys).toEqual([]);
  });

  it('purgeAllNonPreserved dan terapkanCleanSlateLokal menghapus seluruh data non-inti serta menahan benih muncul kembali', async () => {
    const dir = createTempDir();
    const store = new ServerDataSyncStore(dir);
    store.setBatch(
      {
        product_catalog: [
          { id: 'ams-daftar-harga-v6-1', sumberId: 'daftar-harga-ams-v6:1', nama: 'Produk Asli' },
          { id: 'produk-NIE-001', sumberId: 'NIE-001', nama: 'Dummy NIE' }
        ],
        catalog_settings_v1: { judulKatalog: 'Katalog AMS' },
        website_draft: { isPublished: false, produk: { item: [{ id: 'ams-daftar-harga-v6-1', isActive: true }, { id: 'produk-NIE-001', isActive: true }] } },
        website_published: { isPublished: true, produk: { item: [{ id: 'ams-daftar-harga-v6-1', isActive: true }, { id: 'produk-NIE-001', isActive: true }] } },
        purchase_order: [{ id: 'PO-1' }],
        pemasok: [{ id: 'SUP-1' }],
        gudang_penerimaan: [{ id: 'TRM-1' }],
        keuangan_jurnal: [{ id: 'JRN-1' }],
        transaksi: [{ id: 'TRX-1' }],
        sales_prospek: [{ id: 'PRS-1' }],
        hris_karyawan: [{ id: 'EMP-1' }],
        dokumen_internal_v1: [{ id: 'DOC-1' }],
        audit_trail: [{ id: 'LOG-1' }]
      },
      [],
      'admin'
    );

    const summary = await purgeDirectoryNonPreserved({
      dataDir: dir,
      actor: 'operator-uji',
      expectedProducts: 1,
      stripNieSeed: true
    });
    expect(summary.productCount).toBe(1);
    expect(summary.keptKeys).toEqual(['catalog_settings_v1', 'product_catalog', 'website_draft', 'website_published']);

    const reloaded = new ServerDataSyncStore(dir);
    expect(reloaded.isCleanSlateActive()).toBe(true);
    expect(reloaded.getCleanSlateEpoch()).toBe(summary.cleanSlateEpoch);
    expect(reloaded.getPublicState().cleanSlateEpoch).toBe(summary.cleanSlateEpoch);
    expect(Object.keys(reloaded.getAllState().entries).sort()).toEqual([
      'catalog_settings_v1',
      'product_catalog',
      'sistem_data_manifest',
      'website_draft',
      'website_published'
    ]);
    expect(reloaded.getEntry('product_catalog')?.value).toEqual([
      expect.objectContaining({ id: 'ams-daftar-harga-v6-1' })
    ]);

    // Hydrate cloud tidak boleh mengembalikan data non-inti setelah clean-slate aktif
    const hydrated = reloaded.hydrateFromCloud({
      sales_prospek: { value: [{ id: 'PRS-LAMA' }], version: 99, updatedAt: '2099-01-01T00:00:00.000Z' },
      keuangan_jurnal: { value: [{ id: 'JRN-LAMA' }], version: 99, updatedAt: '2099-01-01T00:00:00.000Z' }
    });
    expect(hydrated.appliedKeys).toEqual([]);
    expect(reloaded.getEntry('sales_prospek')).toBeUndefined();

    // Peran tanpa it-traceability tetap dapat membaca flag clean-slate tanpa membocorkan pelaku
    const salesRole: RoleDefinition = {
      id: 'sales_medrep',
      name: 'Sales MedRep',
      description: '',
      isSystem: true,
      permissions: { 'sales-marketing': ['view'] },
      updatedAt: '2026-12-05T00:00:00.000Z'
    };
    expect(canReadSyncKey(salesRole, 'sistem_data_manifest')).toBe(true);
    const filteredManifest = filterSyncValueForRole(
      salesRole,
      'sistem_data_manifest',
      reloaded.getEntry('sistem_data_manifest')?.value
    ) as Record<string, unknown>;
    expect(filteredManifest).toMatchObject({
      dummyDihapus: true,
      semuaNonIntiDihapus: true,
      cleanSlateEpoch: summary.cleanSlateEpoch,
      dummyDihapusOleh: null
    });

    // Pembersihan cache browser lokal
    const originalLocalStorage = globalThis.localStorage;
    const mem = new MemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', { value: mem, configurable: true, writable: true });
    try {
      mem.setItem('ams_alkes_sesi_login_v2', '{"token":"tetap-aktif"}');
      mem.setItem('ams_alkes_product_catalog', JSON.stringify([
        { id: 'ams-daftar-harga-v6-1', nama: 'Produk Asli' },
        { id: 'produk-NIE-002', sumberId: 'NIE-002', nama: 'Dummy NIE 2' }
      ]));
      mem.setItem('ams_alkes_website_draft', JSON.stringify({
        produk: { item: [{ id: 'ams-daftar-harga-v6-1' }, { id: 'produk-NIE-002' }] }
      }));
      mem.setItem('ams_alkes_stok_gudang', JSON.stringify(INITIAL_STOK_GUDANG));
      mem.setItem('ams_alkes_purchase_order', '[{"id":"PO-DUMMY"}]');
      mem.setItem('ams_alkes_keuangan_coa', JSON.stringify(INITIAL_COA));
      mem.setItem('ams_alkes_dokumen_internal_v1', '[{"id":"DOC-DUMMY"}]');
      mem.setItem('ams_quotation_history', '[{"id":"LEGACY-Q"}]');
      mem.setItem('__ams_pending_sync_v2', '{"version":2,"entries":{"stok_gudang":{"expectedVersion":0,"conflicted":false}}}');
      mem.setItem('__ams_sync_reset_hold_v1', 'tahan lama');

      expect(db.terapkanCleanSlateLokal(summary.cleanSlateEpoch)).toBe(true);
      expect(db.terapkanCleanSlateLokal(summary.cleanSlateEpoch)).toBe(false);
      expect(mem.getItem('ams_alkes_sesi_login_v2')).toBe('{"token":"tetap-aktif"}');
      expect(JSON.parse(mem.getItem('ams_alkes_product_catalog')!)).toEqual([
        { id: 'ams-daftar-harga-v6-1', nama: 'Produk Asli' }
      ]);
      expect(JSON.parse(mem.getItem('ams_alkes_website_draft')!).produk.item).toEqual([
        { id: 'ams-daftar-harga-v6-1' }
      ]);
      expect(mem.getItem('ams_alkes_stok_gudang')).toBeNull();
      expect(mem.getItem('ams_alkes_purchase_order')).toBeNull();
      expect(mem.getItem('ams_alkes_dokumen_internal_v1')).toBeNull();
      expect(mem.getItem('ams_quotation_history')).toBeNull();
      expect(mem.getItem('__ams_pending_sync_v2')).toBeNull();
      expect(mem.getItem('__ams_sync_reset_hold_v1')).toBeNull();

      // Seluruh pembacaan koleksi kembali kosong tanpa menanam benih dummy
      expect(db.getStokGudang()).toEqual([]);
      expect(db.getPurchaseOrder()).toEqual([]);
      expect(db.getPemasok()).toEqual([]);
      expect(db.getTerimaBarang()).toEqual([]);
      expect(db.getKaryawanHRIS()).toEqual([]);
      expect(db.getCoA()).toEqual([]);
      expect(db.getReferensiKodeAkun()).toEqual([]);
      expect(db.getPeriodeBuku()).toEqual([]);
      expect(db.getTetapanPajak()).toEqual([]);
      expect(db.getAuditInternal()).toEqual([]);
      expect(db.getAuditTrail()).toEqual([]);
    } finally {
      if (originalLocalStorage === undefined) Reflect.deleteProperty(globalThis, 'localStorage');
      else Object.defineProperty(globalThis, 'localStorage', { value: originalLocalStorage, configurable: true, writable: true });
    }
  });
});
