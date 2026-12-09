# Checklist Operasional Authentication using JWT (VPS Linux)

**Target lingkungan:** VPS Linux staging (`https://erp.remediams.com`), service `ams`, Firebase project `ams-integrated-system-2b9e2` (commit `1645f26`).

**Aturan pencatatan:**
- Item ditandai `- [x] ✅` hanya jika sudah **terbukti berfungsi** berdasarkan verifikasi nyata pada lingkungan target.
- Item yang memerlukan pemeriksaan manual di Firebase Console, konfigurasi server privat, persetujuan dokumen, atau UAT browser nyata tetap `- [ ]` sampai dibuktikan.
- Jangan menulis nilai secret, token, password, atau kredensial ke dalam dokumen ini.

Agar **Authentication using JWT** (Sign Up, Sign In, Auto-Refresh, Checkout, dan Sign Out) pada VPS Linux (`https://erp.remediams.com`) benar-benar berfungsi untuk pengunjung nyata, kode backend/frontend saja belum cukup — lima lapisan operasional berikut harus terpenuhi:

---

## 1. Pengaturan di Firebase Console (`ams-integrated-system-2b9e2`)

Saat ini validasi identitas email, kata sandi, dan Google OAuth dikelola oleh Firebase Authentication:

- [ ] **Aktifkan Sign-in Provider:** di *Firebase Console → Authentication → Sign-in method*, pastikan **Email/Password** dan **Google** berstatus **Enabled**. *(Belum diverifikasi melalui uji registrasi nyata.)*
- [ ] **Daftarkan Authorized Domains:** di *Authentication → Settings → Authorized domains*, pastikan `erp.remediams.com` (dan domain produksi jika berbeda) sudah tercantum. Tanpa ini, popup Google OAuth dan tautan verifikasi email akan ditolak (`auth/unauthorized-domain`). *(Belum diverifikasi melalui uji popup Google / tautan email nyata.)*
- [ ] **Template & Pengiriman Email:** di *Authentication → Templates*, sesuaikan nama pengirim dan bahasa agar email verifikasi & reset kata sandi tidak masuk folder Spam (untuk produksi, disarankan menghubungkan custom SMTP domain perusahaan).

---

## 2. Variabel Environment & Secret di VPS Linux (`.env.staging` / `.env.production`)

Pastikan file environment milik user `ams` (`chmod 600`) di `/opt/ams/app/` memuat nilai yang tepat:

- [x] ✅ **`CUSTOMER_PORTAL_ENABLED="true"` — Linux staging, 9 Desember 2026:** terbukti dari `GET https://erp.remediams.com/api/customer/status` yang mengembalikan `"enabled": true`.
- [x] ✅ **`APP_URL="https://erp.remediams.com"` sesuai origin HTTPS — Linux staging, 9 Desember 2026:** terbukti dari `POST https://erp.remediams.com/api/customer/auth/refresh` dengan header `Origin: https://erp.remediams.com` lolos pemeriksaan [requireCustomerOrigin](../server/customerRoutes.ts) dan mengembalikan `401 CUSTOMER_UNAUTHORIZED` (bukan `403 ORIGIN_DENIED`).
- [ ] **`CUSTOMER_JWT_SECRET="<string-acak-minimal-32-karakter>"` ditetapkan eksplisit & izin file `.env` (`chmod 600`):** disarankan ditetapkan eksplisit di `.env` (jika kosong, [resolveCustomerJwtSecret](../server/customerJwt.ts) menurunkan dari `SESSION_SECRET` atau membuat `.customer-jwt-secret` di `AMS_DATA_DIR`). Secret harus konsisten agar token tidak rusak saat restart. *(Verifikasi langsung isi `.env` & izin file di VPS masih perlu dikonfirmasi operator.)*
- [x] ✅ **`FIREBASE_SERVICE_ACCOUNT_PATH` & `VITE_FIREBASE_*` cocok dengan project target — Linux staging, 9 Desember 2026:** terbukti dari `/api/health` (`firebaseAdmin.connected: true`, `credentialSource: "service-account-file"`, `projectIdMatchesTarget: true`, `readyForStableConnection: true`) dan `/api/customer/status` (`authAvailable: true`, `registrationAvailable: true`, `firebase.projectId: "ams-integrated-system-2b9e2"`).
- [x] ✅ **Endpoint Dokumen Legal aktif — Linux staging, 6–9 Desember 2026:** `/kebijakan-privasi` dan `/syarat-layanan` merespons HTTP 200 dengan `privacyVersion: "2026-12-v1"`.
- [ ] **Persetujuan Resmi Dokumen Legal:** teks `/kebijakan-privasi` dan `/syarat-layanan` telah ditinjau dan disetujui oleh pihak berwenang perusahaan sebelum dipakai untuk operasional nyata.

