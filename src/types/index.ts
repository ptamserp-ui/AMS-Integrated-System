export type DivisionId = 'operations' | 'support';

export type ModuleId =
  // 1. Regulatory Affairs
  | 'ra-pjt'
  | 'qa-mutu'
  | 'qc-inspeksi'
  // 2. Operations & Technical
  | 'gudang-logistik'
  | 'teknisi-service'
  | 'produksi-cpakb'
  | 'purchasing-procurement'
  | 'product-catalog'
  // 3. Commercial & Market
  | 'sales-marketing'
  | 'pms-vigilance'
  // 4. Supporting System & Master Database
  | 'master-database'
  | 'hrd-pelatihan'
  | 'finance-akuntansi'
  | 'dokumen-internal'
  | 'it-traceability';

export type UserRole =
  | 'pjt' // Penanggung Jawab Teknis
  | 'qa_manager'
  | 'qc_officer'
  | 'kepala_gudang'
  | 'teknisi_elektromedik'
  | 'manajer_produksi'
  | 'purchasing'
  | 'sales_manager'
  | 'sales_medrep'
  | 'karyawan'
  | 'auditor_internal'
  | 'it_admin'
  | 'developer_it_support'
  | 'hrd_manager'
  | 'payroll_manager'
  | 'management';

// 1. Regulatory Affairs (RA & PJT)
export interface IzinEdarAlkes {
  id: string;
  namaAlkes: string;
  tipeModel: string;
  nomorIzinEdar: string; // KEMENKES RI AKL/AKD ...
  kategori: 'Elektromedik Radiasi' | 'Elektromedik Non Radiasi' | 'Non Elektromedik Steril' | 'Non Elektromedik Non Steril' | 'Diagnostik In Vitro';
  kelasRisiko: 'Kelas A' | 'Kelas B' | 'Kelas C' | 'Kelas D';
  produsen: string;
  negaraAsal: string;
  tanggalTerbit: string;
  tanggalKedaluwarsa: string;
  status: 'Aktif' | 'Perpanjangan' | 'Menunggu Evaluasi' | 'Kedaluwarsa';
  statusPerpanjangan: 'Aman' | 'Harus Diperpanjang Segera' | 'Dalam Proses OSS';
  keterangan: string;
  // --- Atribut mst_products (ERD CDAKB/e-Report): regulasi & syarat simpan per SKU ---
  skuCode?: string;
  aklAkd?: 'AKL' | 'AKD';
  kondisiSimpan?: KondisiSimpanProduk;
  suhuMinC?: number;
  suhuMaxC?: number;
  tipeLacak?: TipeLacakProduk;
}

export interface SertifikatPerusahaan {
  id: string;
  jenis: 'SDAK (Sertifikat Standar Distribusi)' | 'IPAK' | 'Sertifikat CPAKB' | 'ISO 13485:2016';
  nomorSertifikat: string;
  penerbit: 'Kementerian Kesehatan RI' | 'Badan Sertifikasi Akreditasi KAN' | 'OSS-RBA';
  tanggalBerlaku: string;
  tanggalHabis: string;
  lingkup: string;
  status: 'Valid' | 'Audit Pengawasan' | 'Perpanjangan';
}

// 2. Quality Assurance (QA)
export interface DokumenMutu {
  id: string;
  kodeDokumen: string; // SOP-CDAKB-01, dll
  judul: string;
  kategori: 'Pedoman Mutu' | 'SOP' | 'Instruksi Kerja' | 'Formulir';
  revisi: number;
  tanggalEfektif: string;
  status: 'Berlaku' | 'Revisi Diusulkan' | 'Usang';
  penyusun: string;
  penyetujui: string; // PJT / Direktur
  klausulIso?: string;
  tanggalTinjauUlang?: string;
  statusAudit?: 'Sesuai' | 'Perlu Perbaikan' | 'Belum Diaudit';
  catatanAudit?: string;
}

export interface CAPARecord {
  id: string;
  nomorCAPA: string;
  sumber: 'Audit Internal' | 'Inspeksi Kemenkes' | 'Keluhan Fasyankes' | 'Temuan QC' | 'Ketidaksesuaian Suhu';
  deskripsiMasalah: string;
  akarPenyebab: string;
  tindakanKorektif: string;
  tindakanPreventif: string;
  penanggungJawab: string;
  targetSelesai: string;
  status: 'Terbuka' | 'Penyelidikan' | 'Implementasi' | 'Efektif Diverifikasi' | 'Ditutup';
  verifikasiPJT: boolean;
}

export interface ProdukKembalian {
  id: string;
  nomorRetur: string;
  fasyankes: string;
  namaAlkes: string;
  nomorBatch: string;
  jumlah: number;
  satuan: string;
  alasanRetur: 'Cacat Kemasan' | 'Salah Kirim' | 'Mendekati Kedaluwarsa' | 'Dugaan Kerusakan Fungsi';
  statusKarantina: 'Di Ruang Karantina' | 'Dimusnahkan' | 'Dikembalikan ke Pabrik' | 'Layak Jual Kembali';
  catatanInspeksiQA: string;
  tanggalMasukKarantina: string;
}

// 3. Quality Control (QC)
export interface InspeksiQC {
  id: string;
  nomorLaporan: string;
  jenisInspeksi: 'Bahan Baku Datang' | 'Produk Jadi Manufaktur' | 'Barang Masuk Gudang' | 'Pemeriksaan Pra-Kirim';
  namaBarang: string;
  nomorBatch: string;
  jumlahDiperiksa: number;
  tanggalInspeksi: string;
  inspektur: string;
  kondisiFisik: 'Baik & Utuh' | 'Kemasan Rusak' | 'Label Tidak Jelas';
  kebersihan: 'Memenuhi Syarat' | 'Tercemar';
  tanggalKedaluwarsa: string;
  hasilPemeriksaan: 'Lolos (Released)' | 'Karantina (Hold)' | 'Tolak (Rejected)';
  catatanPJT: string;
  statusAuditDokumen?: 'Lengkap & Sesuai' | 'Catatan Belum Lengkap' | 'Perlu Verifikasi Ulang';
  adaCoA?: boolean;
  klausulIso?: string;
}

// 3.1 ISO 13485:2016 Internal Audit & Compliance Types
export type TingkatTemuanAudit = 'Major NC' | 'Minor NC' | 'OFI (Peluang Peningkatan)' | 'Sesuai (Compliant)';

export interface EvaluasiKlausulAudit {
  id: string;
  klausul: string; // contoh: '4.2.4', '7.4.3', '8.2.6', '8.5.2'
  judulKlausul: string;
  standar: 'ISO 13485:2016' | 'CDAKB Permenkes 4/2014' | 'ISO 13485 & CDAKB';
  lingkup: 'QA' | 'QC' | 'QA & QC Terpadu';
  status: 'Sesuai' | 'Minor NC' | 'Major NC' | 'OFI';
  persentaseKepatuhan: number;
  dokumenDiperiksa: string[];
  catatanEvaluasi: string;
  rekomendasiTindakan?: string;
  nomorCAPATerkait?: string;
}

export interface DetailPemeriksaanDokumen {
  id: string;
  kodeDokumen: string;
  judulDokumen: string;
  kategori: string;
  klausulIso: string;
  acuanCdakb: string;
  statusKesesuaian: TingkatTemuanAudit;
  skor: number; // 0 - 100
  parameterUji: {
    kontrolNomorRevisi: boolean; // memiliki nomor revisi valid (>=1)
    statusMasaBerlaku: boolean; // status berlaku dan tanggal efektif valid
    otoritasPengesahan: boolean; // disahkan PJT / QA Manager berwenang
    kelengkapanCatatan: boolean; // data dan field teknis terisi lengkap tanpa kekosongan
    ketelusuranBatchAlkes: boolean; // nomor batch/lot & masa kedaluwarsa teridentifikasi
  };
  catatanAudit: string;
  tindakanPerbaikan?: string;
  tanggalPeriksaOtomatis: string;
}

export interface AuditInternalIso13485 {
  id: string;
  nomorAudit: string;
  judulAudit: string;
  lingkup: 'Quality Assurance (QA)' | 'Quality Control (QC)' | 'QA & QC Terpadu';
  tanggalAudit: string;
  auditorLead: string;
  auditee: string;
  status: 'Selesai' | 'Tindak Lanjut CAPA' | 'Terjadwal';
  skorKepatuhan: number; // 0 - 100
  totalDokumenDiperiksa: number;
  dokumenSesuai: number;
  temuanMinor: number;
  temuanMajor: number;
  rekomendasiOFI: number;
  ringkasanEksekutif: string;
  kesimpulan: string;
  klausulAudit: EvaluasiKlausulAudit[];
  daftarPemeriksaanDokumen: DetailPemeriksaanDokumen[];
  dibuatSecaraOtomatis: boolean;
  waktuAuditOtomatis: string;
}

// 4. Gudang & Logistik
export type StatusStokFisik = 'AVAILABLE' | 'RESERVED' | 'QUARANTINE' | 'DAMAGED' | 'EXPIRED_LOCK' | 'RECALL';

/** Trek jamak inventaris: A = alat habis pakai (batch & FEFO), B = alat berat (serial & perawatan). */
export type JalurInventaris = 'A' | 'B';

export interface StokGudang {
  id: string;
  kodeSKU: string;
  namaAlkes: string;
  nomorIzinEdar: string;
  nomorBatch: string;
  lokasiPenyimpanan: string; // Rak A-02, Cold Room 01, dll
  zonaSuhu: 'Cold Chain (2°C - 8°C)' | 'Ruang Sejuk AC (15°C - 25°C)' | 'Suhu Kamar (< 30°C)';
  jumlahStok: number;
  satuan: string;
  tanggalMasuk: string;
  tanggalKedaluwarsa: string;
  statusFEFO: 'Aman' | 'Perhatian (< 6 Bulan)' | 'Kritis (< 2 Bulan)' | 'Kedaluwarsa';
  // --- Dual-track, bin mapping, dan kunci karantina (cetak biru Warehouse & Logistics) ---
  gudangId?: string;
  binId?: string;
  statusStok?: StatusStokFisik;
  qtyDipesan?: number; // terkunci pesanan aktif; bebas dialokasikan = jumlahStok - qtyDipesan
  jalur?: JalurInventaris;
  nomorSerial?: string;
  rfidTagId?: string;
  tanggalDikunci?: string;
  alasanKunci?: string;
  // --- inv_batches / inv_stock_balances (ERD CDAKB) ---
  tanggalProduksi?: string;
  coaUrl?: string;
  tipeLacak?: TipeLacakProduk;
}

export interface LogSuhu {
  id: string;
  sensor: string;
  zona: string;
  suhu: number;
  kelembaban: number;
  waktu: string;
  status: 'Normal' | 'Peringatan Suhu Tinggi' | 'Peringatan Suhu Rendah';
  // --- qc_env_logs (ERD CDAKB): deviasi dihitung otomatis terhadap batas produk/zona ---
  isDeviasi?: boolean;
  dicatatOleh?: string;
}

