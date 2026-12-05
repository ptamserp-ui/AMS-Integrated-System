> **Status 5 Desember 2026:** §4 merupakan inventaris teknologi berdasarkan kode dan konfigurasi saat ini. Struktur modul §1–2, skema relasional §3, serta alur otomatis §5–6 tetap rancangan historis, bukan bukti implementasi atau integrasi live. PostgreSQL tersedia sebagai adapter opt-in untuk koleksi sync, bukan database utama seluruh aplikasi. Kondisi dan bukti lingkungan: [README](../README.md), [panduan Linux](./panduan-deploy-vps.md) dan [evaluasi staging](./evaluasi-staging.md).

# AMS INTEGRATED SYSTEM - ENTERPRISE SYSTEM BLUEPRINT
**Versi:** v1.6.0 — 2026-12-05<br>
**Klasifikasi:** Enterprise Architecture & Domain-Driven Design Specification (**MANDATORY FORMAT GOVERNANCE**)  
**Standar Kepatuhan:** CDAKB, CPAKB, SDAK, ISO 13485, Kemenkes RI, ALCOA+ Data Integrity  
**Aturan Perubahan (Mandatory Governance Rule):** Format struktur blueprint ini bersifat **tetap, baku, dan wajib (Mandatory)**. Setiap pengembangan, pembaruan, atau penambahan fitur pada aplikasi **hanya diperbolehkan melengkapi, memperkaya, atau memperinci isi dan detail tiap modul**, serta **dilarang keras mengubah format, struktur section, atau hierarki blueprint yang telah ditetapkan**.

---

## 1. STRUKTUR UTAMA APLIKASI (MENU & MODUL)

AMS Integrated System dirancang sebagai **Modular Monolith Enterprise ERP** khusus untuk perusahaan distributor dan manufaktur Alat Kesehatan di Indonesia (PT Anugrahmitra Selaras / REMEDI). Seluruh menu dikelompokkan ke dalam 5 domain utama:

```mermaid
graph TD
    Root[AMS Integrated System REMEDI] --> Overview[1. Executive Overview / Dashboard]
    Root --> Web[2. Situs Web Publik & CMS]
    Root --> Reg[3. Regulatory & Quality Compliance]
    Root --> Ops[4. Operations & Technical WMS]
    Root --> Com[5. Commercial, Sales & PMS]
    Root --> Sup[6. Supporting (HR, F&A, IT)]

    %% Regulatory & Quality
    Reg --> RA[RA & PJT Management]
    Reg --> QA[Quality Assurance & CAPA]
    Reg --> QC[Quality Control & Inspeksi]

    %% Operations
    Ops --> WMS[WMS & Logistik CDAKB - 12 Tab]
    Ops --> Svc[Layanan Teknis & Kalibrasi]
    Ops --> Prod[Manufaktur CPAKB & BMR]
    Ops --> Proc[Procurement & Purchasing PO]

    %% Commercial
    Com --> Sales[Sales, SFA & e-Katalog LKPP]
    Com --> PMS[PMS, Vigilance & Recall]

    %% Supporting
    Sup --> HR[HRD & Pelatihan PJT]
    Sup --> FA[Finance & Accounting Ledger]
    Sup --> IT[IT & Traceability Hub]
```

---

## 2. DETAIL INVENTARIS MODUL DAN MENU

### A. Executive Overview & Website
1. **Executive Overview (`overview`):**
   - Ringkasan agregat dari data server untuk Manajemen dengan izin `overview:view` dan Developer tersembunyi; tidak menampilkan identitas atau gaji.
   - Periode tanggal inklusif untuk jenis rekaman bertanggal yang didukung, serta kondisi terkini terpisah untuk snapshot Website, Product Catalog dan baris stok. Angka bukan seluruh aktivitas tiap modul atau bukti transaksi selesai.
   - Perubahan sync memicu permintaan ulang melalui WebSocket; pemeriksaan berkala setiap 15 detik adalah cadangan. Data offline yang belum tersinkron tidak termasuk. Sumber yang belum tersedia tidak dianggap nol.
   - Shortcut cetak lama di Overview dihapus karena membuka format dokumen regulasi, bukan ringkasan direksi; akses ketelusuran tetap tersedia melalui navigasi berizin.
2. **Situs Web Publik & Portal Remedi (`website`):**
   - Manajemen konten publik perusahaan, katalog alkes, pengumuman regulasi, dan draf publikasi situs web.

