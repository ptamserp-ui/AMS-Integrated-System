# Rancangan e-commerce AMS

## Status dan batas

Rancangan Phase 1 berdasarkan audit statis lokal 5 Desember 2026. Tidak membuktikan transaksi, integrasi provider, UAT, deployment atau kesiapan produksi. Implementasi harus menjaga website, CMS dan alur B2B permintaan penawaran yang sudah ada.

**Progres Phase 2 dan 3, pemeriksaan lokal awal:** snapshot terbit CMS diproyeksikan secara opt-in ke PostgreSQL melalui API katalog; harga jual numerik IDR yang diverifikasi di CMS tersedia untuk varian, filter dan sorting. Katalog RFQ tetap tersedia bila proyeksi dinonaktifkan. Keranjang guest terpisah dari RFQ menyimpan pilihan di perangkat dan memperoleh subtotal melalui validasi server. Kedua fase masih parsial: integrasi akun, sinkronisasi lintas perangkat/tab, promo, diskon, ongkir, checkout dan SEO produk belum selesai. Pada saat pemeriksaan lokal awal, migrasi dan deployment VPS belum dilakukan.

**Staging Linux, 5 Desember 2026:** operator membuat database PostgreSQL khusus proyeksi katalog, menerapkan migrasi 008 dan mengaktifkan proyeksi pada service `ams`. Pemeriksaan publik menunjukkan 114 produk pada versi snapshot 146 dan quote keranjang kosong berhasil; belum ada opsi dengan harga jual terverifikasi sehingga penambahan produk dan quote berisi item belum dapat diuji. PostgreSQL ini hanya proyeksi katalog, bukan migrasi koleksi sync, reservasi stok atau checkout. Rincian bukti dan pekerjaan terbuka ada di [evaluasi staging](./evaluasi-staging.md).

**Progres Phase 4 dan 5, lokal:** CMS dapat menyimpan berat kemasan per unit dalam gram dan menandainya terverifikasi untuk SKU yang bersangkutan. Detail katalog menampilkan hanya berat terverifikasi dari varian yang dipilih. Ini baru data produk, bukan perhitungan berat paket akhir, ongkir, checkout, pesanan atau pembayaran. Adapter, form checkout, reservasi atomik, QRIS/VA, webhook, verifikasi pembayaran dan kedaluwarsa transaksi masih belum diimplementasikan.

### Konfigurasi proyeksi dan batas keranjang

- Secara default `AMS_COMMERCE_POSTGRES_URL` tidak diisi dan proyeksi toko nonaktif. Jika opt-in, koneksi database hanya disediakan melalui environment server yang terlindungi, bukan frontend, Git, argumen shell atau chat. Ini terpisah dari `AMS_POSTGRES_URL` untuk sync runtime.
- Sebelum aktivasi, operator harus memverifikasi target dan backup, meninjau serta menjalankan [migrasi 008](../server/postgres/migrations/008_commerce_catalog_projection.sql) sebagai role migrasi di database yang disetujui. Migrasi tidak otomatis dan schema harus belum ada; uji hak minimum role runtime serta koneksi pada PostgreSQL sebenarnya terlebih dahulu. Jangan memakai superuser untuk aplikasi.
- Proyeksi mengambil `website_published` dan versinya, menolak snapshot lama atau isi berbeda pada versi yang sama. Setelah restore atau penggantian sumber sync, konflik versi harus diselidiki dan direkonsiliasi dari backup; jangan menghapus schema atau menaikkan versi secara spekulatif. Kegagalan proyeksi ditampilkan sebagai kesalahan, sementara katalog RFQ tetap tersedia.
- Harga jual diisi dan diverifikasi terpisah dari teks harga referensi; perubahan SKU menghapus harga yang sebelumnya terkait. Produk/varian tanpa harga valid tidak dapat ditambahkan ke keranjang.
- Berat kemasan per unit diisi dan diverifikasi khusus SKU; mengubah nilainya menghapus verifikasi, dan mengganti SKU melepaskan nilai sebelumnya saat sinkronisasi. Berat ini tidak otomatis memperhitungkan kemasan gabungan, dimensi, berat volumetrik atau aturan provider, sehingga belum dapat dipakai sebagai ongkir final.
- Quote memeriksa harga server dan koleksi server `stok_gudang`, `penarikan_produk`, `izin_edar`, dan `gudang_bin`. Stok harus tersedia, tidak serial atau recall, memiliki batch dan izin aktif yang belum kedaluwarsa serta bin berstatus `RELEASED`. Data yang tidak dapat diverifikasi ditolak; data offline yang belum tersinkron tidak tercakup.
- Quote bukan reservasi dan stok dapat berubah segera setelahnya. Penyimpanan guest hanya menyimpan ID, varian dan jumlah, bukan harga; pembukaan atau perubahan keranjang meminta validasi ulang. Penghapusan tetap dapat disimpan saat validasi gagal, tanpa menampilkan subtotal lama. Kupon belum tersedia dan ditolak eksplisit. Tidak ada ongkir, checkout atau pembayaran.
- Perubahan keranjang dari tab lain membatalkan subtotal yang ditampilkan dan memerlukan validasi ulang. Pemeriksaan sebelum menyimpan mendeteksi perubahan yang sudah terlihat, tetapi `localStorage` bukan compare-and-swap atomik; dua penulisan yang benar-benar bersamaan masih memerlukan mekanisme sinkronisasi yang aman.
- Penggunaan transaksi penjualan tetap diblokir sampai seluruh penulis stok melalui otoritas server tunggal dengan reservasi atomik, bersama keputusan bisnis/PJT dan pengujian yang relevan. Hasil PGlite dan browser dengan API simulasi bukan bukti PostgreSQL nyata, staging, atau produksi.