export interface LogPestControl {
  id: string;
  tanggal: string;
  area: string;
  petugas: string;
  metode: 'Perangkap Umpan' | 'Fogging Sanitasi' | 'Lampu UV Serangga' | 'Inspeksi Fisik';
  hasilTemuan: 'Bebas Hama' | 'Ditemukan Indikasi' | 'Perlu Penanganan Khusus';
  tindakan: string;
}

// ==================== GUDANG & LOGISTIK — cetak biru Warehouse & Logistics ====================
// Bentuk data mengikuti skema inventory_batches / inventory_serials / inventory_locations pada
// cetak biru arsitek, tetapi dijalankan di atas koleksi lokal aplikasi sehingga setiap
// pergerakan tetap tertangkap pada jejak audit Old Value / New Value.

/** mst_locations.zone_status — zona QUARANTINE/REJECT/RECALL tertutup bagi Sales & picking. */
export type StatusZonaCdakb = 'QUARANTINE' | 'RELEASED' | 'REJECT' | 'RETURN' | 'RECALL';
/** mst_products.tracking_type — lacak per lot atau per unit serial. */
export type TipeLacakProduk = 'BATCH_ONLY' | 'SERIAL_NUMBER';
/** mst_products.storage_condition. */
export type KondisiSimpanProduk = 'AMBIENT' | 'COOL' | 'COLD_CHAIN';
/** mst_partners.partner_type. */
export type TipeMitra = 'PRINCIPAL' | 'DISTRIBUTOR' | 'FASYANKES' | 'RETAIL';
/** inv_serial_numbers.current_status. */
export type StatusSerialErp = 'IN_STOCK' | 'SOLD' | 'RETURNED' | 'SCRAPPED';
/** trx_stock_movements.trx_type — pemetaan kanonik untuk buku besar mutasi & e-Report. */
export type TipeTrxErp = 'INBOUND' | 'QC_RELEASE' | 'QC_REJECT' | 'OUTBOUND_SALES' | 'RETURN_IN' | 'DESTRUCTION';

export type TipeGudang =
  | 'Gudang Utama'
  | 'Gudang Karantina'
  | 'Gudang Retur'
  | 'Gudang Rusak (Bad Stock)'
  | 'Cold Room';

/** 1. Multi-warehouse setup: satu lokasi fisik dengan penanggung jawab tetap. */
export interface GudangFisik {
  id: string;
  nama: string;
  tipe: TipeGudang;
  alamat: string;
  penanggungJawab: string;
  zonaSuhu: StokGudang['zonaSuhu'];
  jumlahBin: number;
  isActive: boolean;
  catatan: string;
  statusZona?: StatusZonaCdakb;
}

/** 1. Bin location tracking — kode Aisle-Row-Shelf-Bin mempercepat picking & putting-away. */
export interface LokasiBin {
  id: string;
  gudangId: string;
  lorong: string;
  baris: string;
  rak: string;
  laci: string;
  zonaSuhu: StokGudang['zonaSuhu'];
  kategoriTersimpan: string;
  kapasitas: number;
  terpakai: number;
  satuan: string;
  rfidTagId: string;
  jarakDariDockMeter: number;
  statusZona?: StatusZonaCdakb;
}

/** 1 & 3. Directed put-away — aturan membaca atribut katalog lalu menentukan tujuan simpan. */
export interface AturanSimpan {
  id: string;
  namaAturan: string;
  kategoriProduk?: IzinEdarAlkes['kategori'];
  zonaSuhuDibutuhkan?: StokGudang['zonaSuhu'];
  butuhUjiFungsi?: boolean;
  steril?: boolean;
  /** Aturan hanya berlaku bila batch sedang recall/investigasi KTD; tanpa penanda ini aturan ikut menyeret barang sehat ke karantina. */
  terikatRecall?: boolean;
  gudangTujuanId: string;
  prioritas: number;
  isActive: boolean;
  alasanRegulasi: string;
}

/** 4. Inbound — satu baris barang datang di dalam satu dokumen penerimaan. */
export interface BarisTerima {
  kodeSKU: string;
  namaAlkes: string;
  nomorBatch: string;
  tanggalKedaluwarsa: string;
  qtyDipesan: number;
  qtyDiterima: number;
  qtyDitolak: number;
  satuan: string;
  binTujuanId: string;
  alasanPenolakan: string;
  hargaBeliUnitIDR?: number;
  // --- inv_batches: tanggal produksi & tautan CoA/CoC untuk audit ISO 13485 ---
  tanggalProduksi?: string;
  coaUrl?: string;
  daftarSerial?: string[];
}

export type StatusPencocokanTerima =
  | 'Belum Dicocokkan'
  | 'Cocok'
  | 'Selisih Jumlah'
  | 'Batch Tidak Sesuai PO'
  | 'Ditolak Penerimaan';

/** 4. Penerimaan: PO matching, QC incoming, uji fungsi/kalibrasi, lalu cetak label. */
export interface TerimaBarang {
  id: string;
  nomorTerima: string;
  tanggalTerima: string;
  purchaseOrderId: string;
  nomorPurchaseOrder: string;
  namaPemasok: string;
  biayaPengirimanIDR?: number;
  statusMatching: StatusPencocokanTerima;
  baris: BarisTerima[];
  hasilQCMasuk: InspeksiQC['hasilPemeriksaan'];
  butuhUjiFungsi: boolean;
  hasilUjiFungsi: 'Lolos Parameter Klinis' | 'Perlu Penyetelan' | 'Tidak Layak Pakai' | 'Belum Diuji';
  nomorLaporanQC: string;
  labelDicetak: boolean;
  rfidDitempel: boolean;
  /** Penanda posting agar barang masuk tidak dua kali menaikkan kartu stok. */
  sudahDipostingKeStok?: boolean;
  petugas: string;
  catatan: string;
}

/** 4. Outbound — satu langkah pengambilan pada rute picking terurut. */
export interface LangkahPicking {
  urutan: number;
  binId: string;
  kodeBin: string;
  nomorBatch: string;
  qty: number;
  jarakMeter: number;
}

export interface KomponenPaketFOC {
  kodeSKU: string;
  namaAlkes: string;
  qtyPerKit: number;
  satuan: string;
}

export interface PromosiFOC {
  id: string;
  nama: string;
  aktif: boolean;
  skuPemicu: string;
  minimumPembelian: number;
  maksimumKitPerPesanan: number;
  berlakuMulai: string;
  berlakuSampai: string;
  /** Daftar kosong berarti semua kanal/pelanggan; bila diisi, aturan berlaku sebagai whitelist. */
  jalurPenjualan: PenjualanAlkes['jalurPenjualan'][];
  pelangganIds: string[];
  paket: { id: string; nama: string; komponen: KomponenPaketFOC[] }[];
}

export interface PromosiFOCPesanan {
  promosiId: string;
  namaPromosi: string;
  paketId: string;
  namaPaket: string;
  jumlahKit: number;
  komponen: KomponenPaketFOC[];
}

export interface AlokasiKomponenFOC extends KomponenPaketFOC {
  qtyTotal: number;
  alokasi: { nomorBatch: string; qty: number; binId: string }[];
}

export type StatusSuratJalan =
  | 'Antre Picking'
  | 'Rute Tersusun'
  | 'Sedang Picking'
  | 'Selesai Packing'
  | 'Dimuat'
  | 'Terkirim'
  | 'Diterima Penerima';

/** 4. Surat jalan (delivery order) beserta manifes, e-Faktur, dan rujukan hukum paket LKPP. */
export interface SuratJalan {
  id: string;
  nomorSuratJalan: string;
  nomorPesanan: string;
  penjualanId: string;
  fasyankesTujuan: string;
  tanggalTerbit: string;
  status: StatusSuratJalan;
  rute: LangkahPicking[];
  jarakTotalMeter: number;
  qtyTotal: number;
  satuan: string;
  pengangkut: 'Armada Internal' | '3PL Ekspedisi' | 'Kargo Udara';
  namaKurir: string;
  nomorLacak: string;
  statusEFaktur: 'Belum Terbit' | 'Terbit' | 'Ditolak';
  nomorFaktur: string;
  nomorPaketLkpp: string;
  statusSyncLkpp: 'Tidak Berlaku' | 'Belum Sinkron' | 'Antre' | 'Tersinkron' | 'Gagal';
  penanggungJawab: string;
  catatan: string;
  // --- Proof of Delivery: unggah bukti terima -> DELIVERED -> antrean e-Report Kemenkes ---
  buktiTerimaUrl?: string;
  namaPenerimaPod?: string;
  tanggalPod?: string;
  sudahEksporEReport?: boolean;
  promosiFoc?: {
    namaPromosi: string;
    namaPaket: string;
    jumlahKit: number;
    komponen: AlokasiKomponenFOC[];
  };
}

/** 5. Stock opname — satu baris hitung fisik. */
export interface BarisOpname {
  kodeSKU: string;
  namaAlkes: string;
  nomorBatch: string;
  binId: string;
  qtySistem: number;
  qtyFisik: number | null;
  status: 'Belum Dihitung' | 'Cocok' | 'Selisih';
  catatan: string;
}

/** 5. Cycle counting tanpa menghentikan operasional; blind count menyembunyikan angka sistem. */
export interface OpnameStok {
  id: string;
  nomorOpname: string;
  tanggal: string;
  gudangId: string;
  cakupanZona: string;
  petugas: string;
  metode: 'Blind Count' | 'Open Count';
  baris: BarisOpname[];
  status: 'Berjalan' | 'Terkunci' | 'Selisih Diajukan' | 'Selesai';
  selisihUnit: number;
  verifikasiPJT: boolean;
  alasanSelisih: string;
}

export type TipePergerakan =
  | 'Penerimaan'
  | 'Pemindahan Rak'
  | 'Picking'
  | 'Pengiriman'
  | 'Opname'
  | 'Karantina'
  | 'Pemusnahan'
  | 'Penyesuaian'
  | 'Penarikan Recall'
  | 'QC Release'
  | 'Retur Masuk';

/** 5. Log pergerakan immutable: hash rantai membuat baris lama tidak bisa diubah diam-diam. */
export interface JejakPergerakan {
  id: string;
  waktu: string;
  kodeSKU: string;
  namaAlkes: string;
  nomorBatch: string;
  dariBin: string;
  keBin: string;
  jumlah: number;
  satuan: string;
  tipe: TipePergerakan;
  pengguna: string;
  peran: string;
  dokumenRujukan: string;
  alasan: string;
  hashSebelum: string;
  hash: string;
  // --- trx_stock_movements: pemetaan tipe ERP & persetujuan PJT. Sengaja di luar bentuk
  // kanonik hash agar rantai seed lama tetap terverifikasi (field tambahan, bukan pengubah). ---
  tipeTrx?: TipeTrxErp;
  disetujuiPjt?: string;
  nomorSerial?: string;
}

/** 5. Min-max & reorder point per SKU sebagai pemicu notifikasi ke Purchasing. */
export interface AmbangStok {
  id: string;
  kodeSKU: string;
  namaAlkes: string;
  rataRataTerjualPerHari: number;
  leadTimeHari: number;
  safetyStockHari: number;
  minStok: number;
  maxStok: number;
  gudangId: string;
  namaPemasok: string;
  isActive: boolean;
}

