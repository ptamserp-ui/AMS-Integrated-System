const STYLES = `
  body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.65}
  .wrap{max-width:820px;margin:0 auto;padding:32px 20px 64px}
  .card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px 24px;box-shadow:0 1px 2px rgba(15,23,42,.04)}
  h1{margin:0 0 8px;font-size:24px;color:#0f172a}
  h2{margin:24px 0 8px;font-size:16px;color:#1e3a5f}
  p,li{font-size:14px;color:#334155}
  ul{padding-left:20px;margin:8px 0}
  .meta{font-size:12px;color:#64748b;margin-bottom:20px}
  .back{display:inline-block;margin-bottom:16px;font-size:13px;font-weight:600;color:#2a6199;text-decoration:none}
  .back:hover{text-decoration:underline}
`;

export const DEFAULT_CUSTOMER_PRIVACY_VERSION = '2026-12-v1';

export function renderPrivacyPolicyHtml(version = DEFAULT_CUSTOMER_PRIVACY_VERSION): string {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Kebijakan Privasi Pelanggan — PT Anugrahmitra Selaras (REMEDI)</title>
  <style>${STYLES}</style>
</head>
<body>
  <div class="wrap">
    <a class="back" href="/akun/daftar">&larr; Kembali ke Pendaftaran Pelanggan</a>
    <div class="card">
      <h1>Kebijakan Privasi Pelanggan</h1>
      <p class="meta">PT Anugrahmitra Selaras (REMEDI) &middot; Versi ${version}</p>
      <p>Kebijakan Privasi ini menjelaskan bagaimana PT Anugrahmitra Selaras mengumpulkan, menggunakan, menyimpan, dan melindungi data pribadi pelanggan yang mendaftar serta bertransaksi melalui Website E-Commerce dan Customer Portal REMEDI.</p>
      <h2>1. Data yang Dikumpulkan</h2>
      <ul>
        <li>Identitas akun: nama lengkap, username, alamat email, nomor telepon/WhatsApp, dan nama perusahaan/instansi.</li>
        <li>Data autentikasi: identitas akun Email/Password atau akun Google yang diverifikasi melalui Firebase Authentication. Kata sandi tidak disimpan pada server AMS.</li>
        <li>Data transaksi: alamat pengiriman, keranjang belanja, rincian pesanan, metode pembayaran (Transfer Bank / QRIS), referensi pembayaran, wishlist, dan ulasan produk.</li>
      </ul>
      <h2>2. Tujuan Penggunaan Data</h2>
      <ul>
        <li>Memverifikasi identitas akun pelanggan melalui tautan verifikasi email atau autentikasi Google.</li>
        <li>Memproses pembelian langsung, penawaran B2B, verifikasi pembayaran, dan pengiriman barang.</li>
        <li>Mengirimkan pembaruan status transaksi, dukungan purna jual, dan menjaga keamanan sistem.</li>
      </ul>
      <h2>3. Keamanan &amp; Penyimpanan</h2>
      <p>Sesi pelanggan menggunakan cookie <code>HttpOnly</code> terpisah dari sistem ERP internal. Setiap pelanggan hanya dapat mengakses data profil, alamat, keranjang, dan pesanan miliknya sendiri.</p>
      <h2>4. Hak Pelanggan</h2>
      <p>Pelanggan dapat memperbarui profil, mengelola alamat pengiriman, mengatur ulang kata sandi, mencabut seluruh sesi perangkat, atau menghubungi tim kami untuk permintaan terkait data pribadi.</p>
    </div>
  </div>
</body>
</html>`;
}

export function renderTermsOfServiceHtml(version = DEFAULT_CUSTOMER_PRIVACY_VERSION): string {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Syarat &amp; Ketentuan Layanan — PT Anugrahmitra Selaras (REMEDI)</title>
  <style>${STYLES}</style>
</head>
<body>
  <div class="wrap">
    <a class="back" href="/akun/daftar">&larr; Kembali ke Pendaftaran Pelanggan</a>
    <div class="card">
      <h1>Syarat &amp; Ketentuan Layanan</h1>
      <p class="meta">PT Anugrahmitra Selaras (REMEDI) &middot; Versi ${version}</p>
      <p>Dengan mendaftar dan menggunakan Website E-Commerce serta Customer Portal PT Anugrahmitra Selaras (REMEDI), pelanggan menyetujui ketentuan berikut:</p>
      <h2>1. Pendaftaran &amp; Verifikasi Akun</h2>
      <ul>
        <li>Pelanggan wajib memberikan informasi yang benar saat mendaftar menggunakan email aktif atau akun Google.</li>
        <li>Untuk pendaftaran dengan email dan kata sandi, pelanggan wajib menyelesaikan verifikasi melalui tautan yang dikirim ke email terdaftar sebelum dapat masuk ke Customer Dashboard.</li>
        <li>Pelanggan bertanggung jawab menjaga kerahasiaan kredensial akun dan segera melaporkan aktivitas tidak sah.</li>
      </ul>
      <h2>2. Pembelian, Pembayaran &amp; Pengiriman</h2>
      <ul>
        <li>Pembelian langsung di website mendukung pembayaran melalui Transfer Bank dan QRIS sesuai informasi resmi yang tercantum pada halaman checkout.</li>
        <li>Pelanggan dapat memilih opsi pengiriman yang tersedia atau menginput opsi pengiriman manual; biaya pengiriman manual dikonfirmasi oleh tim kami sebelum pengiriman diproses.</li>
        <li>Distribusi alat kesehatan tunduk pada peraturan Kementerian Kesehatan RI dan standar CDAKB yang berlaku.</li>
      </ul>
      <h2>3. Pembatalan &amp; Ulasan</h2>
      <p>Pembatalan pesanan oleh pelanggan dapat dilakukan selama pesanan belum diproses atau dikirim. Ulasan dan rating produk hanya dapat diberikan atas pesanan yang telah berstatus Selesai.</p>
    </div>
  </div>
</body>
</html>`;
}
