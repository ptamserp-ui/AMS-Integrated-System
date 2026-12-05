import { describe, expect, it } from 'vitest';
import {
  executeRoleScopedSearch,
  PESAN_AKSES_PENCARIAN_DITOLAK
} from '../../src/utils/globalSearch';

const SAMPLE_COLLECTIONS: Record<string, unknown[]> = {
  izin_edar: [
    {
      id: 'IE-01',
      namaAlkes: 'Patient Monitor Multiparameter',
      nomorIzinEdar: 'KEMENKES RI AKL 20901234567',
      produsen: 'Avner Medical'
    }
  ],
  transaksi: [
    {
      id: 'TRX-01',
      nomorFaktur: 'INV-2026-889',
      fasyankes: 'RSUP Dr. Sardjito',
      keterangan: 'Pembayaran pengadaan monitor pasien'
    }
  ],
  penjualan: [
    { id: 'SO-01', namaAlkes: 'Patient Monitor Multiparameter', nomorPesanan: 'SO-2026-001' }
  ],
  hris_karyawan: [
    {
      id: 'EMP-01',
      namaLengkap: 'Rina Kusuma',
      departemen: 'Quality Assurance',
      jabatan: 'Staff QA'
    }
  ],
  audit_trail: [
    {
      id: 'LOG-01',
      modul: 'Finance & Accounting',
      aktivitas: 'Posting jurnal rahasia periode tutup buku',
      nomorReferensi: 'JRN-2026-099',
      hash: 'secret_hash_abcdef123456',
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='
    }
  ]
};