/** Arsitektur 1. Perangkat handheld & gerbang RFID yang menulis langsung ke stok. */
export interface KejadianScanner {
  id: string;
  waktu: string;
  perangkat: string;
  tipePerangkat: 'Handheld PDA' | 'RFID Gate' | 'RFID Tunnel' | 'Printer Label';
  protokol: 'USB/Serial' | 'MQTT';
  mode: 'Penerimaan' | 'Pengiriman' | 'Pemindahan Rak' | 'Opname';
  binDipindai: string;
  produkDipindai: string;
  nomorBatch: string;
  jumlah: number;
  rujukanDokumen: string;
  hasilValidasi:
    | 'Tervalidasi'
    | 'Bin Tidak Sesuai Zona'
    | 'Batch Tidak Terdaftar'
    | 'Jumlah Melebihi Manifes'
    | 'Stok Terkunci Karantina';
  catatan: string;
}

/** Arsitektur 3. Antrean webhook sinkronisasi stok ke e-Katalog LKPP. */
export interface SinkronisasiLkpp {
  id: string;
  waktu: string;
  kodeSKU: string;
  namaProduk: string;
  nomorPaketLkpp: string;
  qtyDilaporkan: number;
  pemicu: 'Perubahan Stok' | 'Kerusakan' | 'Karantina' | 'Recall' | 'Pengiriman';
  status: 'Antre' | 'Terkirim' | 'Gagal' | 'Ditolak';
  percobaan: number;
  pesanRespons: string;
}

/** Arsitektur 3. Kiriman HL7 FHIR ke SATUSEHAT Logistik (SMILE) Kemenkes. */
export interface KirimanSatuSehat {
  id: string;
  waktu: string;
  tipeSumberDaya: 'SupplyDelivery' | 'Device' | 'Immunization' | 'Organization';
  nomorRujukan: string;
  kodeFasyankes: string;
  namaFasyankes: string;
  nomorBatch: string;
  nomorSerial: string;
  suhuRantaiDingin: string;
  status: 'Belum Terkirim' | 'Antre' | 'Diterima (201)' | 'Ditolak (OperationOutcome)';
  payloadJson: string;
  catatan: string;
}

/** Konfigurasi ambang & endpoint. Token API pemerintah tidak pernah disimpan di aplikasi. */
export interface KonfigurasiGudang {
  umurKunciEdHari: number;
  ambangSelisihOpnamePersen: number;
  coldChainMinSuhu: number;
  coldChainMaxSuhu: number;
  menitMaksimumDiLuarRentang: number;
  frekuensiLogSuhuPerHari: number;
  prefixSuratJalan: string;
  endpointLkpp: string;
  endpointSatuSehat: string;
  klienSatuSehatTerdaftar: boolean;
  /** Batas minimal sisa umur ED yang diterima pelanggan (bulan); picking menolak di bawah ini. */
  minimalUmurEdBulanPelanggan?: number;
}

/** Satu baris laporan distribusi semesteran e-Report Alat Kesehatan Kemenkes RI. */
export interface BarisEReport {
  periode: string; // mis. '2026-S1' (1 Jan – 30 Jun) / '2026-S2' (1 Jul – 31 Des)
  nomorIzinEdar: string;
  namaProduk: string;
  tipeUkuran: string;
  nomorBatch: string;
  stokAwalPeriode: number;
  jumlahPemasukan: number;
  jumlahPenyaluran: number;
  stokAkhirPeriode: number;
  namaSaranaTujuan: string;
  kodeSaranaWilayah: string;
  catatanValidasi: string[];
}

/** Riwayat ekspor e-Report (jejak audit pelaporan semesteran). */
export interface RiwayatEksporEReport {
  id: string;
  periode: string;
  waktu: string;
  pengguna: string;
  jumlahBaris: number;
  namaBerkas: string;
  format: 'CSV' | 'XLS';
}

// 5. Teknisi & Layanan Purna Jual
export interface LayananTeknis {
  id: string;
  nomorTiket: string;
  jenisLayanan: 'Instalasi & Uji Fungsi' | 'Kalibrasi Berkala' | 'Pemeliharaan Preventif' | 'Perbaikan Kerusakan';
  fasyankes: string;
  namaAlkes: string;
  tipeModel: string;
  nomorSeri: string;
  teknisi: string;
  tanggalJadwal: string;
  tanggalSelesai?: string;
  status: 'Menunggu Jadwal' | 'Proses Pengerjaan' | 'Selesai & Berita Acara Terbit' | 'Menunggu Suku Cadang';
  nomorSertifikatKalibrasi?: string;
  hasilUjiFungsi: 'Lolos Parameter Klinis' | 'Perlu Penyetelan' | 'Tidak Layak Pakai';
  catatanTeknisi: string;
}

// 6. Produksi / Manufaktur
export interface BetsProduksi {
  id: string;
  nomorBMR: string; // Batch Manufacturing Record
  namaProduk: string;
  nomorBatch: string;
  jumlahRencana: number;
  jumlahRealisasi: number;
  satuan: string;
  ruangBersih: 'Cleanroom Kelas C' | 'Cleanroom Kelas D' | 'Area Perakitan Terkendali';
  tanggalMulai: string;
  tanggalTarget: string;
  status: 'Penimbangan' | 'Perakitan' | 'Pengemasan Primer' | 'Sterilisasi' | 'Rilis QC';
  catatanSanitasi: string;
  penanggungJawab: string;
}

// 7. Purchasing & Procurement
export interface PemasokAlkes {
  id: string;
  namaPemasok: string;
  kategori: 'Pabrikan Dalam Negeri' | 'Prinsipal Luar Negeri' | 'Distributor Tunggal' | 'Bahan Baku Steril';
  nomorIzinPenyalur: string; // SDAK / Izin Edar Produsen
  negara: string;
  statusAuditMutu: 'Terkualifikasi' | 'Perlu Re-evaluasi' | 'Ditangguhkan';
  skorEvaluasi: number; // 0 - 100
  tanggalEvaluasiTerakhir: string;
  kontak: string;
  // --- mst_partners: identitas resmi sarana penyalur untuk pemetaan e-Report ---
  tipeMitra?: TipeMitra;
  kodeSaranaKemenkes?: string;
  npwp?: string;
  kodeProvinsi?: string;
  kodeKota?: string;
}

export interface PurchaseOrderAlkes {
  id: string;
  nomorPO: string;
  pemasokId: string;
  namaPemasok: string;
  tanggalPO: string;
  estimasiTiba: string;
  totalNilai: number;
  status: 'Diajukan' | 'Disetujui Purchasing' | 'Disetujui PJT' | 'Dalam Pengiriman' | 'Tiba di Gudang';
  catatanPJT: string;
  sumberPengajuan?: 'sales' | 'gudang' | 'purchasing';
  pengajuId?: string;
  namaProduk?: string;
  kodeSKU?: string;
  jumlahUnit?: number;
  hargaSatuan?: number;
  riwayatStatus?: { status: PurchaseOrderAlkes['status']; actorId: string; waktu: string }[];
}

export interface PengajuanPurchaseOrder {
  id: string;
  sumber: 'sales' | 'gudang' | 'purchasing';
  pemasokId: string;
  tanggalPO: string;
  estimasiTiba: string;
  totalNilai: number;
  catatanPJT: string;
  namaProduk: string;
  kodeSKU: string;
  jumlahUnit: number;
  hargaSatuan: number;
}

// 8. Sales & Marketing
export interface PenjualanAlkes {
  id: string;
  nomorPesanan: string;
  fasyankes: string; // RSUP / RSUD / Klinik
  jalurPenjualan: 'e-Katalog LKPP' | 'Tender RS Pemerintah' | 'Pembelian Langsung RS Swasta' | 'Klinik & Laboratorium';
  namaAlkes: string;
  produkId?: string;
  kodeSKU?: string;
  nomorBatch: string;
  jumlah: number;
  satuan: string;
  totalHarga: number;
  statusVerifikasiEtikaIklan: 'Memenuhi Etika Promosi' | 'Perlu Review PJT';
  statusKirim: 'Verifikasi Pesanan' | 'Menunggu Alokasi FEFO' | 'Terkirim' | 'Diterima Fasyankes' | 'Dibatalkan';
  tanggalPesanan: string;
  pelangganId?: string;
  nomorIzinEdar?: string;
  hargaSatuan?: number;
  diskonNilai?: number;
  ppnPersen?: number;
  nomorFaktur?: string;
  metodePembayaran?: 'Tunai' | 'TOP 30 Hari' | 'TOP 45 Hari' | 'TOP 60 Hari' | 'Termin Bertahap';
  tanggalJatuhTempo?: string;
  hasilValidasiRegulasi?: HasilValidasiSO;
  promosiFoc?: PromosiFOCPesanan;
}

export interface HasilValidasiRegulasiItem {
  aturan: string;
  status: 'Lolos' | 'Ditolak';
  keterangan: string;
}

export interface HasilValidasiSO {
  status: 'Lolos' | 'Ditolak';
  tanggalValidasi: string;
  pengguna: string;
  pemeriksaan: HasilValidasiRegulasiItem[];
}

// 9. Post-Market Surveillance (PMS) / Vigilance
export interface LaporanKTD {
  id: string;
  nomorLaporanKTD: string;
  fasyankes: string;
  namaAlkes: string;
  nomorIzinEdar: string;
  nomorBatch: string;
  nomorSeri?: string;
  tanggalKejadian: string;
  dampakPasien: 'Kematian' | 'Cedera Serius / Penurunan Fungsi Tubuh' | 'Cedera Ringan' | 'Malfungsi Tanpa Cedera';
  kronologi: string;
  statusLaporKemenkes: 'Belum Dilaporkan' | 'Terkirim ke e-Watch Alkes' | 'Investigasi Bersama Kemenkes' | 'Selesai';
  tindakanSegera: string;
  statusFSCA: 'Tidak Diperlukan' | 'Peringatan Keselamatan' | 'Rekomendasi Recall';
}

export interface PenarikanProduk {
  id: string;
  nomorRecall: string;
  namaAlkes: string;
  nomorBatchTerdampak: string;
  alasanRecall: string;
  klasifikasiRecall: 'Kelas I (Risiko Kematian/Cedera Serius)' | 'Kelas II (Risiko Medis Sementara)' | 'Kelas III (Tidak Menimbulkan Risiko Medis)';
  jumlahBeredar: number;
  jumlahTelahDitarik: number;
  fasyankesTerdampak: string[];
  tanggalMulaiRecall: string;
  targetSelesai: string;
  status: 'Pemberitahuan Dikirim' | 'Penarikan Lapangan' | 'Karantina Pusat' | 'Pemusnahan / Return Pabrik' | 'Ditutup';
}

