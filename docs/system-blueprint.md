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
   - Dashboard eksekutif CDAKB & ISO 13485.
   - Indikator Kinerja Utama (KPI), status kepatuhan NIE, ambang stok, dan akses cepat ke modul utama.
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
6. **WMS & Logistik CDAKB (`gudang-logistik`) — 12 Tab Spesifik:**
   - *Tab 1: Dasbor Audit & KPI*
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
   - *Tab 12: Gerbang Pemerintah (Sinkronisasi LKPP & SATUSEHAT)*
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
- **Status UI:** navigasi dan route mengikuti [Navbar](../src/components/layout/Navbar.tsx), [App](../src/App.tsx) dan [aturan arsip](../src/utils/hakAkses.ts). Akses modul tetap mengikuti RBAC. Product Catalog berada di Operations; Commercial sebagai menu, RA/PJT, QA, PMS dan Finance diarsipkan; data bersama tertentu tetap dipakai modul aktif.

| No | Modul & Kode | Frontend Stack & UI Components | Backend & Data Layer | Engine / Algoritma Khusus |
|:---|:---|:---|:---|:---|
| 1 | **Executive Overview** (`overview`) | React, kartu KPI dan grafik | Membaca data bersama melalui manajer data klien | Agregasi indikator; label koneksi eksternal dan sensor pada UI bukan bukti integrasi live |
| 2 | **Situs Web & CMS** (`website`) | React, editor seksi/konten, preview dan situs publik `/web` | Express, snapshot/draf website, media dan Firebase sesuai konfigurasi | Rendering seksi, publikasi server dan antrean RFQ; lihat [blueprint CMS](./blueprint-website-cms.md) |
| 3 | **Regulatory Affairs / PJT** (`ra-pjt`) — arsip | Layar modul tidak aktif | Data izin edar dan sertifikat bersama masih digunakan berdasarkan izin | Validasi dan referensi NIE pada modul aktif; tidak menyiratkan layar RA aktif |
| 4 | **Quality Assurance / CAPA** (`qa-mutu`) — arsip | Layar modul tidak aktif | Data mutu bersama dipertahankan untuk akses yang berwenang | Tidak menyiratkan workflow QA aktif dari menu |
| 5 | **Quality Control / Inspeksi** (`qc-inspeksi`) | React, form inspeksi dan laporan audit | Manajer data klien dan koleksi sync Express | Validasi isian dan keputusan inspeksi; penyimpanan dan audit inspeksi masih berbasis klien |
| 6 | **Gudang & Logistik** (`gudang-logistik`) | React, 13 tab lazy, form, tabel dan UI scan/RFID | Koleksi sync Express, cache/antrean klien; PO dari API server | FEFO sadar kunci, bin/put-away, ROP dan hash pergerakan; payload LKPP/SATUSEHAT masih pratinjau. Pencocokan inbound belum transaksi server atomik |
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

Parent System Blueprint (`system-blueprint.md`) mengoordinasikan 14 modul child spesifik. Setiap modul child memiliki dokumen cetak biru tersendiri di `/docs/blueprint-*.md` yang terhubung secara fungsional melalui alur data (*data pipeline*) berikut:

```mermaid
graph TD
    Parent[System Blueprint - Root Parent] --> Reg[Regulatory & Quality Compliance]
    Parent --> Ops[Operations & Technical WMS]
    Parent --> Com[Commercial, Sales & PMS]
    Parent --> Sup[Supporting (HR, Finance, IT)]

    %% Data Flow Connections
    Proc[Procurement] -->|PO Approved| Inbound[WMS Inbound Tab 6]
    Inbound -->|Inspection Pass| QC[Quality Control]
    QC -->|Released| Stock[WMS FEFO Stock Tab 3]
    Stock -->|Allocation| Sales[Sales Order / e-Katalog]
    Sales -->|Delivery DO| Finance[Finance & Accounting Ledger]
    PMS[PMS Vigilance] -->|Recall Trigger| Quarantine[WMS Quarantine Tab 11]
    AllModules[All 14 Modules] -->|Audit Trail Logs| IT[IT Traceability SHA-256 Hub]
```

1. **Procurement ke WMS Inbound:** PO yang disetujui di modul *Procurement* mengalir langsung ke antrean penerimaan *WMS Inbound* (Tab 6).
2. **WMS Inbound ke Quality Control (QC):** Barang datang wajib diuji oleh *QC* sebelum dapat dirilis (`RELEASED`) ke stok utama *WMS FEFO* (Tab 3).
3. **WMS FEFO ke Sales & Marketing:** Pesanan penjualan (*Sales Order*) di modul *Sales* memicu mesin alokasi FEFO sadar-kunci di gudang.
4. **Sales & Procurement ke Finance & Accounting:** Pengiriman menghasilkan transaksi faktur/piutang; draf jurnal HPP dan beban FOC disusun melalui alur Finance dan harus ditinjau sebelum posting. Untuk FOC, biaya ditolak bila valuasi batch bukan `ASLI` atau tidak lengkap.
5. **PMS Vigilance ke WMS Karantina:** Instruksi penarikan produk (*Recall*) di modul *PMS* secara instan mengunci batch terkait di *WMS Karantina* (Tab 11).
6. **Seluruh Modul ke IT Traceability Hub:** Setiap mutasi data di ke-14 modul child merekam log aktivitas terenkripsi SHA-256 (ALCOA+) di *IT Traceability Hub*.

---

## 6. INTEGRASI API PIHAK KETIGA & REGULASI

1. **Kemenkes RI / SATUSEHAT FHIR:** Pertukaran data perangkat medis, *SupplyDelivery*, dan vaksin/imunisasi.
2. **e-Katalog LKPP & LPSE:** Integrasi status pengadaan alat kesehatan pemerintah.
3. **SIMRS / HIS (Hospital Information System):** Interoperabilitas stok fasyankes dan pesanan alkes.
4. **e-Faktur DJP / Banking API:** Penerbitan Faktur Pajak PPN 11% dan rekonsiliasi piutang.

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
