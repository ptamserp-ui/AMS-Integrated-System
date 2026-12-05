# Commercial — status arsip

Menu Commercial, Regulatory Affairs (RA/PJT), Quality Assurance (QA), dan
PMS/Vigilance dinonaktifkan pada antarmuka. Sales & Marketing tetap aktif sebagai
menu utama; Purchasing & Procurement dan Product Catalog tersedia di Operations
sesuai izin masing-masing.

Kode historis dan data bersama tidak dihapus. Katalog, izin edar, audit QC dan
recall masih dipakai oleh modul aktif berdasarkan izin sinkronisasi yang ada;
resource RBAC untuk data bersama tetap tersedia dan bukan akses ke layar modul
yang diarsipkan. Perubahan master Product Catalog menggunakan antrean sync
dan dapat memperbarui produk yang sudah diterbitkan di Website setelah server
menerimanya; status lokal bukan konfirmasi server. Sales dapat mengajukan PO dari forecasting dan Gudang dari
optimasi stok; Purchasing mengelola pemasok serta persetujuan dan status PO.
Pengajuan memerlukan koneksi dan konfirmasi server, pemasok terkualifikasi yang
sudah tersinkron, serta izin create pada modul sumber. Perubahan status memerlukan
izin view dan approve Purchasing. Status lama `Disetujui PJT` tetap dapat diteruskan.

Koleksi bersama lainnya tidak dikunci sebagai arsip read-only: modul aktif yang
berwenang masih dapat memperbaruinya. PO dan pemasok dilindungi dari purge,
restore data contoh, dan reset umum. Backup tetap harus mencakup `AMS_DATA_DIR`;
Firebase tidak otomatis mencadangkan setiap mutasi PO. Antrean PO lama di
perangkat memerlukan rekonsiliasi, bukan penghapusan cache. Pengelolaan pemasok
masih menggunakan antrean sinkronisasi; tunggu konfirmasi server sebelum
mengajukan PO. Sebelum operasi pemeliharaan, lakukan backup dan evaluasi dampak
terhadap seluruh koleksi bersama.

Pencocokan inbound PO berlangsung pada UI dan belum merupakan transaksi server
atomik atau akumulasi penerimaan parsial lintas dokumen. Verifikasi proses Sales,
Purchasing, Warehouse, QC, Website, izin edar, recall, dan data historis dengan
akun yang sesuai di staging sebelum penggunaan operasional.