// 10. HRD & Pelatihan
export interface PelatihanPersonil {
  id: string;
  judulPelatihan: string;
  standarRegulasi: 'CDAKB Permenkes 4/2014' | 'CPAKB Permenkes 20/2017' | 'ISO 13485:2016' | 'K3 & Higiene Medis' | 'Manajemen Suhu Dingin';
  tanggalPelaksanaan: string;
  instruktur: string;
  peserta: string[];
  jumlahPeserta: number;
  statusEvaluasi: 'Tuntas & Bersertifikat' | 'Jadwal Mendatang' | 'Perlu Ujian Ulang';
  skorKelulusanRataRata: number;
}

export interface SertifikasiPegawai {
  id: string;
  namaKaryawan: string;
  jabatan: string;
  divisi: string;
  nomorSIP_STR?: string; // Khusus PJT Apoteker / Elektromedis
  sertifikasiCDAKB: boolean;
  sertifikasiISO13485: boolean;
  tanggalMasaBerlakuSertifikat: string;
}

// 11. Finance & Accounting
export interface TransaksiKeuangan {
  id: string;
  nomorFaktur: string;
  kategori: 'Pendapatan Alkes' | 'Biaya Uji Kalibrasi' | 'Biaya Audit ISO/CDAKB' | 'Pengadaan Suku Cadang' | 'Biaya Retur Mutu';
  fasyankesAtauPemasok: string;
  tanggal: string;
  jumlah: number;
  statusPembayaran: 'Lunas' | 'Menunggu Jatuh Tempo' | 'Lewat Jatuh Tempo';
  ppnStatus: 'PPN 11% Terbit Faktur Pajak' | 'Bebas PPN';
  barisFaktur?: {
    deskripsi: string;
    kodeSKU?: string;
    jumlah: number;
    satuan: string;
    hargaSatuan: number;
    subtotal: number;
    tarifPpnPersen: number;
    nilaiPpn: number;
    jenis: 'Produk' | 'FOC';
  }[];
}

/** ---- Pembukuan dua-entry (F&A). Kontrak tipe ini adalah cerminan skema PostgreSQL
 *  di docs/phase-2-schema-finance.sql; mengganti salah satu tanpa yang lain membuat
 *  migrasi Fase 2 tidak mekanis lagi. ---- */

/** Nominal disimpan sebagai rupiah bulat. Toleransi float (|debit-kredit| < 0.001)
 *  menerima jurnal "hampir balance" yang tidak bisa diaudit; padanan SQL-nya NUMERIC(17,2). */
export type TipeAkun = 'Aset' | 'Kewajiban' | 'Ekuitas' | 'Pendapatan' | 'Beban';

export type KelompokLaporan =
  | 'Aset Lancar'
  | 'Aset Tidak Lancar'
  | 'Kewajiban Lancar'
  | 'Kewajiban Tidak Lancar'
  | 'Ekuitas'
  | 'Pendapatan Operasional'
  | 'Pendapatan Lain-lain'
  | 'Harga Pokok Penjualan'
  | 'Beban Operasional'
  | 'Beban Lain-lain';

/** Pemetaan akun ke baris laporan dibuat lewat kelompokLaporan, bukan lewat kode induktif,
 *  supaya Neraca/Laba Rugi tidak pecah saat CoA diperdalam. */
export interface AkunCoA {
  kode: string;
  nama: string;
  tipe: TipeAkun;
  kelompokLaporan: KelompokLaporan;
  saldoNormal: 'Debet' | 'Kredit';
  aktif: boolean;
  catatanRegulasi?: string;
}

export type StatusJurnal = 'Draft' | 'Posted' | 'Void';

export type SumberRujukanJurnal =
  | 'FAKTUR_PENJUALAN'
  | 'BEBAN_MUTU_KALIBRASI'
  | 'BEBAN_AUDIT_ISO_CDAKB'
  | 'PENGADAAN_SUKU_CADANG'
  | 'BIAYA_RETUR_MUTU'
  | 'WRITE_OFF_BATCH'
  | 'HPP_PENGIRIMAN'
  | 'PROMOSI_FOC'
  | 'CADANGAN_PENURUNAN_NILAI'
  | 'LANDED_COST_IMPOR'
  | 'PENYETAN_PAJAK'
  | 'PEMBUKAAN_PERIODE'
  | 'KOREKSI_JURNAL';

export type PusatBiayaId =
  | 'PB-MFG'
  | 'PB-DIST'
  | 'PB-REG'
  | 'PB-QA'
  | 'PB-SALES'
  | 'PB-HR'
  | 'PB-IT'
  | 'PB-HQ';

export interface JurnalBaris {
  akunKode: string;
  debit: number;
  kredit: number;
  /** Kunci traceability CDAKB: jurnal yang menyentuh barang selalu menyebut nomor batch. */
  nomorBatch?: string;
  pusatBiayaId?: PusatBiayaId;
  keterangan?: string;
}

/** Header jurnal umum. Angka yang sudah Posted tidak pernah di-UPDATE; koreksi dibuat
 *  dengan jurnal pembalik (lihat `balikanJurnal` di src/utils/akuntansi.ts). */
export interface JurnalKeuangan {
  id: string;
  nomorJournal: string;
  tanggalTransaksi: string;
  tanggalPosting: string | null;
  sumberRujukan: SumberRujukanJurnal;
  idRujukan: string;
  uraian: string;
  status: StatusJurnal;
  dibuatOleh: string;
  peranPembuat: string;
  baris: JurnalBaris[];
  hashSebelum: string;
  hash: string;
  jurnalAsalDibalik?: string;
  alasanBalik?: string;
  periode?: string;
}

/** Dasar biaya per batch. Sistem lama tidak menyimpan harga pokok sama sekali, jadi nilai
 *  di sini adalah master baru; selama `asal: 'DUMMY'` angkanya tidak boleh masuk laporan resmi. */
export interface ValuasiBatch {
  nomorBatch: string;
  kodeSKU: string;
  namaAlkes: string;
  tanggalProduksi: string;
  tanggalKedaluwarsa: string;
  qtyTercatat: number;
  satuan: string;
  nilaiPerUnit: number;
  metode: 'FIFO' | 'Rata-rata Tertimbang' | 'Harga Beli Aktual';
  sumberBiaya: 'Purchase Order' | 'BMR Produksi' | 'Taksiran Manajemen';
  rujukanSumber: string;
  asal: 'DUMMY' | 'ASLI';
  tercatatPada: string;
}

export interface PeriodeBuku {
  id: string;
  label: string;
  status: 'Terbuka' | 'Dikunci' | 'Ditutup';
  ditutupPada: string | null;
  ditutupOleh: string;
  alasan: string;
}

export type PerlakuanPajak =
  | 'Kredit Pajak'
  | 'Kapitalisasi Persediaan'
  | 'Beban Operasional'
  | 'Pajak Keluaran';

export interface TetapanPajak {
  id: string;
  nama: string;
  jenis: 'PPN Keluaran' | 'PPN Masukan' | 'PPN Impor' | 'PPh 22 Impor' | 'Bea Masuk' | 'PPh 23 Jasa' | 'PPh 21';
  tarifPersen: number;
  diperlakukanSebagai: PerlakuanPajak;
  berlakuMulai: string;
  berlakuSampai: string | null;
  dasarHukum: string;
  statusVerifikasiPJT: 'Terverifikasi' | 'Perlu Verifikasi PJT';
  keterangan: string;
}

// 12. IT & Traceability Hub
export interface LogAuditTrail {
  id: string;
  waktu: string;
  pengguna: string;
  peran: string;
  modul: string;
  aktivitas: string;
  nomorReferensi: string;
  statusIntegritas: 'Tervalidasi Digital' | 'Peringatan';
  // Jejak perubahan kolom untuk audit regulasi medis (CDAKB & ISO 13485 klausul 4.2.4 / data integrity ALCOA+)
  perubahan?: { kolom: string; nilaiLama: string; nilaiBaru: string }[];
}

export interface TraceabilityResult {
  nomorBatch: string;
  namaAlkes: string;
  nomorIzinEdar: string;
  produsen: string;
  tanggalPenerimaan: string;
  hasilInspeksiQC: string;
  lokasiGudang: string;
  logSuhuStatus: string;
  fasyankesPenerima: {
    nama: string;
    nomorSuratJalan: string;
    tanggalKirim: string;
    jumlah: number;
  }[];
  statusRecall: 'Aman (Tidak Ada Recall)' | 'Dalam Pengawasan Recall';
}

// 13. HRIS (Human Resource Information System) Alkes
export type LokasiKerja = 'Pabrik Manufaktur' | 'Kantor Pusat' | 'Gudang Distribusi';

export interface RiwayatMutasi {
  id: string;
  karyawanId: string;
  tanggalEfektif: string;
  tanggalBerakhir: string | null;
  jabatan: string;
  divisi: string;
  lokasi: LokasiKerja;
  grade: string;
  alasanMutasi: string;
}

export interface GradeJabatan {
  id: string;
  kodeGrade: string;
  namaGrade: string;
  rentangGajiMin: number;
  rentangGajiMax: number;
  contohJabatan: string[];
  uraianTugasRingkas: string;
}

export interface KaryawanHRIS {
  id: string;
  nik: string;
  nama: string;
  jabatan: string;
  divisi: string;
  lokasi: LokasiKerja;
  grade: string;
  statusKaryawan: 'Tetap' | 'Kontrak (PKWT)' | 'Outsourcing';
  tanggalBergabung: string;
  tanggalLahir: string;
  statusRekamMedis: 'Fit to Work' | 'Fit with Restriction' | 'Perlu Evaluasi';
  gajiPokok: number;
  sertifikasi: { nama: string; nomor: string; masaBerlaku: string }[];
}

export type SumberAbsensi = 'Geofencing GPS (Mobile)' | 'Fingerprint (Pabrik)' | 'Face Recognition (Pabrik)' | 'Manual HR';

export interface JadwalShift {
  id: string;
  namaShift: 'Shift 1 (07.00-15.00)' | 'Shift 2 (15.00-23.00)' | 'Shift 3 (23.00-07.00)';
  area: string;
  tanggalMulai: string;
  tanggalBerakhir: string;
  polaRotasi: string;
  tim: string[];
}

export interface LogAbsensi {
  id: string;
  karyawanId: string;
  nama: string;
  tanggal: string;
  jamMasuk: string;
  jamKeluar: string;
  sumber: SumberAbsensi;
  status: 'Hadir' | 'Terlambat' | 'Izin' | 'Sakit' | 'Mangkir';
  lokasi: string;
}

export interface PengajuanCuti {
  id: string;
  karyawanId: string;
  namaKaryawan: string;
  jenis: 'Cuti Tahunan' | 'Sakit' | 'Izin Khusus' | 'Cuti Melahirkan';
  tanggalMulai: string;
  tanggalSelesai: string;
  jumlahHari: number;
  alasan: string;
  status: 'Menunggu' | 'Disetujui' | 'Ditolak';
  disetujuiOleh?: string;
  tanggalPengajuan: string;
}

export interface PerhitunganLembur {
  id: string;
  karyawanId: string;
  nama: string;
  tanggal: string;
  jamLembur: number;
  upahPerJam: number;
  totalLembur: number;
  status: 'Menunggu Persetujuan' | 'Disetujui' | 'Ditolak';
}