## Kondisi existing

- React, TypeScript, Vite, Tailwind dan PWA; Express menyediakan API, sync, autentikasi dan RBAC. Website berada di `/web`, Customer Portal di `/akun`, mobile di `/mobile`.
- Website memiliki halaman company profile, katalog dengan pencarian, kategori, detail, varian dan keranjang permintaan penawaran (RFQ). CMS menerbitkan snapshot; Product Catalog tersedia di Operations dan perubahan master yang diterima server dapat menyelaraskan produk yang sudah diterbitkan.
- Portal menyediakan akun, katalog, keranjang, alamat dan riwayat **permintaan penawaran**, bukan checkout berbayar. Harga dan pemenuhan dikonfirmasi Sales.
- Sync default menggunakan file server dan cache/antrean browser. PostgreSQL runtime opt-in saat ini menyimpan snapshot sync, bukan database relasional transaksi e-commerce. Firebase digunakan sesuai konfigurasi.
- Harga katalog masih dapat berupa teks; stok dan FEFO belum merupakan transaksi checkout server yang atomik. Adapter payment gateway dan agregator ongkir belum tersedia.
- Portal memiliki sesi terpisah, pemeriksaan origin, cookie dan pembatasan laju tertentu. Semua jalur baru memerlukan validasi dan pengujian tersendiri. Metadata dasar ada; SEO produk, sitemap dan structured data masih perlu diverifikasi. Data transaksi baru tidak boleh di-cache sebagai informasi terkini oleh PWA.

## Fitur

**Pertahankan:** identitas visual, halaman company profile, CMS, katalog dan RFQ publik, autentikasi portal, RBAC ERP, media dan proses B2B.

**Sesuaikan:** produk dan varian dengan SKU, harga numerik IDR, berat dan status jual; katalog dengan URL produk, filter dan pagination; CMS melalui izin yang tepat.

**Tambahkan:** guest cart dan checkout, penentuan harga dan promosi server, reservasi stok, pesanan dan invoice, adapter ongkir dan pembayaran, webhook terverifikasi, tracking, pengelolaan pesanan, refund, audit dan rekonsiliasi.

### Keputusan bisnis dan keselamatan

Keputusan awal [Customer Portal](./customer-portal.md) menetapkan B2B, harga oleh Sales dan penawaran sebelum pesanan. Rekomendasi: pertahankan B2B/RFQ dan tambahkan jalur beli langsung hanya bagi produk dan pembeli yang disetujui. Pembatasan penjualan alat kesehatan, pajak, pembatalan, refund dan provider tetap harus ditetapkan bisnis/PJT sebelum aktivasi. Finance & Accounting tetap diarsipkan.