### B. Regulatory & Quality Management
3. **Regulatory Affairs / PJT (`ra-pjt`):**
   - Manajemen Nomor Izin Edar (NIE) Kemenkes RI.
   - Sertifikat CDAKB, PJT (Penanggung Jawab Teknis), dan Dokumen Regulasi Eksternal.
4. **Quality Assurance / CAPA (`qa-mutu`):**
   - Pengendalian dokumen mutu perusahaan (SOP, Manual Mutu).
   - Tindakan Perbaikan dan Pencegahan (CAPA).
   - Pengendalian kalibrasi alat ukur dan audit internal.
5. **Quality Control / Inspeksi (`qc-inspeksi`):**
   - Inspeksi penerimaan barang dari prinsipal/pemasok.
   - Pengujian mutu per *Batch/Lot*.
   - Rilis hasil inspeksi (*Released*) atau penolakan (*Quarantine*).

### C. Operations & Technical (WMS, Service, Production, Procurement)
6. **WMS & Logistik CDAKB (`gudang-logistik`) — 11 Tab Aktif (nomor historis dipertahankan):**
   - *Tab 1: Dasbor Audit & KPI — diarsipkan, tidak dimuat aplikasi; tujuan lama diarahkan ke Struktur Gudang & Bin.*
   - *Tab 2: Struktur Gudang & Bin*
   - *Tab 3: Stok FEFO & Dual-Track*
   - *Tab 4: Rantai Dingin (Cold Chain Monitoring 2°C–8°C)*
   - *Tab 5: Pengendalian Hama & Sanitasi*
   - *Tab 6: Penerimaan Inbound & Label Barcode/QR*
   - *Tab 7: Pengiriman Outbound & Surat Jalan CDAKB*
   - *Tab 8: Opname & Cycle Count*
   - *Tab 9: Optimasi Stok & Reorder Point*
   - *Tab 10: Scanner RFID / Barcode*
   - *Tab 11: Karantina & Recall Management*
   - *Tab 12: Kemenkes RI — diarsipkan; tujuan lama diarahkan ke Struktur Gudang & Bin. Tidak ada antrean otomatis LKPP/SATUSEHAT dari pengiriman atau recall, maupun penandaan POD menunggu e-Report.*
   - *Tab 13: Master Data ERP*
7. **Layanan Teknis & Kalibrasi (`teknisi-service`):**
   - Manajemen garansi instalasi alat elektromedik (Track B).
   - Penjadwalan kalibrasi berkala dan riwayat perbaikan teknisi.
8. **Manufaktur CPAKB (`produksi-cpakb`):**
   - *Batch Manufacturing Record* (BMR).
   - Perakitan perangkat medis dan pencatatan parameter proses produksi.
9. **Procurement & Purchasing (`purchasing-procurement`):**
   - Purchase Order Alkes ke prinsipal internasional/lokal.
   - Evaluasi pemasok resmi dan kalkulasi *Landed Cost* impor.

### D. Commercial, Sales & Post-Market Surveillance
10. **Sales & Marketing / SDAK (`sales-marketing`):**
    - Manajemen Pelanggan B2B / Fasyankes.
    - Analitik Sales & SFA (Sales Force Automation).
    - Tender LPSE, e-Katalog LKPP, Sales Order, Skema Harga, dan konfigurasi Promosi FOC / Sales Kit.
11. **Post-Market Surveillance & Vigilance (`pms-vigilance`):**
    - Pelaporan KTD (Kejadian Tidak Diharapkan).
    - Penarikan Produk (*Product Recall*) dan integrasi instan ke Karantina Gudang (Tab 11 WMS).

### E. Supporting System (HRD, Finance & Accounting, IT)
12. **HRD & Pelatihan PJT (`hrd-pelatihan`):**
    - Manajemen data karyawan, kualifikasi PJT, SKP pelatihan, struktur grading jabatan, absensi, dan penggajian.
13. **Finance & Accounting (`finance-akuntansi`) — Enterprise Ledger:**
    - *Double-Entry General Ledger* (`journal_entries`, `journal_items`).
    - *Chart of Accounts* (CoA) dengan segmentasi *cost center*.
    - Automasi *Inventory Write-off* untuk batch karantina/expired (CDAKB).
    - Draf beban promosi FOC (akun 5240) terhadap persediaan, dihitung dari valuasi `ASLI` batch yang benar-benar dialokasikan; memerlukan peninjauan dan posting Finance.
    - Kalkulator *Landed Cost* Impor (Bea Masuk, PPN, PPh 22).
    - Laporan Laba Rugi Komparatif & Analisis Segmen Bisnis.