export interface SlipGaji {
  id: string;
  periode: string;
  karyawanId: string;
  nama: string;
  gajiPokok: number;
  tunjanganKehadiran: number;
  insentifSales: number;
  insentifProduksi: number;
  potonganAbsensi: number;
  lembur: number;
  bpjsKesehatanKaryawan: number;
  bpjsJhtKaryawan: number;
  bpjsJpKaryawan: number;
  pph21: number;
  tunjanganPajak: number;
  metodePph21: 'Gross' | 'Gross Up' | 'Net';
  takeHomePay: number;
  status: 'Draft' | 'Diproses' | 'Dibayar';
}

export interface KandidatATS {
  id: string;
  nama: string;
  posisiDilamar: string;
  tahap: 'Skrining CV' | 'Tes Teknis' | 'Wawancara User' | 'Background Check' | 'Offering' | 'Onboarding' | 'Ditolak';
  skorKataKunci: number;
  kataKunciTerdeteksi: string[];
  verifikasiLisensi: { jenis: string; nomor: string; status: 'Terverifikasi' | 'Menunggu' | 'Tidak Valid' }[];
  checklistOnboarding: { item: string; selesai: boolean }[];
  tanggalLamar: string;
}

export interface SkillMatrix {
  id: string;
  karyawanId: string;
  nama: string;
  mesinAtauProses: string;
  level: 'Trainee' | 'Operator' | 'Mahir' | 'Trainer';
  tanggalPenilaian: string;
  penilai: string;
}

export interface KpiKaryawan {
  id: string;
  karyawanId: string;
  nama: string;
  kerangka: 'Balanced Scorecard (Kantor/Sales)' | 'Efisiensi Manufaktur';
  periode: string;
  indikator: string;
  target: string;
  realisasi: string;
  capaianPersen: number;
}

export interface UmpanBalik360 {
  id: string;
  karyawanId: string;
  nama: string;
  periode: string;
  skorAtasan: number;
  skorRekan: number;
  skorBawahan: number;
  skorDiriSendiri: number;
  status: 'Berjalan' | 'Selesai';
}

export interface InsidenK3 {
  id: string;
  nomorLaporan: string;
  tanggal: string;
  area: string;
  jenis: 'Kecelakaan Kerja' | 'Near Miss' | 'Penyakit Akibat Kerja';
  kronologi: string;
  tingkatRisiko: 'Tinggi' | 'Sedang' | 'Rendah';
  tindakanKorektif: string;
  status: 'Investigasi' | 'CAPA Berjalan' | 'Ditutup';
  hariKehilangan: number;
}

export interface RekamMcu {
  id: string;
  karyawanId: string;
  nama: string;
  tanggalMcu: string;
  jenisPemeriksaan: string;
  paparan: string;
  hasil: 'Fit to Work' | 'Fit with Restriction' | 'Perlu Evaluasi';
  dokterPemeriksa: string;
  jadwalBerikutnya: string;
}

export interface DistribusiApd {
  id: string;
  karyawanId: string;
  nama: string;
  jenisApd: string;
  standar: string;
  tanggalDistribusi: string;
  jumlah: number;
  kondisi: 'Baru' | 'Penggantian Berkala';
  tandaTerima: boolean;
}

// ==================== SALES & MARKETING (Cetak Biru Divisi Komersial) ====================

export type TipeFasyankes =
  | 'RS Pemerintah'
  | 'RS Swasta'
  | 'Klinik'
  | 'Apotek'
  | 'Laboratorium'
  | 'Dinas Kesehatan';

export type StatusAkreditasi = 'Paripurna' | 'Utama' | 'Madya' | 'Pratama' | 'Belum Terakreditasi';

/** 1.1 B2B Customer Profiling — sekaligus dasar Credit Limit & TOP Control (4.3) */
export interface PelangganB2B {
  id: string;
  kodePelanggan: string;
  namaInstalasi: string;
  tipeFasyankes: TipeFasyankes;
  provinsi: string;
  rayonDistribusi: string;
  akreditasi: StatusAkreditasi;
  nomorIzinOperasional: string;
  tanggalBerlakuIzin: string;
  penanggungJawabPengadaan: string;
  namaDokterPenanggungJawab: string;
  spesialisasiDokter: string;
  batasKredit: number;
  piutangBerjalan: number;
  tanggalJatuhTempoPiutang: string;
  termsOfPaymentHari: number;
  statusPelanggan: 'Aktif' | 'Non-aktif';
  // --- mst_partners: kode sarana/RS Kemenkes (IDAK) + wilayah administratif e-Report ---
  tipeMitra?: TipeMitra;
  kodeSaranaKemenkes?: string;
  npwp?: string;
  kodeProvinsi?: string;
  kodeKota?: string;
  alamat1?: string;
  alamat2?: string;
  wilayahCustomer?: string;
  penanggungJawabSales?: string;
  emailCustomer?: string;
  nomorWhatsapp?: string;
  afiliasiKeterangan?: string;
  namaPajak?: string;
  kodeFakturPajak?: string;
  bl?: boolean;
  alamatPengiriman?: { alamat1: string; alamat2: string; kota: string }[];
  alamatPajak?: { alamat1: string; alamat2: string; kota: string };
  kotaSurat?: string;
  nomorTelepon?: string;
  nomorFax?: string;
  maxCnPersen?: number;
  noCn?: boolean;
  maxSkiPersen?: number;
  setHarga?: string;
  kontakPerson?: string;
  jabatanKontak?: string;
  izinCustomer?: string;
  /** Email pengadaan yang dipakai untuk menyarankan penautan akun Customer Portal (selalu dikonfirmasi staf). */
  emailPortal?: string;
}

export type TahapProspek =
  | 'Perkenalan Alat'
  | 'Demo Produk'
  | 'Negosiasi Harga'
  | 'Penawaran Resmi'
  | 'Pemenang'
  | 'Gagal';

/** 1.2 Lead & Opportunity Pipelines */
export interface ProspekAlkes {
  id: string;
  nomorProspek: string;
  namaProspek: string;
  tipeFasyankes: TipeFasyankes;
  sumberLead: 'Pameran' | 'Simposium' | 'Cold Call' | 'Rujukan' | 'LPSE' | 'e-Katalog LKPP' | 'E-Purchasing' | 'Situs Web';
  tahap: TahapProspek;
  produkDiminati: string;
  nilaiEstimasi: number;
  probabilitasPersen: number;
  medRep: string;
  rayonDistribusi: string;
  tanggalDibuat: string;
  tanggalTindakLanjut: string;
  catatan: string;
}

/** 1.3 Mapping Area & Sales Territory */
export interface TeritorialPenjualan {
  id: string;
  kodeRayon: string;
  namaRayon: string;
  provinsiDilayani: string[];
  medRep: string;
  nikMedRep: string;
  targetTahunan: number;
  realisasiYtd: number;
  daftarPelanggan: string[];
  catatanTumpangTindih: string;
}

/** 2.1 LPSE Scraper & Alert System */
export interface TenderAlkes {
  id: string;
  nomorPengumuman: string;
  namaPengadaan: string;
  sumber: 'LPSE' | 'e-Katalog LKPP' | 'E-Purchasing' | 'Tender Mandiri RS';
  instansiPembuat: string;
  provinsi: string;
  nilaiHps: number;
  batasAkhirPengajuan: string;
  statusTender: 'Aktif' | 'Hampir Tutup' | 'Sudah Tutup' | 'Dimenangkan' | 'Kalah';
  persyaratanKunci: string[];
  produkDitawarkan: string;
  nomorIzinEdarDipersyaratkan: string;
  tautanPengumuman: string;
}

/** 2.2 Contract & Pricing Agreement — penguncian harga hasil tender */
export interface KontrakHarga {
  id: string;
  nomorKontrak: string;
  pelangganId: string;
  periodeMulai: string;
  periodeSelesai: string;
  statusKontrak: 'Aktif' | 'Habis Masa' | 'Dibatalkan';
  daftarHargaTerkunci: { namaAlkes: string; hargaTerkunci: number; satuan: string }[];
  ditandatanganiOleh: string;
  verifikasiEtikaPromosiPjt: 'Memenuhi Etika Promosi' | 'Perlu Review PJT';
}

/** 3.1 Visit Planner & Geo-Tagging */
export interface KunjunganMedRep {
  id: string;
  tanggal: string;
  medRep: string;
  pelangganId: string;
  tujuanKunjungan: 'Perkenalan Alat' | 'Demo Produk' | 'Negosiasi' | 'Pascapenjualan' | 'Pengumpulan Dokumen Tender';
  koordinatFasyankes: { lat: number; lon: number };
  koordinatCheckIn: { lat: number; lon: number } | null;
  radiusGeofenceMeter: number;
  jamCheckIn: string;
  jamCheckOut: string | null;
  hasilKunjungan: string;
  tindakLanjut: string;
}

/** 3.2 Product Knowledge & Digital Brochure */
export interface PengetahuanProdukAlkes {
  id: string;
  namaAlkes: string;
  tipeModel: string;
  kategori: IzinEdarAlkes['kategori'];
  nomorIzinEdar: string;
  tanggalKedaluwarsaNie: string;
  produsen: string;
  spesifikasiRingkas: string;
  poinJual: string[];
  tautanBrosur: string;
  tautanVideoDemo: string;
  pertanyaanTeknisUmum: { pertanyaan: string; jawaban: string }[];
}

/** 3.3 Mobile Order Taking (Pre-Order) */
export interface PraOrderMedRep {
  id: string;
  nomorPraOrder: string;
  pelangganId: string;
  medRep: string;
  tanggal: string;
  item: { namaAlkes: string; nomorBatch: string; jumlah: number; hargaSatuan: number }[];
  statusPraOrder: 'Draf' | 'Terkirim ke Gudang' | 'Konversi Sales Order' | 'Ditolak';
}

/** 4.2 Multi-Level Pricing & Discount Engine */
export interface SkemaHargaAlkes {
  id: string;
  namaSkema: string;
  namaAlkes: string;
  level: 'Harga Eceran' | 'Harga Institusi' | 'Harga Distributor';
  pelangganTarget: string;
  hargaDasar: number;
  potonganKuantitas: { ambangMinUnit: number; diskonPersen: number }[];
  bonusUnit: number;
  status: 'Aktif' | 'Non-aktif';
}

/** 5.1 Batch/Lot & Serial Number Tracking */
export interface UnitSerialAlkes {
  id: string;
  nomorSerial: string;
  nomorBatch: string;
  namaAlkes: string;
  pelangganId: string;
  nomorSalesOrder: string;
  nomorInvoice: string;
  tanggalKirim: string;
  statusUnit: 'Terjual' | 'Di Gudang' | 'Unit Demo' | 'Dalam Perbaikan' | 'Ditarik (Recall)';
  // --- Trek B: siklus hidup alat berat (penerimaan -> instalasi -> kalibrasi -> pemeliharaan -> decommissioning) ---
  tahapSiklusHidup?: 'Penerimaan Gudang' | 'Di Gudang' | 'Terinstalasi di Fasyankes' | 'Kalibrasi Berkala' | 'Pemeliharaan' | 'Decommissioning';
  kalibrasiBerikutnya?: string;
  tanggalInstalasi?: string;
  kodeFasyankesSatuSehat?: string;
  statusErp?: StatusSerialErp;
}