**Keputusan pengguna 5 Desember 2026:** CMS tetap sumber publikasi; PostgreSQL menjadi proyeksi katalog. Harga numerik harus diisi dan diverifikasi, bukan diturunkan otomatis dari harga teks referensi. Keputusan ini tidak mengaktifkan checkout berbayar.

**Keputusan pengguna 5 Desember 2026:** implementasi kupon ditunda; fitur lain dapat dilanjutkan tanpa diskon. Aturan dan aktivasi kupon tetap memerlukan keputusan tersendiri.

**Keputusan pengguna 5 Desember 2026:** provider logistik dan payment gateway belum dipilih. Tidak ada ongkir atau status pembayaran simulasi; pemilihan provider, pengujian sandbox dan keputusan operasional tetap diperlukan.

**Keputusan pengguna 5 Desember 2026:** keranjang belanja akun harus terpisah dari keranjang RFQ. Penggabungan keranjang guest dilakukan hanya atas pilihan pengunjung; jumlah produk dan varian yang sama dijumlahkan, dan data guest dikosongkan hanya setelah penyimpanan akun berhasil. Ini **belum diimplementasikan**; desain harus menangani retry idempoten, timeout, konflik akun/tab dan kegagalan penyimpanan perangkat tanpa menggandakan atau kehilangan item.

## Arsitektur

```text
Website / Portal / CMS
        | HTTPS REST
        v
Express: auth, RBAC, validasi, error handling
        |
        +-- Catalog / Pricing / Cart
        +-- Checkout / Orders / Inventory
        +-- Payments / Shipping / Promotions
        +-- Adapter ERP, payment dan logistik
                         |
                         v
              PostgreSQL transaksional
              + outbox / audit / migrasi
```

- Gunakan PostgreSQL relasional sebagai kandidat store transaksi e-commerce, bukan menganggap adapter snapshot saat ini sudah memenuhi kebutuhan tersebut.
- Checkout menghitung ulang harga, pajak, ongkir dan promo di server; reservasi stok dan pembuatan order harus berada dalam satu transaksi.
- **Gerbang kritis:** semua perubahan stok yang memengaruhi penjualan harus melalui satu jalur server otoritatif. Tabel reservasi terpisah sementara Gudang/Sales masih dapat menulis stok lama tidak mencegah overselling.
- Gunakan idempotency key untuk checkout dan pembayaran; simpan event webhook unik, verifikasi signature dan nominal, serta gunakan outbox untuk proses eksternal yang dapat diulang. Outbox tidak membuat operasi lintas database atomik.
- Stok katalog bersifat indikasi; saat transaksi, validasi kembali batch FEFO, status karantina/recall, izin dan masa berlaku sesuai aturan bisnis.
- Pilih provider Indonesia setelah evaluasi biaya, cakupan, sandbox, SLA dan dukungan metode. Tanpa integrasi tersedia, jangan memakai ongkir, status pembayaran atau estimasi palsu.

## ERD usulan

Rancangan ini belum merupakan skema yang diterapkan.

```mermaid
erDiagram
  USERS ||--o| CUSTOMERS : memiliki
  CUSTOMERS ||--o{ ADDRESSES : menyimpan
  PRODUCT_CATEGORIES ||--o{ PRODUCTS : mengelompokkan
  PRODUCTS ||--o{ PRODUCT_IMAGES : memiliki
  PRODUCTS ||--o{ PRODUCT_VARIANTS : memiliki
  PRODUCT_VARIANTS ||--o{ INVENTORY : memiliki_batch
  INVENTORY ||--o{ INVENTORY_TRANSACTIONS : mencatat
  CUSTOMERS o|--o{ CARTS : memiliki
  CARTS ||--o{ CART_ITEMS : berisi
  PRODUCT_VARIANTS ||--o{ CART_ITEMS : dipilih
  CUSTOMERS o|--o{ ORDERS : membuat
  ORDERS ||--|{ ORDER_ITEMS : berisi
  PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : direferensikan
  ORDERS ||--o{ INVENTORY_RESERVATIONS : memesan
  INVENTORY ||--o{ INVENTORY_RESERVATIONS : dialokasikan
  ORDERS ||--o{ PAYMENTS : dibayar
  PAYMENTS ||--o{ PAYMENT_EVENTS : menerima
  ORDERS ||--o{ SHIPMENTS : dikirim
  COUPONS ||--o{ COUPON_USAGES : digunakan
  ORDERS ||--o{ COUPON_USAGES : memakai
  ORDERS ||--o{ ORDER_STATUS_HISTORY : mencatat
  ORDERS ||--o{ OUTBOX_EVENTS : menerbitkan
```