14. **IT & Traceability Hub (`it-traceability`):**
    - Hub integrasi sistem, pencatatan *Log Audit Trail* (ALCOA+ / SHA-256 immutable logs), dan manajemen API Gateway.

---

## 3. DESAIN DATABASE (SKEMA & RELASI ENTERPRISE)

```mermaid
erDiagram
    accounts ||--o{ journal_items : dicatat_pada
    inventory_batches ||--o{ journal_items : menempel_pada
    journal_entries ||--o{ journal_items : memiliki
    Gudang ||--o{ BinPenyimpanan : berisi
    BinPenyimpanan ||--o{ StokGudang : menyimpan
    StokGudang ||--o{ JejakPergerakan : mencatat
    PurchaseOrderAlkes ||--o{ PenerimaanInbound : menghasilkan
    PenerimaanInbound ||--o{ InspeksiQC : divalidasi
    SalesOrder ||--o{ SuratJalan : memicu_pengiriman

    accounts {
        int account_id PK
        string account_code
        string account_name
        string account_type
    }
    inventory_batches {
        int batch_id PK
        string batch_number
        date expiry_date
        bool is_quarantined
    }
    journal_entries {
        bigint journal_id PK
        string transaction_number
        date transaction_date
    }
    journal_items {
        bigint item_id PK
        bigint journal_id FK
        int account_id FK
        numeric debit
        numeric credit
    }
```

---

## 4. STACK TEKNOLOGI TIAP MODUL

Inventaris berikut merujuk kode repository, bukan jaminan semua fitur telah diuji di VPS. Versi adalah rentang dependensi pada [package.json](../package.json), bukan versi pasti setiap instalasi:

- **Bersama:** React 19, TypeScript, Vite 8, Tailwind CSS 4 dan Lucide React; modul dimuat dengan React lazy/Suspense. Backend memakai Node.js (minimum 22; target VPS Node 24), Express 4, WebSocket `ws`, dan build server esbuild. Vite PWA/Workbox menyediakan service worker dan manifest.
- **Data dan identitas:** [manajer data klien](../src/services/pocketbase.ts) menggunakan cache `localStorage`, antrean offline, HTTP dan WebSocket Express; nama file tersebut tidak berarti semua modul memakai PocketBase. Default koleksi sync server adalah file di `AMS_DATA_DIR`; Firebase Authentication/Firestore dan Firebase Admin dipakai sesuai konfigurasi. Akun ERP dan RBAC memiliki store server tersendiri. Backup harus mencakup sumber server, Firebase, media dan data offline yang relevan.
- **Alternatif, bukan default:** adapter PostgreSQL `AMS_SYNC_STORE=postgres` hanya untuk koleksi sync dan bersifat opt-in; RBAC, portal dan store lain tidak otomatis ikut migrasi. PocketBase SDK dan konfigurasi legacy masih ada sebagai opsi, bukan backend utama setiap modul. Lihat [batas runtime PostgreSQL](./panduan-deploy-vps.md#runtime-sync-postgresql-opt-in).
- **Migrasi yang diminta, belum diterapkan:** staging direncanakan memakai database PostgreSQL baru dengan skema terpisah untuk akun, Product Catalog dan CMS, sementara Firebase Authentication dan Firestore existing tetap dipakai. Adapter saat ini belum menyediakan penyimpanan aktif terpisah untuk ketiga domain atau migrasi media/RBAC. Pengguna meminta tanpa backup; risiko kehilangan data dan tidak tersedianya pemulihan tetap ada. Jendela maintenance dan rekonsiliasi diperlukan sebelum cutover; rincian status ada di [evaluasi staging](./evaluasi-staging.md).
- **Fondasi impor lokal:** [skema domain](../server/postgres/migrations/009_preserved_domains.sql) dan [importer](../scripts/import-preserved-postgres.ts) mengimpor salinan akun, katalog, entri CMS dan media ke target staging kosong setelah writer dihentikan. Importer tidak mengubah sumber, tidak menghapus dummy, tidak memindahkan secret sesi atau Firebase, dan tidak mengaktifkan runtime PostgreSQL untuk domain tersebut. Snapshot akun dan portal masih dapat memuat audit atau data operasional. Hanya diuji menggunakan data sintetis dan PGlite; jangan menjalankannya pada VPS sebelum validasi PostgreSQL nyata, rekonsiliasi sumber dan persiapan cutover.
- **Pembersihan data non-inti (Clean-Slate):** [CLI pembersihan](../scripts/purge-non-preserved-data.ts) dan endpoint `POST /api/sync/purge-non-preserved` menghapus seluruh koleksi operasional, arsip Finance, dokumen internal, serta riwayat audit sambil mempertahankan Akun (`rbac-db.json` & `customer-portal-db.json`), `product_catalog` (`catalog_settings_v1`), dan seluruh data CMS Website (`website_*` serta media). Penanda `cleanSlateEpoch` disebarkan ke seluruh peran terautentikasi dan pengaturan publik agar cache browser tidak menanam ulang benih bawaan.
- **Status UI:** navigasi dan route mengikuti [Navbar](../src/components/layout/Navbar.tsx), [App](../src/App.tsx) dan [aturan arsip](../src/utils/hakAkses.ts). Akses modul tetap mengikuti RBAC. Product Catalog berada di Operations; Commercial sebagai menu, RA/PJT, QA, PMS dan Finance diarsipkan; data bersama tertentu tetap dipakai modul aktif.

| No | Modul & Kode | Frontend Stack & UI Components | Backend & Data Layer | Engine / Algoritma Khusus |
|:---|:---|:---|:---|:---|
| 1 | **Executive Overview** (`overview`) | React, filter tanggal, grafik rekaman dan kartu kondisi terkini | Endpoint agregat Express membaca store sync server; invalidasi WebSocket dan polling cadangan | Menghitung jenis rekaman yang dijelaskan pada UI, bukan semua aktivitas; seed yang dikenali dikecualikan dari koleksi operasional |
| 2 | **Situs Web & CMS** (`website`) | React, editor seksi/konten, preview dan situs publik `/web` | Express, snapshot/draf website, media dan Firebase sesuai konfigurasi | Rendering seksi, publikasi server dan antrean RFQ; lihat [blueprint CMS](./blueprint-website-cms.md) |
| 3 | **Regulatory Affairs / PJT** (`ra-pjt`) — arsip | Layar modul tidak aktif | Data izin edar dan sertifikat bersama masih digunakan berdasarkan izin | Validasi dan referensi NIE pada modul aktif; tidak menyiratkan layar RA aktif |
| 4 | **Quality Assurance / CAPA** (`qa-mutu`) — arsip | Layar modul tidak aktif | Data mutu bersama dipertahankan untuk akses yang berwenang | Tidak menyiratkan workflow QA aktif dari menu |
| 5 | **Quality Control / Inspeksi** (`qc-inspeksi`) | React, form inspeksi dan laporan audit | Manajer data klien dan koleksi sync Express | Validasi isian dan keputusan inspeksi; penyimpanan dan audit inspeksi masih berbasis klien |
| 6 | **Gudang & Logistik** (`gudang-logistik`) | React, 11 tab lazy aktif, form, tabel dan UI scan/RFID; Dasbor & Kesiapan Audit serta Kemenkes RI diarsipkan | Koleksi sync Express, cache/antrean klien; PO dari API server | FEFO sadar kunci, bin/put-away, ROP dan hash pergerakan; pemicu otomatis LKPP/SATUSEHAT/e-Report diputus. Pencocokan inbound belum transaksi server atomik |
| 7 | **Layanan Teknis** (`teknisi-service`) | React, tabel dan form layanan | Manajer data klien dan koleksi `layanan_teknis` | Pencatatan layanan, garansi dan jadwal kalibrasi |
| 8 | **Manufaktur** (`produksi-cpakb`) | React, form dan tabel produksi | Manajer data klien dan koleksi `bets_produksi` | Pencatatan BMR dan perhitungan produksi; belum menyiratkan transaksi produksi otoritatif |
| 9 | **Purchasing** (`purchasing-procurement`) | React, form pemasok dan pengajuan PO bersama | Koleksi `pemasok`; endpoint Express khusus `/api/purchase-orders` dan perubahan status | Validasi pemasok, idempotensi pengajuan, versi koleksi dan status berizin; pengajuan juga dari Sales dan Gudang |
| 9a | **Product Catalog** (`product-catalog`) | React, pengelolaan master produk dan varian SKU di Operations | Koleksi `product_catalog`, antrean sync dan integrasi snapshot Website | Perubahan master yang diterima server dapat menyelaraskan produk terbit; harga jual diverifikasi di CMS |
| 10 | **Sales & Marketing** (`sales-marketing`) | React, submodul lazy untuk CRM, SFA, analitik, order, tender dan kampanye | Koleksi sync Express, API PO, data katalog/stok bersama | Forecasting dan alokasi FEFO; UI newsletter memodelkan listmonk, bukan bukti koneksi instance atau pengiriman email |
| 11 | **Post-Market Surveillance** (`pms-vigilance`) — arsip | Layar modul tidak aktif | Data laporan dan recall bersama dipertahankan | Fungsi karantina/recall Gudang tetap ada; alur otomatis PMS tidak dibuktikan aktif |
| 12 | **HRD & GA** (`hrd-pelatihan`) | React, submodul lazy HR, absensi, payroll, rekrutmen, pembelajaran, kinerja dan HSE | Koleksi HRIS pada manajer data klien dan Express sync dengan pembatasan akses | Perhitungan payroll, absensi dan pelatihan; sinkronisasi offline tetap memerlukan rekonsiliasi |
| 13 | **Finance & Accounting** (`finance-akuntansi`) — arsip | Layar dan navigasi dinonaktifkan | Data Finance legacy dipertahankan; penulisan/purge dibatasi server | Ledger bukan workflow aktif; lihat [manifest arsip](../archive/finance-accounting/README.md) |
| 14 | **IT & Traceability** (`it-traceability`) | React, manajemen RBAC, audit dan grafik traffic | Express RBAC/sync; `node:sqlite` untuk agregat traffic di `AMS_DATA_DIR` | Verifikasi rantai hash pergerakan dan byte socket HTTP/WebSocket per menit, retensi 90 hari; bukan pemantauan Firebase langsung atau bukti seluruh audit immutable |
| 15 | **Internal Document** (`dokumen-internal`) | React, editor dokumen dan quotation | Koleksi dokumen/quotation pada Express sync; media server | Pembuatan PDF menggunakan `jspdf` dan QR menggunakan `qrcode` |
| 16 | **AMS Mobile** (`/mobile`) | React, PWA/Workbox, antarmuka karyawan responsif | Sesi ERP, data HRIS dan antrean klien bersama | Absensi/cuti sesuai fitur yang tersedia; fitur lain tidak otomatis aktif karena PWA terpasang |
| 17 | **Customer Portal** (`/akun`) | React, portal pelanggan terpisah dari ERP | API `/api/customer`, store customer server terpisah dan Firebase Authentication | Katalog dan permintaan sesuai tahapan serta flag portal; pengujian dan fitur belum selesai dirinci di [rencana portal](./customer-portal.md) |

Integrasi LKPP, SATUSEHAT, perangkat fisik, pembayaran dan layanan eksternal tidak dianggap live hanya karena UI, model data atau pratinjau payload tersedia. Status deployment dan UAT harus dibuktikan terpisah.

---

## 5. KONEKSI & ARSITEKTUR LINTAS MODUL (PARENT-CHILD SYSTEM)

Alur berikut menggambarkan integrasi yang tersedia di kode, bukan jaminan transaksi atomik, pemisahan tugas atau keberhasilan UAT:

1. **Sales/Gudang → Purchasing → inbound:** pengajuan PO memakai API server dan mewajibkan SKU serta jumlah; sesi yang memiliki akses katalog dapat memilih produk dari katalog tersimpan, sementara harga dan jumlah tetap diinput terpisah. Produk dari daftar harga ditampilkan tetapi kode referensi sementara bukan SKU transaksi dan harus diganti dengan SKU yang sesuai. Jika katalog belum tersimpan, pembacaan katalog kosong dan tidak otomatis menambahkan referensi daftar harga; perubahan ini tidak menghapus produk yang sudah tersimpan. SKU manual masih diizinkan dan belum divalidasi terhadap katalog oleh server. PO yang disetujui dapat dipilih pada form penerimaan. Server memvalidasi penerimaan parsial terhadap sisa PO pada penulisan sync dengan versi koleksi, tidak mengurangi sisa untuk jumlah ditolak, dan menolak kelebihan. PO lama tanpa jumlah/SKU atau riwayat yang tidak konsisten memerlukan rekonsiliasi; draf offline belum diterima server sampai sinkronisasi berhasil.
2. **Inbound → stok/QC:** penerimaan baru dimulai dalam karantina dan belum diuji; server membatasi perubahan keputusan QC kepada QC Officer atau Developer tersembunyi dan memeriksa laporan serta uji fungsi sebelum released. Penjaga klien menahan posting jika offline, identitas sync belum siap, penerimaan masih dalam antrean, pencocokan PO belum selesai, atau uji fungsi yang diperlukan belum lulus untuk status released. Posting stok dan jejak masih beberapa penulisan klien, bukan transaksi server atomik atau perlindungan seluruh jalur mutasi stok.
3. **Gudang → Sales:** Sales menggunakan data stok bersama dan logika alokasi FEFO. Ini belum membuktikan reservasi stok atomik lintas seluruh penulis.
4. **Product Catalog → Website:** master produk memakai koleksi sync; perubahan yang diterima server dapat menyelaraskan snapshot Website yang telah terbit. Penyuntingan bersamaan dan UAT staging masih perlu diuji.
5. **Recall, Finance dan audit:** data recall bersama masih dipakai Gudang, tetapi layar PMS diarsipkan. Finance diarsipkan dan bukan alur ledger aktif. IT menyediakan audit dan verifikasi rantai hash pergerakan Gudang; ini bukan bukti bahwa setiap mutasi seluruh modul tercatat secara immutable.

Temuan dan batas verifikasi terbaru dicatat di [evaluasi staging](./evaluasi-staging.md).

---

## 6. INTEGRASI API PIHAK KETIGA & REGULASI

Kemenkes/SATUSEHAT, LKPP/LPSE, SIMRS/HIS, e-Faktur dan banking merupakan kebutuhan atau rancangan integrasi; payload pratinjau dan UI tidak membuktikan koneksi, pertukaran data atau transaksi live. Verifikasi setiap penyedia dan lingkungan secara terpisah sebelum penggunaan operasional.

---

## 7. CHANGELOG & VERSIONING

| Versi | Tanggal | Deskripsi Perubahan |
|:--- |:--- |:--- |
| **v1.0.0** | 2026-11-05 | Inisialisasi System Blueprint komprehensif, arsitektur Modular Monolith, Dual-Track WMS ERD, alur FEFO & QC. |
| **v1.1.0** | 2026-11-05 | Pembaruan total modul **Finance & Accounting (F&A)** REMEDI: Double-Entry Ledger, CoA, CDAKB Write-off, Landed Cost Engine. |
| **v1.2.0** | 2026-11-05 | **Rangkuman Menyeluruh Seluruh Modul & Menu:** Pengecekan dan dokumentasi komprehensif 14 modul utama (Executive Overview, Website, RA, QA, QC, WMS 12 Tab, Service, Produksi, Procurement, Sales, PMS, HRD, F&A, IT). |
| **v1.3.0** | 2026-11-05 | **Penambahan Stack Teknologi Per Modul:** Melengkapi `system-blueprint.md` dengan matriks stack teknologi frontend, backend/data layer, serta engine/algoritma khusus untuk ke-14 modul enterprise. |
| **v1.4.0** | 2026-11-05 | **Mandatory Format Governance:** Menetapkan struktur dan format blueprint ini sebagai standar baku (mandatory). Setiap pembaruan atau penambahan fitur di masa depan wajib mempertahankan format ini dan hanya diperbolehkan melengkapi isi/detail tiap modul. |
| **v1.5.0** | 2026-11-05 | **Parent-Child Blueprint Integration:** Menambahkan dokumentasi hubungan koneksi lintas modul (*Parent-Child System*) serta melengkapi seluruh cetak biru child (`/docs/blueprint-*.md`) dengan stack teknologi dan alur data terintegrasi. |
| **v1.6.0** | 2026-12-05 | Memperbarui inventaris stack §4 berdasarkan kode dan konfigurasi, termasuk status arsip, Purchasing, Internal Document, AMS Mobile, Customer Portal serta batas integrasi dan penyimpanan. |

---
*Blueprint ini bersifat dinamis dan mencakup seluruh ekosistem fungsional AMS Integrated System REMEDI. Coded by Langgo Bramandityo*