/** 5.2 Warranty & Instalasi Base */
export interface GaransiInstalasi {
  id: string;
  nomorSerial: string;
  namaAlkes: string;
  pelangganId: string;
  tanggalInstalasi: string;
  teknisi: string;
  masaGaransiBulan: number;
  jadwalPemeliharaanBerikutnya: string;
  catatan: string;
}

/** 6.1 Event & Simposium Manager */
export interface KampanyeAlkes {
  id: string;
  namaKegiatan: string;
  jenisKegiatan: 'Simposium' | 'Pameran Internasional' | 'Workshop Klinis' | 'Edukasi Spesialis';
  lokasi: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  anggaran: number;
  realisasiBiaya: number;
  prospekDihasilkan: number;
  nilaiKonversi: number;
  penanggungJawab: string;
  status: 'Rencana' | 'Berjalan' | 'Selesai';
}

/** 6.2 Sample & Demo Unit Tracking */
export interface UnitDemoAlkes {
  id: string;
  nomorUnit: string;
  namaAlkes: string;
  nomorBatch: string;
  pelangganId: string;
  tanggalPinjam: string;
  tanggalHarusKembali: string;
  statusPinjam: 'Terpinjam' | 'Dikembalikan' | 'Konversi Jadi Penjualan' | 'Hilang';
  penanggungJawab: string;
  nomorBeritaAcara: string;
}

/** 6.3 Loyalty & Rebate Program */
export interface ProgramRebate {
  id: string;
  namaProgram: string;
  mitraId: string;
  periode: string;
  targetVolumeUnit: number;
  realisasiVolumeUnit: number;
  persenRebate: number;
  nilaiTransaksiPeriode: number;
  statusPembayaran: 'Belum Jatuh Tempo' | 'Terverifikasi' | 'Terbayar';
}

/** 7.2 Demand Forecasting — basis historis per produk, rayon, dan bulan */
export interface RiwayatPenjualanBulanan {
  id: string;
  namaAlkes: string;
  kategoriProduk: IzinEdarAlkes['kategori'];
  rayonDistribusi: string;
  bulan: string;
  unitTerjual: number;
  nilaiPenjualan: number;
}

// ==================== NEWSLETTER & MAILING LIST — mesin: listmonk ====================
// Nama entitas, status, dan enum mengikuti istilah asli listmonk (Subscriber, List,
// Campaign, Template, Media) supaya cocok dengan dashboard dan REST API-nya
// (knadh/listmonk — models/models.go + docs/api.md); penjelasan tetap berbahasa Indonesia.

export type TipeDaftarSurat = 'Private' | 'Public' | 'Group';
export type MetodeOptInSurat = 'single' | 'double';
/** Public list harus dikonfirmasi owner sebelum bisa dipakai mengirim. */
export type StatusDaftarSurat = 'unconfirmed' | 'confirmed';
/** Blocked diturunkan dari ambang bounce beruntun; Imported = belum pernah dikirim. */
export type StatusPelangganSurat = 'Enabled' | 'Unsubscribed' | 'Blocked' | 'Imported';
export type StatusKampanyeSurat =
  | 'draft'
  | 'scheduled'
  | 'running'
  | 'paused'
  | 'sending'
  | 'finished'
  | 'cancelled';
/** optin = kampanye konfirmasi keanggotaan, regular = buletin/blast. */
export type TipeKampanyeSurat = 'regular' | 'optin';
export type MimeKampanyeSurat = 'text/plain' | 'text/html' | 'multipart/alternative';
export type TipeTemplatSurat = 'campaign' | 'optin' | 'tx' | 'public-list';
export type SumberPelangganSurat = 'Impor CSV' | 'Public list' | 'Double opt-in' | 'API / CRM' | 'Entri manual';

/** listmonk: List (POST /api/lists). Group tidak punya halaman langganan sendiri. */
export interface DaftarSurat {
  id: string;
  nama: string;
  tipe: TipeDaftarSurat;
  optin: MetodeOptInSurat;
  status: StatusDaftarSurat;
  tag: string[];
  templatDefaultId: string;
  keterangan: string;
}

/** listmonk: Subscriber (int64 id + uuid + email unik + attributes JSONB). */
export interface PelangganSurat {
  id: string;
  uuid: string;
  surel: string;
  nama: string;
  status: StatusPelangganSurat;
  daftarIds: string[];
  atribut: Record<string, string | number>;
  sumber: SumberPelangganSurat;
  tanggalBerlangganan: string;
  bounceBeruntun: number;
  catatan: string;
}

/** listmonk: Link tracking — total dan unik dilaporkan terpisah. */
export interface TautanTerlacak {
  url: string;
  klikTotal: number;
  klikUnik: number;
}

/** listmonk: Campaign (POST /api/campaigns). Hanya satu kampanye boleh berstatus mengirim. */
export interface KampanyeSurat {
  id: string;
  nomorKampanye: string;
  nama: string;
  subjek: string;
  dariNama: string;
  dariSurel: string;
  tipe: TipeKampanyeSurat;
  mime: MimeKampanyeSurat;
  daftarIds: string[];
  templatId: string;
  status: StatusKampanyeSurat;
  jadwalKirim: string;
  jadwalSelesai: string;
  targetTotal: number;
  terkirim: number;
  dibukaTotal: number;
  dibukaUnik: number;
  klikTotal: number;
  klikUnik: number;
  bounce: number;
  keluhan: number;
  berhentiLangganan: number;
  lajuPerDetik: number;
  tautan: TautanTerlacak[];
  penanggungJawab: string;
  catatan: string;
}

/** listmonk: Template — body memakai Go template, mis. {{ WrapText .Content }} dan {{ L "Unsubscribe" }}. */
export interface TemplatSurat {
  id: string;
  nama: string;
  tipe: TipeTemplatSurat;
  bodyHtml: string;
  isActive: boolean;
  catatan: string;
}

/** listmonk: Media library — gambar/lampiran yang dirujuk templat. */
export interface MediaSurat {
  id: string;
  namaFile: string;
  tipeMime: string;
  ukuranKB: number;
  url: string;
  diunggahPada: string;
  penanggungJawab: string;
}

/** listmonk: Transactional messages — POST /api/message-email, tanpa statistik campaign. */
export interface PesanTransaksional {
  id: string;
  surel: string;
  subjek: string;
  status: 'queued' | 'sent' | 'failed';
  dikirimPada: string;
  keperluan: string;
}

/** Kunci settings listmonk (app.*, smtp.*, bounce.*). Kredensial SMTP tidak pernah
 *  disimpan di aplikasi — password dan API key hanya ada di instance listmonk. */
export interface KonfigurasiSurat {
  appFromName: string;
  appFromEmail: string;
  smtpHost: string;
  smtpPort: number;
  smtpAuth: 'none' | 'plain' | 'login' | 'cram';
  smtpEncryption: 'none' | 'tls' | 'starttls';
  smtpUser: string;
  /** app.rate — batas pesan per detik per pekerja. */
  appRate: number;
  /** app.batch_size — harus lebih besar dari laju x jumlah thread. */
  batchSize: number;
  /** app.concurrency — jumlah pekerja pengirim. */
  concurrency: number;
  /** app.max_send_errors — kelebihan kesalahan menjeda kampanye otomatis. */
  maxSendErrors: number;
  /** bounce.* — jumlah bounce beruntun sebelum aksi. */
  ambangBounce: number;
  aksiBounce: 'blocklist' | 'unsubscribe' | 'delete';
  optInDefault: MetodeOptInSurat;
  lacakTautan: boolean;
  urlInstance: string;
}

// ==================== WEBSITE (CMS) — Konten Situs Publik ====================
// Pola mengikuti dashboard website bejo-pos: satu konfigurasi akar, pemisahan draf
// dan versi terbit, setiap item punya id + isActive, dan seluruh perubahan tercatat
// pada audit trail (Old Value / New Value).

// ==================== TAMPILAN SITUS PUBLIK (CMS Template) ====================
// Ditambahkan 2026-11: admin mengatur template, warna merek, font, dan urutan seksi
// Beranda dari menu Website. Semua opsional pada tipe data — konfigurasi lama tanpa
// field ini tetap sah (dinormalkan oleh tampilanEfektif di src/utils/tampilan.ts).

export type TemplateSitus = 'remedi-klasik' | 'remedi-gelap' | 'remedi-minimal' | 'remedi-vscode' | 'remedi-modern';
export type FontSitus = 'quicksand' | 'open-sans' | 'jetbrains-mono' | 'system';

/** Seksi beranda yang bisa disusun ulang dari CMS (bagian dari PETA_HALAMAN.beranda). */
export type KunciSeksiSitus =
  | 'hero'
  | 'slide'
  | 'kepercayaan'
  | 'solusi'
  | 'konsultasi'
  | 'statistik'
  | 'produk'
  | 'merek'
  | 'perjalanan'
  | 'institusi'
  | 'kegiatan'
  | 'promo'
  | 'artikel'
  | 'testimoni'
  | 'faq';
export interface TampilanSitus {
  /** id template dasar — menentukan gaya header/hero/footer & kepadatan */
  templateId: TemplateSitus;
  /** warna merek utama (tombol, aksen, tautan) — hex #RRGGBB */
  warnaUtama: string;
  /** warna merek sekunder (hover / aksen lemah) — hex #RRGGBB */
  warnaAksen: string;
  /** id font antarmuka situs */
  fontId: FontSitus;
  /** urutan seksi Beranda; seksi yang tidak dicantumkan dibuang dari beranda */
  berandaUrutan: KunciSeksiSitus[];
}

export type HalamanWebsite =
  | 'beranda'
  | 'produk'
  | 'solusi'
  | 'layanan'
  | 'sumber-daya'
  | 'tentang'
  | 'kontak';

export type TipeTautanWebsite = 'whatsapp' | 'url' | 'halaman' | 'email' | 'telepon';

/** Tujuan tombol/tautan: chat WA, URL luar, halaman internal, surel, atau telepon. */
export interface TautanWebsite {
  tipe: TipeTautanWebsite;
  nilai?: string;
}

/** Dasar item konten yang bisa disusun ulang, disembunyikan, dan ditelusuri asal datanya. */
export interface ItemWebsite {
  id: string;
  isActive: boolean;
  /** id entitas aplikasi asal (mis. id izin edar) — dipakai saat sinkronisasi konten */
  sumberId?: string;
  /** true = sudah disunting manual, tidak ditimpa saat sinkron dari data aplikasi */
  dikunci?: boolean;
}

/** Judul sebuah seksi: label kecil, judul H2, sub-judul, dan tautan "lihat semua". */
export interface KepalaSeksi {
  eyebrow?: string;
  judul: string;
  subjudul?: string;
  teksTautan?: string;
  tautan?: TautanWebsite;
}

