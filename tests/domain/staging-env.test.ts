import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadDeploymentEnv, resolveDeploymentEnvironment } from '../../server/envLoader';
import { ServerRbacStore } from '../../server/rbacStore';

const TRACKED_KEYS = [
  'DEPLOYMENT_ENV',
  'VITE_DEPLOYMENT_ENV',
  'VITE_FIREBASE_PROJECT_ID',
  'AMS_DATA_DIR',
  'APP_URL',
  'FIREBASE_ADMIN_EMAILS',
  'BOOTSTRAP_DEV_EMAIL'
] as const;

describe('Staging Firebase & environment', () => {
  const prevValues: Partial<Record<(typeof TRACKED_KEYS)[number], string | undefined>> = {};
  for (const key of TRACKED_KEYS) {
    prevValues[key] = process.env[key];
  }

  const tempDirs: string[] = [];

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const key of TRACKED_KEYS) {
      const prev = prevValues[key];
      if (prev === undefined) delete process.env[key];
      else process.env[key] = prev;
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('memuat .env.staging tanpa menimpa process.env yang sudah ditetapkan OS', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ams-env-'));
    tempDirs.push(dir);

    fs.writeFileSync(
      path.join(dir, '.env'),
      'DEPLOYMENT_ENV=staging\nVITE_FIREBASE_PROJECT_ID=from-dot-env\nAMS_DATA_DIR=/var/lib/ams-fallback\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(dir, '.env.staging'),
      'VITE_DEPLOYMENT_ENV=staging\nVITE_FIREBASE_PROJECT_ID=staging-firebase-project\nAMS_DATA_DIR=/var/lib/ams-data\n',
      'utf8'
    );

    delete process.env.DEPLOYMENT_ENV;
    delete process.env.VITE_DEPLOYMENT_ENV;
    delete process.env.VITE_FIREBASE_PROJECT_ID;
    process.env.AMS_DATA_DIR = '/var/lib/ams-custom';

    const loaded = loadDeploymentEnv(dir);
    expect(loaded.deploymentEnv).toBe('staging');
    expect(loaded.loadedFiles).toEqual(['.env.staging', '.env']);
    expect(process.env.VITE_FIREBASE_PROJECT_ID).toBe('staging-firebase-project');
    expect(process.env.AMS_DATA_DIR).toBe('/var/lib/ams-custom');

    const resolved = resolveDeploymentEnvironment();
    expect(resolved.isStaging).toBe(true);
    expect(resolved.deploymentEnv).toBe('staging');
  });

  it('mengizinkan dua admin Firebase yang dikonfigurasi tanpa menimpa akun pertama', () => {
    vi.stubEnv('VITE_FIREBASE_CONFIGURED_ADMINS_ONLY', 'true');
    vi.stubEnv('BOOTSTRAP_DEV_EMAIL', 'developer@example.invalid');
    vi.stubEnv('FIREBASE_ADMIN_EMAILS', 'staging@example.invalid');
    vi.stubEnv('BOOTSTRAP_DEV_PASSWORD', '');
    vi.stubEnv('BOOTSTRAP_DEV_PASSWORD_HASH', '');
    vi.stubEnv('BOOTSTRAP_DEV_ROLE_ID', '');
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ams-staging-rbac-'));
    tempDirs.push(dataDir);

    const rbac = new ServerRbacStore(dataDir);
    const devLogin = rbac.authenticateByVerifiedEmail(
      'developer@example.invalid',
      'uid-dev-1',
      'Developer Utama',
      '127.0.0.1',
      'Vitest'
    );
    expect(devLogin.ok).toBe(true);

    const stagingLogin = rbac.authenticateByVerifiedEmail(
      'staging@example.invalid',
      'uid-staging-owner',
      'Owner Staging Cloud',
      '127.0.0.1',
      'Vitest'
    );
    expect(stagingLogin.ok).toBe(true);
    if (!stagingLogin.ok) return;

    expect(stagingLogin.user.email).toBe('staging@example.invalid');
    expect(stagingLogin.role.id).toBe('developer_it_support');

    const allUsers = rbac.listAllUsersForCloudSync();
    expect(allUsers.some((u) => u.email === 'developer@example.invalid')).toBe(true);
    expect(allUsers.some((u) => u.email === 'staging@example.invalid')).toBe(true);
  });
});