describe('Pencarian teks global berbasis akses role (RBAC)', () => {
  it.each([true, false])('mengecualikan arsip Kemenkes tanpa notifikasi akses (akses penuh: %s)', (aksesPenuh) => {
    const hasil = executeRoleScopedSearch({
      query: 'KEMENKES-ARSIP-UJI',
      collections: {
        gudang_lkpp_sync: [{ id: 'LKP-UJI', namaProduk: 'KEMENKES-ARSIP-UJI' }],
        gudang_satusehat: [{ id: 'FHIR-UJI', catatan: 'KEMENKES-ARSIP-UJI' }],
        gudang_ereport: [{ id: 'ERP-UJI', namaBerkas: 'KEMENKES-ARSIP-UJI.csv' }]
      },
      aksesAktif: { aksesPenuh, modulDiizinkan: aksesPenuh ? ['gudang-logistik'] : [] }
    });
    expect(hasil.results).toEqual([]);
    expect(hasil.hasRestrictedMatches).toBe(false);
    expect(hasil.notificationMessage).toBeNull();
  });

  it('tetap menautkan hasil stok ke FEFO tanpa menampilkan arsip Kemenkes dengan keyword yang sama', () => {
    const hasil = executeRoleScopedSearch({
      query: 'PRODUK-GUDANG-UJI',
      collections: {
        stok_gudang: [{ id: 'STK-UJI', namaAlkes: 'PRODUK-GUDANG-UJI' }],
        gudang_lkpp_sync: [{ id: 'LKP-UJI', namaProduk: 'PRODUK-GUDANG-UJI' }]
      },
      aksesAktif: { aksesPenuh: true, modulDiizinkan: ['gudang-logistik'] }
    });
    expect(hasil.results).toHaveLength(1);
    expect(hasil.results[0]).toMatchObject({ collectionKey: 'stok_gudang', gudangTab: 'stok' });
  });

  it('menemukan SKU di Product Catalog hanya untuk pengguna berizin', () => {
    const collections = { product_catalog: [{ id: 'p1', nama: 'Produk Uji', varianSku: [{ kodeSKU: 'SKU-TEST-1' }] }] };
    const allowed = executeRoleScopedSearch({
      query: 'SKU-TEST-1', collections,
      aksesAktif: { aksesPenuh: false, modulDiizinkan: ['product-catalog'] },
      sesi: { permissions: { 'product-catalog': ['view'] } }
    });
    expect(allowed.results).toHaveLength(1);
    expect(allowed.results[0]?.moduleId).toBe('product-catalog');
    expect(allowed.results[0]?.moduleLabel).toBe('Product Catalog');

    const denied = executeRoleScopedSearch({
      query: 'SKU-TEST-1', collections,
      aksesAktif: { aksesPenuh: false, modulDiizinkan: [] },
      sesi: { permissions: {} }
    });
    expect(denied.results).toHaveLength(0);
    expect(denied.hasRestrictedMatches).toBe(true);
  });

  it('menampilkan nama After-Sales Service pada hasil tiket teknisi', () => {
    const hasil = executeRoleScopedSearch({
      query: 'TIKET-TEST-1',
      collections: { layanan_teknis: [{ id: 'TIKET-TEST-1' }] },
      aksesAktif: { aksesPenuh: true, modulDiizinkan: ['teknisi-service'] }
    });
    expect(hasil.results).toHaveLength(1);
    expect(hasil.results[0]?.moduleLabel).toBe('After-Sales Service');
  });

  it('mengecualikan transaksi Finance yang diarsipkan meski pengguna memiliki akses penuh', () => {
    const hasil = executeRoleScopedSearch({
      query: 'Monitor',
      collections: SAMPLE_COLLECTIONS,
      aksesAktif: {
        aksesPenuh: true,
        modulDiizinkan: ['ra-pjt', 'finance-akuntansi', 'sales-marketing', 'hrd-pelatihan', 'it-traceability']
      }
    });

    expect(hasil.totalAllowedMatches).toBe(1);
    expect(hasil.results.map((r) => r.collectionKey)).toEqual(['penjualan']);
    expect(hasil.hasRestrictedMatches).toBe(false);
    expect(hasil.restrictedMatchCount).toBe(0);
    expect(hasil.notificationMessage).toBeNull();
  });

  it('tidak menampilkan koleksi Finance terarsip atau notifikasi pencarian Finance', () => {
    const hasil = executeRoleScopedSearch({
      query: 'INV-2026-889',
      collections: SAMPLE_COLLECTIONS,
      aksesAktif: {
        aksesPenuh: false,
        modulDiizinkan: ['hrd-pelatihan']
      },
      sesi: {
        permissions: {
          'hrd-pelatihan': ['view']
        }
      }
    });

    expect(hasil.results).toHaveLength(0);
    expect(hasil.totalAllowedMatches).toBe(0);
    expect(hasil.hasRestrictedMatches).toBe(false);
    expect(hasil.restrictedMatchCount).toBe(0);
    expect(hasil.notificationMessage).toBeNull();
  });

  it('hasil modul aktif tidak menautkan ke Finance yang diarsipkan untuk keyword yang sama', () => {
    const hasil = executeRoleScopedSearch({
      query: 'Monitor',
      collections: SAMPLE_COLLECTIONS,
      aksesAktif: {
        aksesPenuh: false,
        modulDiizinkan: ['ra-pjt', 'sales-marketing']
      },
      sesi: {
        permissions: {
          'ra-pjt': ['view'],
          'sales-marketing': ['view']
        }
      }
    });

    expect(hasil.totalAllowedMatches).toBe(1);
    expect(hasil.results).toHaveLength(1);
    expect(hasil.results[0]?.moduleId).toBe('sales-marketing');
    expect(hasil.hasRestrictedMatches).toBe(false);
    expect(hasil.restrictedMatchCount).toBe(0);
    expect(hasil.notificationMessage).toBeNull();
  });

  it('tidak menampilkan audit_trail jika peran tidak memiliki izin audit-trail:view', () => {
    const hasil = executeRoleScopedSearch({
      query: 'JRN-2026-099',
      collections: SAMPLE_COLLECTIONS,
      aksesAktif: {
        aksesPenuh: false,
        modulDiizinkan: ['it-traceability']
      },
      sesi: {
        permissions: {
          'it-traceability': ['view']
        }
      }
    });

    expect(hasil.results).toHaveLength(0);
    expect(hasil.hasRestrictedMatches).toBe(true);
    expect(hasil.notificationMessage).toBe(PESAN_AKSES_PENCARIAN_DITOLAK);
  });

  it('mengabaikan field hash teknis dan payload base64 gambar serta tidak memicu notifikasi bila data memang tidak ada', () => {
    const hasilHash = executeRoleScopedSearch({
      query: 'secret_hash_abcdef',
      collections: SAMPLE_COLLECTIONS,
      aksesAktif: { aksesPenuh: true, modulDiizinkan: ['it-traceability'] }
    });
    const hasilBase64 = executeRoleScopedSearch({
      query: 'iVBORw0KGgo',
      collections: SAMPLE_COLLECTIONS,
      aksesAktif: { aksesPenuh: true, modulDiizinkan: ['it-traceability'] }
    });

    expect(hasilHash.results).toHaveLength(0);
    expect(hasilHash.hasRestrictedMatches).toBe(false);
    expect(hasilHash.notificationMessage).toBeNull();
    expect(hasilBase64.results).toHaveLength(0);
  });
});