---

## 3. HTTPS & Konfigurasi Reverse Proxy (Nginx)

- [x] ✅ **Wajib HTTPS dengan sertifikat TLS valid — Linux staging, 9 Desember 2026:** `https://erp.remediams.com/api/health` dan `/api/customer/status` lulus verifikasi TLS standar (`curl -fsS`) tanpa melewati validasi sertifikat. Refresh Token (`ams_customer_session`) dan Access Token (`ams_customer_access`) memakai `HttpOnly` + `Secure` Cookie.
- [x] ✅ **Penerusan Header `Authorization` & `Origin` ke `127.0.0.1:3000` — Linux staging, 9 Desember 2026:** terbukti dari `GET https://erp.remediams.com/api/customer/auth/saya` dengan `Authorization: Bearer invalid.jwt.token` mengembalikan `401 INVALID_TOKEN` dan `POST /api/customer/auth/refresh` mengembalikan `401 CUSTOMER_UNAUTHORIZED` dengan `Cache-Control: no-store`.
- [ ] **Konfirmasi konfigurasi Nginx untuk `Cookie`, `Set-Cookie`, `X-Forwarded-Proto`, `X-Forwarded-For`, dan no-cache `/api/*`:** verifikasi langsung saat sesi login nyata (termasuk penerimaan `Set-Cookie` di browser).

---

## 4. Penyimpanan Persisten & Proses Tunggal (`AMS_DATA_DIR`)

- [x] ✅ **Proses tunggal `ams.service` (systemd, bukan PM2 cluster) — Linux staging, 9 Desember 2026:** deployment staging memverifikasi satu unit `ams.service` berjalan di bawah user `ams` (`/opt/ams/app`).
- [ ] **Lokasi, izin (`chmod 700` milik `ams`), & backup terenkripsi `AMS_DATA_DIR`:** pastikan direktori data (mis. `/var/lib/ams-data`) berada di luar folder kode/build dan masuk jadwal backup terenkripsi + uji restore untuk berkas:
  - `customer-portal-db.json` (data akun pelanggan, hash Refresh Token 7 hari, alamat, wishlist, ulasan),
  - `.customer-jwt-secret` (bila tidak memakai `CUSTOMER_JWT_SECRET` di `.env`),
  - `customer-portal-audit-archive/` (jejak audit registrasi/login).

---

## 5. Verifikasi UAT Nyata di Browser (Setelah Deploy)

Lakukan 4 uji nyata di browser incognito pada `https://erp.remediams.com/akun/daftar`:

- [ ] **Daftar Email & Kata Sandi:** daftar memakai email nyata → cek kotak masuk/Spam → klik tautan verifikasi → klik **"Saya sudah verifikasi"** → pastikan masuk ke Dashboard Pelanggan.
- [ ] **Daftar dengan Google:** klik **"Lanjutkan dengan Google"** → lengkapi username & profil → pastikan langsung memperoleh JWT (`accessToken` + `HttpOnly` cookies `ams_customer_session` dan `ams_customer_access` di DevTools → Application → Cookies) dan masuk ke Dashboard tanpa login ulang.
- [ ] **Checkout & Kepemilikan (`sub`):** muat ulang halaman (`F5`), tambah produk di `/web/?halaman=produk`, lalu checkout → pastikan pesanan otomatis muncul di **Dashboard Pelanggan → Pesanan saya** dan di **CMS Website → Modul E-Commerce**.
- [ ] **Sign Out:** klik **Keluar** → pastikan kedua cookie terhapus dan panggilan ke `/api/customer/auth/saya` maupun `/api/customer/auth/refresh` mengembalikan `401`.

---

## Referensi Terkait

- [Evaluasi Staging](./evaluasi-staging.md)
- [Rencana & Progres Customer Portal](./customer-portal.md)
- [Panduan Deploy VPS Linux](./panduan-deploy-vps.md)