/** Seksi berisi daftar kartu: dapat dimatikan seutuhnya, punya judul, dan daftar item. */
export interface SeksiDaftar<T extends ItemWebsite> {
  isActive: boolean;
  kepala: KepalaSeksi;
  item: T[];
}

/** Identitas merek pada header, footer, dan tab browser. */
export interface IdentitasSitus {
  nama: string;
  tagline: string;
  logoUrl?: string;
  footerLogoUrl?: string;
  faviconUrl?: string;
  judulSitus: string;
  metaDeskripsi: string;
}

export interface TautanMenuWebsite extends ItemWebsite {
  label: string;
  halaman?: HalamanWebsite;
  kategoriKey?: string;
}

export interface KolomMenuWebsite {
  id: string;
  judul: string;
  tautan: TautanMenuWebsite[];
}

/** Item navigasi header; 'mega' membuka panel kolom, 'link' menuju satu halaman. */
export interface ItemMenuWebsite extends ItemWebsite {
  label: string;
  tipe: 'mega' | 'link';
  halaman?: HalamanWebsite;
  kolom?: KolomMenuWebsite[];
}

export interface AksiHeaderWebsite {
  /** tombol pil utama header, mis. "Pesan Oligo" pada situs referensi */
  utamaTeks: string;
  utamaTautan: TautanWebsite;
  /** tombol sekunder, mis. "Hubungi Kami" */
  cadanganTeks: string;
  cadanganTautan: TautanWebsite;
  /** tautan login klien, mis. "Portal Pelanggan" */
  portalTeks?: string;
  portalUrl?: string;
}

export interface HeroSitus {
  isActive: boolean;
  badge: string;
  judul: string;
  subjudul: string;
  gambarUrl?: string;
  banner?: BannerHeroSitus[];
  bingkaiGambar?: 'border' | 'borderless';
  teksCtaUtama: string;
  tautanCtaUtama: TautanWebsite;
  teksCtaCadangan: string;
  tautanCtaCadangan: TautanWebsite;
}

export interface BannerHeroSitus extends ItemWebsite {
  eyebrow?: string;
  judul: string;
  subjudul?: string;
  imageUrl?: string;
  teksCtaUtama?: string;
  tautanCtaUtama?: TautanWebsite;
  teksCtaCadangan?: string;
  tautanCtaCadangan?: TautanWebsite;
}

/** Banner utama (slider). Rekomendasi gambar 1600 x 900 px. */
export interface SlideSitus extends ItemWebsite {
  eyebrow: string;
  judul: string;
  subjudul?: string;
  teksCta?: string;
  tautan?: TautanWebsite;
  imageUrl?: string;
}

/** Lencana pada strip kepercayaan di bawah hero (nomor sertifikat, skema mutu). */
export interface LencanaKepercayaanWebsite extends ItemWebsite {
  teks: string;
  keterangan: string;
}

/** Kartu solusi per kelompok kebutuhan (merujuk kategori izin edar alkes). */
export interface SolusiWebsite extends ItemWebsite {
  judul: string;
  deskripsi: string;
  kategoriKey?: string;
  jumlahProduk?: number;
  imageUrl?: string;
}

/** SKU turunan dari satu lini produk; stok ditautkan memakai SKU dan/atau nomor izin edar. */
export interface VarianSkuProduk {
  id: string;
  kodeSKU: string;
  tipeModel: string;
  nomorIzinEdar: string;
  statusIzinEdar: string;
  kategoriRegulasi?: string;
  kelasRisiko?: string;
  produsen?: string;
  negaraAsal?: string;
  hargaTayang?: string;
  hargaJualIdr?: number;
  hargaJualTerverifikasi?: boolean;
  beratPengirimanGram?: number;
  beratPengirimanTerverifikasi?: boolean;
  referensiHarga?: string;
  satuan?: string;
  zonaSuhu?: string;
  imageUrl?: string;
  stokTersedia?: number;
  dokumenUrl?: string;
  tautanLkpp?: string;
  tkdn?: string;
}

/** Kartu produk katalog dengan data master dan SKU yang dapat dilacak secara terpisah. */
export interface ProdukWebsite extends ItemWebsite {
  nama: string;
  tipeModel: string;
  kategori: string;
  kategoriRegulasi?: string;
  kelasRisiko: string;
  nomorIzinEdar: string;
  statusIzinEdar: string;
  produsen: string;
  negaraAsal: string;
  spesifikasi: string;
  poinJual: string[];
  tautanBrosur?: string;
  tautanVideo?: string;
  stokTersedia?: number;
  satuan?: string;
  zonaSuhu?: string;
  hargaTayang?: string;
  hargaJualIdr?: number;
  hargaJualTerverifikasi?: boolean;
  beratPengirimanGram?: number;
  beratPengirimanTerverifikasi?: boolean;
  referensiHarga?: string;
  imageUrl?: string;
  imageUrls?: string[];
  badge?: string;
  tanyaJawabTeknis?: { pertanyaan: string; jawaban: string }[];
  kodeSKU?: string;
  varianId?: string;
  peruntukan?: string[];
  varianSku?: VarianSkuProduk[];
  dokumenUrl?: string;
  tautanLkpp?: string;
  tkdn?: string;
}

/** Sumber kanonik produk; status publikasi tetap dikelola oleh Website CMS. */
export interface ProdukKatalog extends ProdukWebsite {
  peruntukan: string[];
  varianSku: VarianSkuProduk[];
}

/** Tahap perjalanan laboratorium/klien yang dilayani perusahaan. */
export interface LangkahPerjalananWebsite extends ItemWebsite {
  tahap: string;
  judul: string;
  deskripsi: string;
}

/** Jenis institusi yang dilayani, dihitung dari profil pelanggan B2B. */
export interface InstitusiWebsite extends ItemWebsite {
  nama: string;
  deskripsi: string;
  jumlahPelanggan?: number;
  contoh?: string;
}

/** Merek/prinsipal yang disalurkan, diambil dari data pemasok terverifikasi. */
export interface MerekWebsite extends ItemWebsite {
  nama: string;
  kategori: string;
  negara: string;
  keterangan: string;
  imageUrl?: string;
}

export interface StatistikWebsite extends ItemWebsite {
  nilai: string;
  label: string;
  keterangan: string;
}

/** Kegiatan ilmiah: simposium, pameran, workshop (sumber: KampanyeAlkes). */
export interface KegiatanWebsite extends ItemWebsite {
  judul: string;
  jenis: string;
  lokasi: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  deskripsi?: string;
  status: string;
}

/** Penawaran/promo produk — sumbernya skema harga & program rebate. */
export interface PromoWebsite extends ItemWebsite {
  judul: string;
  deskripsi: string;
  namaAlkes?: string;
  potongan?: string;
  periode?: string;
  badge?: string;
  tautan?: TautanWebsite;
}

/** Berita & sumber daya (artikel, brosur, sertifikat elektronik). */
export interface ArtikelWebsite extends ItemWebsite {
  judul: string;
  ringkasan: string;
  kategori: string;
  tanggal: string;
  imageUrl?: string;
  tautan?: TautanWebsite;
}

export interface TestimoniWebsite extends ItemWebsite {
  kutipan: string;
  penulis: string;
  jabatan: string;
  institusi: string;
}

export interface GaleriWebsite extends ItemWebsite {
  judul: string;
  keterangan?: string;
  imageUrl?: string;
}

export interface FaqWebsite extends ItemWebsite {
  pertanyaan: string;
  jawaban: string;
}

/** Kantor pusat, cabang, dan rayon distribusi (sumber: TeritorialPenjualan). */
export interface KantorWebsite extends ItemWebsite {
  nama: string;
  alamat: string;
  telepon?: string;
  email?: string;
  penanggungJawab?: string;
  provinsiDilayani?: string;
}

export interface KontakSitus {
  telepon: string;
  email: string;
  whatsapp?: string;
  pesanPembukaWA: string;
  jamOperasional: string;
  alamatKantor: string;
  tautanPeta?: string;
}

export interface SosialWebsite extends ItemWebsite {
  label: string;
  url: string;
}

export interface TautanFooter extends ItemWebsite {
  label: string;
  halaman?: HalamanWebsite;
  kategoriKey?: string;
}

export interface KolomFooterWebsite {
  id: string;
  judul: string;
  tautan: TautanFooter[];
}

export interface CapaianTentang {
  nilai: string;
  label: string;
}

/** Halaman/seksi "Tentang Kami" — profil perusahaan, portofolio, kepatuhan. */
export interface TentangSitus {
  isActive: boolean;
  kepala: KepalaSeksi;
  paragraf: string[];
  imageUrl?: string;
  capaian: CapaianTentang[];
}

/** Seksi konsultasi satu-kesatu ala blok "Konsultasikan Kebutuhan Anda". */
export interface KonsultasiSitus {
  isActive: boolean;
  kepala: KepalaSeksi;
  catatan: string;
  teksCta: string;
  tautan: TautanWebsite;
}

export interface RekeningBankWebsite {
  id: string;
  isActive: boolean;
  namaBank: string;
  nomorRekening: string;
  atasNama: string;
  catatan?: string;
}

export interface OpsiPengirimanWebsite {
  id: string;
  isActive: boolean;
  nama: string;
  estimasi: string;
  biayaIdr: number;
  keterangan?: string;
}

export interface KuponEcommerceWebsite {
  id: string;
  kode: string;
  nama: string;
  tipe: 'persen' | 'nominal';
  nilai: number;
  minBelanjaIdr?: number;
  maksDiskonIdr?: number;
  berlakuSampai?: string;
  isActive: boolean;
}

export interface PengaturanEcommerceWebsite {
  aktif: boolean;
  izinkanPengirimanManual: boolean;
  transferBankAktif: boolean;
  rekeningBank: RekeningBankWebsite[];
  qrisAktif: boolean;
  qrisMerchantNama: string;
  qrisImageUrl?: string;
  qrisCatatan?: string;
  opsiPengiriman: OpsiPengirimanWebsite[];
  pajakPersen?: number;
  kuponPromo?: KuponEcommerceWebsite[];
  catatanCheckout?: string;
}

export type MetodePembayaranEcommerce = 'transfer_bank' | 'qris';

export interface RiwayatPesananEcommerce {
  waktu: string;
  status: PesananEcommerceWebsite['status'];
  aktor: string;
  catatan?: string;
}

export interface InvoicePesananEcommerce {
  nomor: string;
  status: 'Belum Lunas' | 'Lunas' | 'Dibatalkan';
  diterbitkanPada: string;
  dibayarPada?: string;
}

