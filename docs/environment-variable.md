# Environment Variable AMS Integrated System

Dokumen ini menjelaskan environment variable yang dipakai aplikasi AMS, khususnya untuk build dan deployment VPS Linux. Simpan konfigurasi runtime sebagai `.env.staging` atau `.env.production` dan jangan commit file tersebut ke Git.

## Aturan keamanan

- Jangan memasukkan API key, password, hash password, session secret, token setup, atau Service Account JSON ke dokumentasi, log, tangkapan layar, issue, pull request, atau chat.
- Nilai `VITE_*` dimasukkan ke bundle frontend dan **tidak boleh dianggap rahasia**.
- Credential server seperti `SESSION_SECRET`, `CUSTOMER_JWT_SECRET`, `INITIAL_SETUP_TOKEN`, `FIREBASE_SERVICE_ACCOUNT_*`, `DEEPL_AUTH_KEY`, dan `BOOTSTRAP_DEV_*` hanya disimpan di environment server/secret manager.
- Pada VPS Linux, file `.env.staging`/`.env.production` harus dimiliki `ams:ams` dengan izin `chmod 600`.
- Jangan salin credential staging ke produksi atau sebaliknya.

## Target yang telah diverifikasi

Untuk staging live `https://erp.remediams.com`, status yang telah dibuktikan pada endpoint publik adalah:

| Variabel | Nilai non-rahasia terverifikasi |
| --- | --- |
| `DEPLOYMENT_ENV` | `staging` |
| `VITE_DEPLOYMENT_ENV` | `staging` |
| `AMS_DB_DRIVER` | `firebase` |
| `CUSTOMER_PORTAL_ENABLED` | `true` |
| `FIREBASE_PROJECT_ID` / `VITE_FIREBASE_PROJECT_ID` | `ams-integrated-system-2b9e2` |
| `FIRESTORE_DATABASE_ID` / `FIREBASE_FIRESTORE_DATABASE_ID` / `VITE_FIRESTORE_DATABASE_ID` | `(default)` |
| `CUSTOMER_PRIVACY_VERSION` | `2026-12-v1` |

Nilai di atas bukan pengganti pemeriksaan file `.env` dan izin file langsung di VPS. Nilai rahasia sengaja tidak didokumentasikan.

## Runtime, deployment, dan penyimpanan

| Variabel | Wajib? | Scope | Contoh aman | Fungsi dan catatan |
| --- | --- | --- | --- | --- |
| `APP_URL` | Ya untuk portal/OAuth | Server | `https://erp.remediams.com` | Origin kanonik HTTPS. Dipakai untuk pemeriksaan same-origin dan secure cookie, tautan email, serta callback OAuth. Harus sama persis dengan domain browser, tanpa slash akhir. |
| `SESSION_SECRET` | Sangat disarankan; fallback tersedia | Server secret | `GANTI_DENGAN_64_KARAKTER_HEX_ACAK` | HMAC secret sesi RBAC. Jika kosong, server membuat dan menyimpan secret acak di `<AMS_DATA_DIR>/.session-secret`. Harus konsisten lintas restart dan backup. |
| `CUSTOMER_JWT_SECRET` | Sangat disarankan | Server secret | `GANTI_DENGAN_STRING_ACAK_MIN_32_KARAKTER` | Secret khusus JWT pelanggan. Jika kosong, server menurunkannya dari `SESSION_SECRET` dengan domain separation atau membuat `<AMS_DATA_DIR>/.customer-jwt-secret`. |
| `AMS_DATA_DIR` | Sangat disarankan pada VPS | Server | `/var/lib/ams-data` | Direktori persisten untuk state aplikasi, RBAC, portal pelanggan, session secret, audit, media metadata, dan database monitoring. Harus di luar source tree/build, dimiliki `ams`, idealnya mode `700`, dan masuk backup. |
| `AMS_DB_DRIVER` | Ya | Server | `firebase` | Driver database aplikasi saat ini. Gunakan `firebase` untuk target Linux aktif. Nilai arsip `pocketbase` tidak dipakai deployment aktif. |
| `DEPLOYMENT_ENV` | Ya | Server/build script | `staging` atau `production` | Memilih runtime dan file `.env` untuk proses server/build. Harus cocok dengan `VITE_DEPLOYMENT_ENV`. |
| `VITE_DEPLOYMENT_ENV` | Ya | Frontend build | `staging` atau `production` | Penanda environment yang masuk bundle frontend. Gunakan nilai yang sama dengan `DEPLOYMENT_ENV`. |

