import type {
  PermissionAction,
  RbacResourceId,
  RoleDefinition,
  RolePermissionMatrix,
  ServerUserPublic,
  UserRole
} from '../types';
import { isModulDiarsipkan } from './hakAkses';

const KUNCI_SESI = 'ams_alkes_sesi_login_v2';
const KUNCI_SESI_LAMA = 'ams_alkes_sesi_login';

export const EVENT_SESI_BERAKHIR = 'ams:auth-expired';

export interface SesiLogin {
  userId: string;
  namaPengguna: string;
  namaLengkap: string;
  email: string;
  departemen: string;
  employeeId?: string;
  peran: UserRole;
  namaPeran: string;
  permissions: RolePermissionMatrix;
  isHiddenDeveloper?: boolean;
  masukPada: string;
  expiresAt: string;
  token?: string;
}

interface AuthResponsePayload {
  user: ServerUserPublic;
  role: RoleDefinition;
  permissions: RolePermissionMatrix;
  token?: string;
  expiresAt: string;
  pesan?: string;
}

function petakanPayloadKeSesi(payload: AuthResponsePayload, tokenSebelumnya?: string): SesiLogin {
  return {
    userId: payload.user.id,
    namaPengguna: payload.user.username,
    namaLengkap: payload.user.fullName,
    email: payload.user.email,
    departemen: payload.user.department,
    employeeId: payload.user.employeeId,
    peran: payload.user.roleId as UserRole,
    namaPeran: payload.role?.name || payload.user.roleName || payload.user.roleId,
    permissions: payload.permissions || payload.role?.permissions || {},
    isHiddenDeveloper: Boolean(payload.user.isHiddenDeveloper),
    masukPada: new Date().toISOString(),
    expiresAt: payload.expiresAt,
    token: payload.token || tokenSebelumnya
  };
}

export function simpanSesi(sesi: SesiLogin): void {
  try {
    localStorage.removeItem(KUNCI_SESI_LAMA);
    localStorage.setItem(KUNCI_SESI, JSON.stringify(sesi));
  } catch {
    /* abaikan bila penyimpanan lokal penuh */
  }
}

export function bacaSesi(): SesiLogin | null {
  try {
    const mentah = localStorage.getItem(KUNCI_SESI);
    if (!mentah) return null;
    const sesi = JSON.parse(mentah) as SesiLogin;
    if (!sesi || !sesi.namaPengguna || !sesi.peran || !sesi.token) return null;
    if (sesi.expiresAt && new Date(sesi.expiresAt).getTime() <= Date.now()) {
      localStorage.removeItem(KUNCI_SESI);
      return null;
    }
    return sesi;
  } catch {
    return null;
  }
}