| Tabel | Fungsi |
|---|---|
| `users`, `customers`, `addresses` | Identitas akun terhubung ke Firebase/portal; customer dan alamat juga mendukung guest tanpa membuat akun otomatis. |
| `products`, `product_categories`, `product_images`, `product_variants` | Katalog, kategori, galeri, SKU, harga, berat dan status publikasi. |
| `inventory`, `inventory_transactions`, `inventory_reservations` | Saldo/batch, riwayat mutasi dan reservasi dengan kedaluwarsa. |
| `carts`, `cart_items` | Keranjang akun atau guest dan pilihannya; bukan sumber harga final. |
| `orders`, `order_items`, `order_status_history` | Pesanan dan snapshot nama, SKU, harga, jumlah serta alamat saat transaksi. |
| `payments`, `payment_events`, `shipments` | Percobaan pembayaran, deduplikasi webhook, pengiriman dan resi. |
| `coupons`, `coupon_usages`, `outbox_events` | Aturan/batas promo dan pengiriman pekerjaan integrasi yang dapat direkonsiliasi. |

Tabel memiliki PK dan timestamp; FK, indeks dan constraint ditetapkan sesuai akses. SKU, slug, nomor invoice, idempotency key dan ID event provider memerlukan keunikan sesuai cakupannya. Nominal disimpan sebagai integer rupiah atau `numeric`, bukan floating point. Status order, pembayaran dan pengiriman dipisahkan. Referensi ke store identitas/ERP lain adalah referensi eksternal, bukan FK lintas database.

## API dan struktur usulan

API baru dapat memakai `/api/store/catalog`, `/cart`, `/checkout`, `/orders`, `/shipping` dan `/payments/webhooks/:provider`; API `/api/customer` tetap kompatibel. Tracking guest menggunakan token acak terbatas masa berlaku, bukan hanya nomor invoice.

```text
src/
  components/modules/website/site/   # perluas UI existing
  components/customer/               # gunakan portal existing
  services/                          # klien API toko terpusat
server/
  store/                             # routes, services, repositories, validators
  integrations/                      # adapter payment dan shipping
  postgres/migrations/               # migrasi baru berurutan
tests/domain/                        # tes domain dan HTTP terkait
```

## Roadmap dan gerbang

1. **Fondasi dan keputusan:** sepakati B2B vs guest, produk yang boleh dijual, harga/pajak, refund dan provider; desain migrasi serta satu sumber stok.
2. **Katalog:** SKU, harga, berat, publikasi dan API server; uji listing, detail, pencarian, filter, sorting, pagination, varian, stok dan SEO tanpa mengganggu RFQ.
3. **Keranjang:** guest dan akun, validasi SKU, promosi dan harga server; uji sinkronisasi serta perubahan harga/stok.
4. **Checkout dan pengiriman:** migrasi stok otoritatif, reservasi atomik, alamat Indonesia dan adapter ongkir; uji checkout bersamaan dan kegagalan provider.
5. **Pembayaran:** sandbox gateway, webhook terverifikasi, idempotensi dan rekonsiliasi; uji callback berulang, terlambat dan nominal salah.
6. **CMS/operasional:** izin produk, pesanan, stok, promo, pengiriman dan audit; integrasikan dengan workflow ERP yang telah disetujui.
7. **Staging lalu produksi:** tes end-to-end, aksesibilitas, beban, keamanan, PWA, backup/restore dan UAT; produksi hanya setelah persetujuan terpisah.