## Customer Portal dan autentikasi pelanggan

| Variabel | Wajib? | Scope | Contoh aman | Fungsi dan catatan |
| --- | --- | --- | --- | --- |
| `CUSTOMER_PORTAL_ENABLED` | Ya | Server | `true` | Mengaktifkan Customer Portal. Nilai selain `true` membuat modul portal dinonaktifkan. Staging live telah terbukti `true`. |
| `CUSTOMER_PRIVACY_URL` | Ya saat portal registrasi aktif | Server/public response | `/kebijakan-privasi` | URL Kebijakan Privasi yang ditampilkan saat pendaftaran. Boleh memakai path aplikasi atau URL HTTPS yang disetujui. |
| `CUSTOMER_TERMS_URL` | Ya saat portal registrasi aktif | Server/public response | `/syarat-layanan` | URL Syarat Layanan yang harus disetujui pelanggan saat registrasi. |
| `CUSTOMER_PRIVACY_VERSION` | Ya saat portal registrasi aktif | Server | `2026-12-v1` | Versi persetujuan legal yang disimpan bersama akun pelanggan. Ubah versi ketika teks legal yang mengikat berubah. |

## Firebase frontend (`VITE_*`)

Semua variabel `VITE_*` tersedia pada JavaScript frontend. Gunakan nilai dari **Firebase Console → Project settings → Your apps → Web app**, tetapi jangan memasukkan service-account credential.

| Variabel | Wajib? | Contoh aman | Fungsi dan catatan |
| --- | --- | --- | --- |
| `VITE_FIREBASE_API_KEY` | Ya | `GANTI_API_KEY_FIREBASE_STAGING` | API key Web App Firebase. API key ini public by design, namun pembatasan Firebase App/Rules tetap wajib. |
| `VITE_FIREBASE_AUTH_DOMAIN` | Ya | `ams-integrated-system-2b9e2.firebaseapp.com` | Domain Firebase Auth untuk login Email/Password dan Google OAuth. |
| `VITE_FIREBASE_PROJECT_ID` | Ya | `ams-integrated-system-2b9e2` | Project ID yang dipakai frontend Firebase. |
| `VITE_FIREBASE_EXPECTED_PROJECT_ID` | Ya | `ams-integrated-system-2b9e2` | Pembanding keamanan agar build tidak memakai project Firebase lain secara tidak sengaja. Harus sama dengan `VITE_FIREBASE_PROJECT_ID`. |
| `VITE_FIREBASE_STORAGE_BUCKET` | Ya jika Storage digunakan | `ams-integrated-system-2b9e2.firebasestorage.app` atau bucket Console yang aktif | Bucket Firebase Storage untuk aset/media frontend. Ambil nilai final dari Web App config, bukan menebak. |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Ya | `GANTI_MESSAGING_SENDER_ID` | Sender ID Web App Firebase. |
| `VITE_FIREBASE_APP_ID` | Ya | `1:GANTI:web:GANTI` | App ID Web App Firebase. |
| `VITE_FIRESTORE_DATABASE_ID` | Ya | `(default)` | Database ID Firestore frontend. Harus sama dengan database server target; staging live telah menggunakan `(default)`. |
| `VITE_FIREBASE_ADMIN_EMAIL` | Opsional/tergantung kebijakan | `admin@example.com,admin2@example.com` | Daftar email admin Firebase yang dibatasi di frontend. Nilai admin tidak boleh dianggap pengganti RBAC server atau Firestore Rules. |

## Firebase Admin/server

Semua variabel berikut hanya untuk proses Node.js server. Jangan menambahkannya ke `VITE_*`.