export function akhiriSesi(): void {
  try {
    localStorage.removeItem(KUNCI_SESI);
    localStorage.removeItem(KUNCI_SESI_LAMA);
  } catch {
    /* abaikan */
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const sesi = bacaSesi();
  const headers = new Headers(init.headers);
  if (sesi?.token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${sesi.token}`);
  }
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  if (response.status === 401 && typeof window !== 'undefined') {
    akhiriSesi();
    window.dispatchEvent(new CustomEvent(EVENT_SESI_BERAKHIR));
  }
  return response;
}

export interface StatusSetupServer {
  needsSetup: boolean;
  requiresSetupToken: boolean;
  needsDeveloperReset?: boolean;
  developerResetUser?: {
    username: string;
    fullName: string;
    roleName: string;
  };
}

export async function ambilStatusSetupServer(): Promise<StatusSetupServer> {
  try {
    const res = await fetch('/api/auth/setup-status', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store'
    });
    if (!res.ok) {
      return { needsSetup: false, requiresSetupToken: false, needsDeveloperReset: false };
    }
    const data = (await res.json()) as Partial<StatusSetupServer>;
    return {
      needsSetup: Boolean(data.needsSetup),
      requiresSetupToken: Boolean(data.requiresSetupToken),
      needsDeveloperReset: Boolean(data.needsDeveloperReset),
      developerResetUser: data.developerResetUser
    };
  } catch {
    return { needsSetup: false, requiresSetupToken: false, needsDeveloperReset: false };
  }
}

export async function buatAkunDeveloperAwalServer(payload: {
  username: string;
  password: string;
  fullName: string;
  email?: string;
  setupToken?: string;
}): Promise<{ ok: true; sesi: SesiLogin } | { ok: false; pesan: string }> {
  try {
    const res = await fetch('/api/auth/setup', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: payload.username.trim(),
        password: payload.password,
        fullName: payload.fullName.trim(),
        email: payload.email?.trim() || undefined,
        setupToken: payload.setupToken?.trim() || undefined
      })
    });
    const data = (await res.json().catch(() => ({}))) as Partial<AuthResponsePayload> & { pesan?: string };
    if (!res.ok || !data.user || !data.role) {
      return {
        ok: false,
        pesan: data.pesan || 'Gagal membuat akun developer awal.'
      };
    }
    const sesi = petakanPayloadKeSesi(data as AuthResponsePayload);
    simpanSesi(sesi);
    return { ok: true, sesi };
  } catch {
    return {
      ok: false,
      pesan: 'Tidak dapat terhubung ke server untuk Setup Wizard awal.'
    };
  }
}

export async function resetKataSandiDeveloperServer(payload: {
  resetCode: string;
  newPassword: string;
}): Promise<{ ok: true; sesi: SesiLogin } | { ok: false; pesan: string }> {
  try {
    const res = await fetch('/api/auth/reset-developer', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        resetCode: payload.resetCode.trim(),
        newPassword: payload.newPassword
      })
    });
    const data = (await res.json().catch(() => ({}))) as Partial<AuthResponsePayload> & { pesan?: string };
    if (!res.ok || !data.user || !data.role) {
      return {
        ok: false,
        pesan: data.pesan || 'Gagal mengatur ulang kata sandi developer.'
      };
    }
    const sesi = petakanPayloadKeSesi(data as AuthResponsePayload);
    simpanSesi(sesi);
    return { ok: true, sesi };
  } catch {
    return {
      ok: false,
      pesan: 'Tidak dapat terhubung ke server untuk reset kata sandi developer.'
    };
  }
}

export async function masukDenganServer(
  namaPengguna: string,
  kataSandi: string
): Promise<{ ok: true; sesi: SesiLogin } | { ok: false; pesan: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: namaPengguna.trim(),
        password: kataSandi
      })
    });
    const data = (await res.json()) as Partial<AuthResponsePayload> & { pesan?: string };
    if (!res.ok || !data.user || !data.role) {
      return {
        ok: false,
        pesan: data.pesan || 'Nama pengguna atau kata sandi salah.'
      };
    }
    const sesi = petakanPayloadKeSesi(data as AuthResponsePayload);
    simpanSesi(sesi);
    return { ok: true, sesi };
  } catch {
    return {
      ok: false,
      pesan: 'Tidak dapat terhubung ke server autentikasi. Periksa koneksi server.'
    };
  }
}

/** Verifikasi sesi aktif terhadap server (/api/auth/me) dan perbarui izin RBAC terbaru. */
export async function ambilSesiServer(): Promise<SesiLogin | null> {
  const lokal = bacaSesi();
  try {
    const headers = new Headers();
    if (lokal?.token) {
      headers.set('Authorization', `Bearer ${lokal.token}`);
    }
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'include',
      headers
    });
    if (!res.ok) {
      akhiriSesi();
      return null;
    }
    const data = (await res.json()) as AuthResponsePayload;
    if (!data.user || !data.role) {
      akhiriSesi();
      return null;
    }
    const segar = petakanPayloadKeSesi(data, lokal?.token);
    simpanSesi(segar);
    return segar;
  } catch {
    return lokal;
  }
}

export async function masukDenganGoogleFirebaseServer(): Promise<
  { ok: true; sesi: SesiLogin } | { ok: false; pesan: string }
> {
  try {
    const [firebaseMod, pbMod] = await Promise.all([
      import('../services/firebase'),
      import('../services/pocketbase')
    ]);
    const { signInWithGoogleFirebase, pullAllCloudStateFromFirestore, hydrateCloudStateOnServer } = firebaseMod;
    const { db } = pbMod;
    const { idToken } = await signInWithGoogleFirebase();

    // Pulihkan state dari Firestore lebih dulu agar container re-publish langsung memiliki user/roles/app-state terbaru
    if (db.hasPendingOfflineChanges()) {
      console.warn('Pemulihan Firebase ditunda karena browser masih memiliki perubahan offline.');
    } else {
      try {
        const cloud = await pullAllCloudStateFromFirestore();
        if (
          Object.keys(cloud.entries).length > 0 ||
          cloud.roles.length > 0 ||
          cloud.users.length > 0 ||
          cloud.pocketbaseArchive
        ) {
          await hydrateCloudStateOnServer(cloud, idToken);
        }
      } catch (error) {
        console.warn('Pemulihan Firebase sebelum login gagal; login dilanjutkan dan status sinkronisasi perlu diperiksa.', error);
      }
    }

    const res = await fetch('/api/auth/firebase-login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken })
    });
    const data = (await res.json().catch(() => ({}))) as Partial<AuthResponsePayload> & { pesan?: string };
    if (!res.ok || !data.user || !data.role) {
      return {
        ok: false,
        pesan: data.pesan || 'Gagal masuk menggunakan akun Google Firebase.'
      };
    }
    const sesi = petakanPayloadKeSesi(data as AuthResponsePayload);
    simpanSesi(sesi);
    void db.syncWithFirebaseCloud().then((result) => {
      if (!result.ok) console.warn(result.pesan);
    });
    return { ok: true, sesi };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
      return { ok: false, pesan: 'Login Google dibatalkan.' };
    }
    return {
      ok: false,
      pesan: 'Tidak dapat menyelesaikan autentikasi Google Firebase. Periksa izin pop-up browser atau koneksi.'
    };
  }
}

export async function hubungkanGoogleFirebaseUntukSync(): Promise<{ ok: boolean; pesan: string }> {
  try {
    const [{ signInWithGoogleFirebase }, { db }] = await Promise.all([
      import('../services/firebase'),
      import('../services/pocketbase')
    ]);
    await signInWithGoogleFirebase();
    const res = await db.syncWithFirebaseCloud();
    return { ok: res.ok, pesan: res.pesan };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('popup-closed-by-user')) {
      return { ok: false, pesan: 'Penghubungan akun Google dibatalkan.' };
    }
    return { ok: false, pesan: msg || 'Gagal menghubungkan akun Google Firebase.' };
  }
}

export async function keluarDariServer(): Promise<{ ok: boolean; pesan?: string }> {
  const lokal = bacaSesi();
  let serverBerhasil = false;
  let firebaseBerhasil = false;
  let sinkronBerhasil = true;
  if (lokal?.token) {
    try {
      const [{ db }, { flushPendingMediaUploads }] = await Promise.all([
        import('../services/pocketbase'),
        import('./mediaUpload')
      ]);
      const results = await Promise.allSettled([
        db.flushPendingSync(),
        flushPendingMediaUploads()
      ]);
      for (const result of results) {
        if (result.status === 'rejected') {
          sinkronBerhasil = false;
          console.warn('Sinkronisasi tertunda gagal sebelum keluar:', result.reason);
        }
      }
      if (results[0].status === 'fulfilled' && results[0].value.remaining > 0) {
        sinkronBerhasil = false;
        console.warn('Masih ada perubahan yang belum tersinkron sebelum keluar.');
      }
      if (db.hasPendingOfflineChanges()) {
        sinkronBerhasil = false;
        console.warn('Perubahan atau media offline masih tersimpan pada browser.');
      }
      db.resetSessionSyncState();
    } catch (error) {
      sinkronBerhasil = false;
      console.error('Gagal menyiapkan sinkronisasi sebelum keluar:', error);
    }
  }
  try {
    const headers = new Headers();
    if (lokal?.token) {
      headers.set('Authorization', `Bearer ${lokal.token}`);
    }
    const response = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers
    });
    serverBerhasil = response.ok;
  } catch (error) {
    console.error('Gagal mencabut sesi server:', error);
  }
  try {
    const { signOutFirebase } = await import('../services/firebase');
    await signOutFirebase();
    firebaseBerhasil = true;
  } catch (error) {
    console.error('Gagal keluar dari Firebase:', error);
  } finally {
    akhiriSesi();
  }
  if (!serverBerhasil || !firebaseBerhasil || !sinkronBerhasil) {
    const bagian = [!serverBerhasil && 'server AMS', !firebaseBerhasil && 'Firebase'].filter(Boolean).join(' dan ');
    const peringatanLogout = bagian ? `Logout dari ${bagian} belum dipastikan. ` : '';
    const peringatanSinkron = !sinkronBerhasil ? 'Penyelesaian sinkronisasi sebelum keluar belum dipastikan. ' : '';
    return { ok: false, pesan: `Sesi lokal telah dihapus. ${peringatanLogout}${peringatanSinkron}Periksa koneksi dan hubungi administrator.` };
  }
  return { ok: true };
}

export async function gantiKataSandiServer(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; pesan: string }> {
  const res = await authFetch('/api/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword })
  });
  const data = (await res.json().catch(() => ({}))) as { pesan?: string };
  return {
    ok: res.ok,
    pesan: data.pesan || (res.ok ? 'Kata sandi berhasil diperbarui.' : 'Gagal memperbarui kata sandi.')
  };
}

export function punyaIzin(
  sesi: Pick<SesiLogin, 'permissions'> | null | undefined,
  resource: RbacResourceId,
  action: PermissionAction
): boolean {
  if (!sesi?.permissions) return false;
  const daftar = sesi.permissions[resource];
  return Array.isArray(daftar) && daftar.includes(action);
}

export function bolehAksesModul(
  sesi: Pick<SesiLogin, 'permissions'> | null | undefined,
  resource: RbacResourceId
): boolean {
  if (isModulDiarsipkan(resource)) return false;
  if (resource === 'master-database') {
    return (
      punyaIzin(sesi, 'master-database', 'view') ||
      punyaIzin(sesi, 'dokumen-internal', 'view') ||
      punyaIzin(sesi, 'product-catalog', 'view')
    );
  }
  return punyaIzin(sesi, resource, 'view');
}

export function bolehAksesExecutive(sesi: Pick<SesiLogin, 'peran' | 'permissions' | 'isHiddenDeveloper'>): boolean {
  return Boolean(sesi.isHiddenDeveloper || (sesi.peran === 'management' && punyaIzin(sesi, 'overview', 'view')));
}