export interface PesananEcommerceWebsite {
  id: string;
  nomorPesanan: string;
  requestId: string;
  customerId?: string;
  customerUsername?: string;
  status: 'Menunggu Pembayaran' | 'Menunggu Verifikasi Pembayaran' | 'Diproses' | 'Dikirim' | 'Selesai' | 'Dibatalkan';
  statusPembayaran?: 'Belum Dibayar' | 'Menunggu Verifikasi' | 'Terverifikasi' | 'Ditolak';
  metodePembayaran: MetodePembayaranEcommerce;
  rekeningTujuan?: {
    id: string;
    namaBank: string;
    nomorRekening: string;
    atasNama: string;
  };
  qrisMerchantNama?: string;
  referensiPembayaran?: string;
  pembayaranDikonfirmasiPada?: string;
  invoice?: InvoicePesananEcommerce;
  pengiriman: {
    tipe: 'preset' | 'manual';
    opsiId?: string;
    namaOpsi: string;
    estimasi?: string;
    biayaIdr: number;
    nomorResi?: string;
    catatan?: string;
  };
  pembeli: {
    nama: string;
    instansi?: string;
    telepon: string;
    email: string;
    alamat: string;
    kota: string;
    provinsi: string;
    kodePos?: string;
    catatan?: string;
  };
  items: Array<{
    productId: string;
    variantId: string;
    sku: string;
    nama: string;
    satuan: string;
    hargaIdr: number;
    quantity: number;
    lineTotalIdr: number;
  }>;
  subtotalIdr: number;
  kodeKupon?: string;
  diskonIdr?: number;
  pajakPersen?: number;
  pajakIdr?: number;
  biayaPengirimanIdr: number;
  totalIdr: number;
  catatanAdmin?: string;
  riwayat?: RiwayatPesananEcommerce[];
  createdAt: string;
  updatedAt: string;
}

/** Seluruh isi situs publik. Tidak ada teks hard-code di komponen renderer. */
export interface KonfigurasiSitus {
  /** true = konten tampil di situs publik; false = tahan (on hold) */
  isPublished: boolean;
  lastModifiedAt: number;
  lastModifiedBy?: string;
  lastPublishedAt?: number;
  identitas: IdentitasSitus;
  header: AksiHeaderWebsite;
  menu: ItemMenuWebsite[];
  hero: HeroSitus;
  slide: SeksiDaftar<SlideSitus>;
  kepercayaan: SeksiDaftar<LencanaKepercayaanWebsite>;
  solusi: SeksiDaftar<SolusiWebsite>;
  konsultasi: KonsultasiSitus;
  statistik: SeksiDaftar<StatistikWebsite>;
  produk: SeksiDaftar<ProdukWebsite>;
  merek: SeksiDaftar<MerekWebsite>;
  perjalanan: SeksiDaftar<LangkahPerjalananWebsite>;
  institusi: SeksiDaftar<InstitusiWebsite>;
  kegiatan: SeksiDaftar<KegiatanWebsite>;
  promo: SeksiDaftar<PromoWebsite>;
  artikel: SeksiDaftar<ArtikelWebsite>;
  galeri: SeksiDaftar<GaleriWebsite>;
  testimoni: SeksiDaftar<TestimoniWebsite>;
  faq: SeksiDaftar<FaqWebsite>;
  tentang: TentangSitus;
  kantor: SeksiDaftar<KantorWebsite>;
  kontak: KontakSitus;
  sosial: SeksiDaftar<SosialWebsite>;
  footerKolom: KolomFooterWebsite[];
  footerCatatan: string;
  /** Pengaturan visual: template, warna merek, font, urutan seksi Beranda (opsional;
   *  konfigurasi lama tanpa field ini dinormalkan ke default REMEDI Klasik). */
  tampilan?: TampilanSitus;
  /** Pengaturan penjualan langsung e-commerce (keranjang, pembayaran Transfer Bank/QRIS, pengiriman). */
  ecommerce?: PengaturanEcommerceWebsite;
}

/** Seluruh ID modul yang dapat diatur hak aksesnya di dalam aplikasi (termasuk overview & website). */
export type ModuleNavId = ModuleId | 'overview' | 'website';

export interface AksesEfektif {
  aksesPenuh: boolean;
  modulDiizinkan: ModuleNavId[];
  sumber: 'akses-penuh' | 'role';
}

// ==================== SERVER-SIDE RBAC TYPES ====================

export type PermissionAction =
  | 'view'
  | 'create'
  | 'update'
  | 'delete'
  | 'approve'
  | 'publish'
  | 'export';

export type RbacResourceId =
  | ModuleId
  | 'overview'
  | 'website'
  | 'gudang-penerimaan'
  | 'gudang-mutasi'
  | 'rbac-admin'
  | 'audit-trail';

export type RolePermissionMatrix = Partial<Record<RbacResourceId, PermissionAction[]>>;

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: RolePermissionMatrix;
  updatedAt: string;
}

export interface ServerUserPublic {
  id: string;
  username: string;
  fullName: string;
  email: string;
  employeeId?: string;
  roleId: string;
  roleName: string;
  department: string;
  isActive: boolean;
  isHiddenDeveloper?: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServerUserRecord {
  id: string;
  username: string;
  fullName: string;
  email: string;
  employeeId?: string;
  roleId: string;
  department: string;
  isActive: boolean;
  isHiddenDeveloper?: boolean;
  passwordHash: string;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServerSessionSummary {
  id: string;
  userId: string;
  username: string;
  fullName: string;
  roleId: string;
  roleName: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  expiresAt: string;
  isCurrent?: boolean;
}

export interface ServerAuditEntry {
  id: string;
  timestamp: string;
  actorUsername: string;
  actorRole: string;
  action: string;
  resource: string;
  targetId?: string;
  status: 'ALLOWED' | 'DENIED';
  ip: string;
  detail: string;
}

// ==================== MODUL DOKUMEN INTERNAL (CDAKB) ====================

export type KategoriDokumenInternal =
  | 'komersial_penawaran'
  | 'operasional_logistik'
  | 'pengadaan'
  | 'teknis_after_sales'
  | 'keuangan_umum'
  | 'mutu_qa';

export type JenisDokumenInternal =
  | 'quotation'
  | 'material_requisition'
  | 'surat_jalan'
  | 'bast'
  | 'kartu_stok'
  | 'pemantauan_suhu'
  | 'retur_recall'
  | 'purchase_requisition'
  | 'purchase_order'
  | 'purchase_order_umum'
  | 'evaluasi_supplier'
  | 'permintaan_demo'
  | 'ba_instalasi'
  | 'maintenance_kalibrasi'
  | 'cash_advance'
  | 'reimbursement'
  | 'form_hrd'
  | 'ncr'
  | 'capa';

export type StatusDokumenInternal =
  | 'Draft'
  | 'Submitted'
  | 'Reviewed'
  | 'Approved'
  | 'Rejected'
  | 'Closed';

export type TingkatPeranDokumen =
  | 'staff'
  | 'kepala_gudang'
  | 'pjt'
  | 'manager'
  | 'direktur';

export type TipeFieldDinamis =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'select_or_text'
  | 'boolean'
  | 'currency';

export interface DefinisiFieldDinamis {
  key: string;
  label: string;
  type: TipeFieldDinamis;
  required?: boolean;
  placeholder?: string;
  options?: string[];
  defaultValue?: string | number | boolean;
  fullWidth?: boolean;
  satuan?: string;
}

export interface SkemaPersetujuanTahap {
  urutan: number;
  labelTahap: string;
  peranWajib: TingkatPeranDokumen[];
  targetStatusSetelahAksi: 'Reviewed' | 'Approved';
}

export interface SkemaJenisDokumen {
  jenis: JenisDokumenInternal;
  kategori: KategoriDokumenInternal;
  nama: string;
  kodeNomor: string;
  kodeFormIso: string;
  versiForm: string;
  departemenDefault: string;
  deskripsi: string;
  wajibTraceabilityAlkes: boolean;
  tampilkanNilaiFinansial: boolean;
  labelPihakTerkait: string;
  fields: DefinisiFieldDinamis[];
  tahapPersetujuan: SkemaPersetujuanTahap[];
}

export interface ItemAlkesDokumenInternal {
  id: string;
  produkId?: string;
  namaProduk: string;
  tipeModel: string;
  nomorIzinEdar: string; // KEMENKES RI AKL / AKD
  nomorBatch: string; // Nomor Batch / Lot
  expiredDate: string; // YYYY-MM-DD atau '-'
  nomorSerial?: string;
  qty: number;
  satuan: string;
  hargaSatuan?: number;
  diskonPersen?: number;
  spesifikasi?: string;
  suhuPenyimpanan?: string;
  kondisiFisik?: string;
  catatan?: string;
}

export interface PihakTerkaitDokumen {
  namaPihak: string;
  instansi: string;
  jabatan: string;
  kontak: string;
  alamat: string;
}

export interface LangkahPersetujuanDokumen {
  urutan: number;
  labelTahap: string;
  peranWajib: TingkatPeranDokumen[];
  status: 'Menunggu' | 'Disetujui' | 'Ditolak';
  disetujuiOleh?: string;
  peranAktual?: UserRole;
  tingkatAktual?: TingkatPeranDokumen;
  waktu?: string;
  catatan?: string;
  hashTandaTangan?: string;
}

export interface RevisiDokumenInternal {
  revisiKe: number;
  waktu: string;
  oleh: string;
  peran: UserRole;
  aksi: 'Draft Dibuat' | 'Disimpan' | 'Diajukan' | 'Ditinjau' | 'Disetujui' | 'Ditolak' | 'Revisi Baru' | 'Ditutup';
  statusSebelum?: StatusDokumenInternal;
  statusSesudah: StatusDokumenInternal;
  catatan: string;
}

export interface TandaTanganDigitalDokumen {
  kodeVerifikasi: string;
  sha256Ringkas: string;
  qrPayload: string;
  ditandatanganiPada?: string;
  penandatanganUtama?: string;
  jabatanUtama?: string;
}

export interface DetailHargaPoUmum {
  id: string;
  detail: string;
  harga: number;
}

export interface DokumenInternal {
  id: string;
  nomorDokumen: string;
  kodeFormIso: string;
  versiForm: string;
  kategori: KategoriDokumenInternal;
  jenisDokumen: JenisDokumenInternal;
  judul: string;
  departemen: string;
  tanggalDokumen: string;
  tanggalBerlaku: string;
  status: StatusDokumenInternal;
  revisiKe: number;
  prioritas: 'Normal' | 'Prioritas' | 'Kritis CDAKB';
  referensiDokumen?: string;
  ringkasan: string;
  pihakTerkait: PihakTerkaitDokumen;
  dataDinamis: Record<string, string | number | boolean>;
  detailHargaPoUmum?: DetailHargaPoUmum[];
  items: ItemAlkesDokumenInternal[];
  alurPersetujuan: LangkahPersetujuanDokumen[];
  riwayatRevisi: RevisiDokumenInternal[];
  tandaTanganDigital: TandaTanganDigitalDokumen;
  dibuatOleh: string;
  dibuatPeran: UserRole;
  dibuatPada: string;
  diperbaruiOleh: string;
  diperbaruiPada: string;
}

export interface IdentitasKopDokumenInternal {
  tampilkanLogo: boolean;
  logoUrl?: string;
  namaPerusahaan: string;
  tagline: string;
  tampilkanLegalitas: boolean;
  nomorLegalitas: string;
  tampilkanNpwp: boolean;
  npwp: string;
  alamat: string;
  telepon: string;
  email: string;
  website: string;
  kotaTandaTangan: string;
  warnaAksen: string;
}