| Variabel | Wajib? | Contoh aman | Fungsi dan catatan |
| --- | --- | --- | --- |
| `FIREBASE_PROJECT_ID` | Ya | `ams-integrated-system-2b9e2` | Project ID target Firebase Admin SDK. |
| `FIREBASE_EXPECTED_PROJECT_ID` | Ya | `ams-integrated-system-2b9e2` | Guard agar server menolak credential/project yang salah. |
| `FIRESTORE_DATABASE_ID` | Ya | `(default)` | Database ID Firestore server. Ini sumber yang diprioritaskan untuk resolusi database. |
| `FIREBASE_FIRESTORE_DATABASE_ID` | Ya | `(default)` | Alias server yang harus sama dengan `FIRESTORE_DATABASE_ID`. |
| `FIRESTORE_EXPECTED_DATABASE_ID` | Sangat disarankan | `(default)` | Guard tambahan untuk memverifikasi database target. |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Salah satu path/JSON wajib | `/etc/ams/secrets/ams-service-account.json` | Path absolut ke Service Account JSON di luar Git. Owner `root:ams`, izin yang disarankan `640`. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Alternatif, rahasia | `<JSON_ATAU_BASE64_SERVICE_ACCOUNT>` | Alternatif kredensial langsung dari secret manager. Jangan gunakan sekaligus tanpa alasan dan jangan tulis nilai aktual di repo/chat/log. |

## Terjemahan DeepL (opsional)

| Variabel | Wajib? | Scope | Contoh aman | Fungsi dan catatan |
| --- | --- | --- | --- | --- |
| `DEEPL_AUTH_KEY` | Opsional | Server secret | `GANTI_DEEPL_AUTH_KEY` | API key DeepL. Kosongkan bila provider ini tidak dipakai; aplikasi memiliki fallback terjemahan. |
| `DEEPL_API_URL` | Opsional | Server | `https://api-free.deepl.com` | Base URL DeepL Free/Pro sesuai jenis akun. Jangan menaruh key di URL. |

## Bootstrap akun developer dan setup awal

Variabel ini hanya untuk provisioning awal. Setelah akun tersedia, lebih aman menggunakan CLI bootstrap dengan input password tersembunyi dan mengosongkan credential sementara.

| Variabel | Wajib? | Contoh aman | Fungsi dan catatan |
| --- | --- | --- | --- |
| `BOOTSTRAP_DEV_USERNAME` | Opsional | `dev.admin` | Username developer awal. Harus unik dan memenuhi validasi aplikasi. |
| `BOOTSTRAP_DEV_PASSWORD_HASH` | Opsional, rahasia sensitif | `GENERATED_SCRYPT_HASH` | Hash password developer hasil `npm run auth:hash`. Lebih disarankan daripada plaintext. |
| `BOOTSTRAP_DEV_PASSWORD` | Opsional, rahasia | `JANGAN_COMMIT_PASSWORD` | Plaintext sementara bila Secret Manager dipakai dan CLI hash tidak tersedia. Hapus setelah bootstrap. |
| `BOOTSTRAP_DEV_FULLNAME` | Opsional | `Administrator AMS` | Nama lengkap akun bootstrap. |
| `BOOTSTRAP_DEV_EMAIL` | Opsional | `admin@example.com` | Email developer yang akan diizinkan untuk bootstrap/login Firebase sesuai kebijakan. |
| `BOOTSTRAP_DEV_ROLE_ID` | Opsional | `Developer & IT Support` | ID/nama role RBAC yang dibuat/dipakai saat bootstrap. Nilai harus cocok dengan role yang tersedia. |
| `FIREBASE_ADMIN_EMAILS` | Opsional/tergantung kebijakan | `admin@example.com,admin2@example.com` | Daftar email Firebase yang diizinkan sebagai admin pada jalur konfigurasi terkait. Pisahkan dengan koma. Tetap tunduk pada verifikasi server dan Firestore Rules. |
| `INITIAL_SETUP_TOKEN` | Opsional untuk instalasi kosong | `GANTI_TOKEN_SETUP_AWAL` | Secret satu kali untuk Web Setup Wizard `/api/auth/setup`. Buat acak, simpan di server, dan jangan bagikan setelah setup selesai. |

## Relasi antar-variabel yang wajib cocok

Periksa pasangan berikut sebelum build/deploy:

1. `DEPLOYMENT_ENV` = `VITE_DEPLOYMENT_ENV`.
2. `VITE_FIREBASE_PROJECT_ID` = `VITE_FIREBASE_EXPECTED_PROJECT_ID` = `FIREBASE_PROJECT_ID` = `FIREBASE_EXPECTED_PROJECT_ID`.
3. `VITE_FIRESTORE_DATABASE_ID` = `FIRESTORE_DATABASE_ID` = `FIREBASE_FIRESTORE_DATABASE_ID` = `FIRESTORE_EXPECTED_DATABASE_ID`.
4. `APP_URL` sama persis dengan origin HTTPS yang diakses browser.
5. Jika `FIREBASE_SERVICE_ACCOUNT_PATH` digunakan, file harus ada dan terbaca oleh user `ams`; jika `FIREBASE_SERVICE_ACCOUNT_JSON` digunakan, nilainya harus JSON/Base64 valid.
6. `CUSTOMER_PORTAL_ENABLED=true` memerlukan konfigurasi Firebase Auth browser/server, halaman legal, provider Email/Password/Google, Authorized Domain, dan origin HTTPS.

## Contoh aman untuk staging Linux

```env
APP_URL="https://erp.remediams.com"
DEPLOYMENT_ENV="staging"
VITE_DEPLOYMENT_ENV="staging"
AMS_DB_DRIVER="firebase"
AMS_DATA_DIR="/var/lib/ams-data"

CUSTOMER_PORTAL_ENABLED="true"
CUSTOMER_PRIVACY_URL="/kebijakan-privasi"
CUSTOMER_TERMS_URL="/syarat-layanan"
CUSTOMER_PRIVACY_VERSION="2026-12-v1"

VITE_FIREBASE_PROJECT_ID="<PROJECT_ID_STAGING>"
VITE_FIREBASE_EXPECTED_PROJECT_ID="<PROJECT_ID_STAGING>"
VITE_FIRESTORE_DATABASE_ID="(default)"
VITE_FIREBASE_API_KEY="<WEB_API_KEY>"
VITE_FIREBASE_AUTH_DOMAIN="<PROJECT_ID_STAGING>.firebaseapp.com"
VITE_FIREBASE_STORAGE_BUCKET="<STORAGE_BUCKET_DARI_FIREBASE_CONSOLE>"
VITE_FIREBASE_MESSAGING_SENDER_ID="<MESSAGING_SENDER_ID>"
VITE_FIREBASE_APP_ID="<WEB_APP_ID>"
VITE_FIREBASE_ADMIN_EMAIL="<ADMIN_EMAIL>"

FIREBASE_PROJECT_ID="<PROJECT_ID_STAGING>"
FIREBASE_EXPECTED_PROJECT_ID="<PROJECT_ID_STAGING>"
FIRESTORE_DATABASE_ID="(default)"
FIREBASE_FIRESTORE_DATABASE_ID="(default)"
FIRESTORE_EXPECTED_DATABASE_ID="(default)"
FIREBASE_SERVICE_ACCOUNT_PATH="/etc/ams/secrets/ams-service-account.json"

DEEPL_AUTH_KEY="<ISI_DI_SERVER_JIKA_DIGUNAKAN>"
DEEPL_API_URL="https://api-free.deepl.com"
SESSION_SECRET="<ISI_DI_SERVER>"
CUSTOMER_JWT_SECRET="<ISI_DI_SERVER>"
INITIAL_SETUP_TOKEN="<ISI_DI_SERVER_JIKA_SETUP_AWAL>"
```

## Pemeriksaan minimum sebelum deploy

```bash
test -r .env.staging
test "$(stat -c '%a' .env.staging)" = "600"
test "$(stat -c '%U:%G' .env.staging)" = "ams:ams"
test -d "$AMS_DATA_DIR"
test -r "$FIREBASE_SERVICE_ACCOUNT_PATH"
curl -fsS http://127.0.0.1:3000/api/health
```

Periksa juga bahwa output health menunjukkan project/database yang diharapkan, `readyForStableConnection: true`, dan `deploymentEnv` yang benar. Jangan mencetak isi `.env`, Service Account JSON, token, atau secret ke terminal/log build.
