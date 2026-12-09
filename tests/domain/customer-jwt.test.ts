import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { once } from 'node:events';
import express from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CUSTOMER_ACCESS_TOKEN_TTL_SECONDS,
  CUSTOMER_JWT_ISSUER,
  resolveCustomerJwtSecret,
  signCustomerAccessToken,
  verifyCustomerAccessToken
} from '../../server/customerJwt';
import { ServerCustomerStore, type CustomerIdentity } from '../../server/customerStore';
import { createCustomerRouter, CUSTOMER_ACCESS_COOKIE, CUSTOMER_COOKIE } from '../../server/customerRoutes';
import type { CustomerIdentityService, CustomerIdentityState } from '../../server/customerAuth';
import type { CustomerPortalStatus } from '../../src/types/customerPortal';

describe('customer JWT authentication (Sign Up, Sign In, Bearer, Refresh, Sign Out)', () => {
  let dir: string;
  let server: Server | undefined;
  let baseUrl: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ams-customer-jwt-'));
  });

  afterEach(async () => {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server!.close((err) => (err ? reject(err) : resolve())));
      server = undefined;
    }
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('signs and verifies HS256 JWT access tokens with customer role claim and rejects tampered or expired tokens', () => {
    const secret = resolveCustomerJwtSecret(dir);
    const sid = crypto.createHash('sha256').update('sample-session').digest('hex');
    const now = Date.parse('2026-12-09T10:00:00Z');

    const signed = signCustomerAccessToken(
      { sub: 'cust-123', email: 'Buyer@Example.test', uid: 'fb-uid-1', sid, authTime: now },
      secret,
      now
    );

    expect(signed.tokenType).toBe('Bearer');
    expect(signed.expiresIn).toBe(CUSTOMER_ACCESS_TOKEN_TTL_SECONDS);

    const verified = verifyCustomerAccessToken(signed.accessToken, secret, now + 60_000);
    expect(verified.ok).toBe(true);
    if (verified.ok) {
      expect(verified.payload.sub).toBe('cust-123');
      expect(verified.payload.role).toBe('customer');
      expect(verified.payload.email).toBe('buyer@example.test');
      expect(verified.payload.iss).toBe(CUSTOMER_JWT_ISSUER);
      expect(verified.payload.typ).toBe('access');
    }

    // Tampered payload rejected
    const parts = signed.accessToken.split('.');
    const tamperedPayload = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8')), role: 'admin' })
    ).toString('base64url');
    const tampered = `${parts[0]}.${tamperedPayload}.${parts[2]}`;
    expect(verifyCustomerAccessToken(tampered, secret, now + 60_000)).toEqual({ ok: false, reason: 'invalid' });

    // Expired token rejected with reason='expired'
    const expired = verifyCustomerAccessToken(signed.accessToken, secret, now + (CUSTOMER_ACCESS_TOKEN_TTL_SECONDS + 5) * 1000);
    expect(expired).toEqual({ ok: false, reason: 'expired' });

    // Secret persists across reloads in dataDir
    expect(resolveCustomerJwtSecret(dir).equals(secret)).toBe(true);
  });

  it('issues JWT on verified Sign Up, authenticates via Authorization Bearer, refreshes via HttpOnly cookie, and revokes on Sign Out', async () => {
    const store = new ServerCustomerStore(dir);
    const jwtSecret = resolveCustomerJwtSecret(dir);
    const identity: CustomerIdentity = {
      uid: 'google-uid-99',
      email: 'pelanggan@klinik.test',
      emailVerified: true,
      authTime: Date.now()
    };
    const state: CustomerIdentityState = {
      email: identity.email,
      emailVerified: true,
      disabled: false,
      validAfter: 0
    };
    const service: CustomerIdentityService = {
      available: () => true,
      verify: vi.fn(async () => identity),
      read: vi.fn(async () => state),
      signIn: vi.fn(async () => 'firebase-id-token'),
      sendVerification: vi.fn(async () => undefined),
      revoke: vi.fn(async () => undefined)
    };
    const status = (): CustomerPortalStatus => ({
      enabled: true,
      authAvailable: true,
      registrationAvailable: true,
      privacyUrl: '/kebijakan-privasi',
      termsUrl: '/syarat-layanan',
      privacyVersion: '2026-12-v1',
      firebase: null
    });

    const app = express();
    app.use('/api/customer', createCustomerRouter({ store, identity: service, status, jwtSecret }));
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // 1. Sign Up (verified Google identity) -> langsung mengembalikan JWT Access Token + HttpOnly cookies
    const regRes = await fetch(`${baseUrl}/api/customer/auth/daftar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({
        idToken: 'google-id-token',
        username: 'klinik.sehat',
        nama: 'Dr. Rina',
        telepon: '081234567890',
        perusahaan: 'Klinik Sehat',
        privacyAccepted: true,
        privacyVersion: '2026-12-v1'
      })
    });
    expect(regRes.status).toBe(201);
    const regBody = (await regRes.json()) as { account: { id: string }; accessToken?: string; tokenType?: string; expiresIn?: number };
    expect(regBody.accessToken).toBeTruthy();
    expect(regBody.tokenType).toBe('Bearer');
    expect(regBody.expiresIn).toBe(CUSTOMER_ACCESS_TOKEN_TTL_SECONDS);

    const setCookies = regRes.headers.getSetCookie();
    const refreshCookie = setCookies.find((c) => c.startsWith(`${CUSTOMER_COOKIE}=`))?.split(';')[0] ?? '';
    const accessCookie = setCookies.find((c) => c.startsWith(`${CUSTOMER_ACCESS_COOKIE}=`))?.split(';')[0] ?? '';
    expect(refreshCookie).toContain(`${CUSTOMER_COOKIE}=`);
    expect(accessCookie).toContain(`${CUSTOMER_ACCESS_COOKIE}=`);

    // 2. Permintaan terproteksi dengan header Authorization: Bearer <accessToken> (tanpa cookie)
    const meWithBearer = await fetch(`${baseUrl}/api/customer/auth/saya`, {
      headers: { Authorization: `Bearer ${regBody.accessToken}` }
    });
    expect(meWithBearer.status).toBe(200);
    const meBody = (await meWithBearer.json()) as { account: { id: string } };
    expect(meBody.account.id).toBe(regBody.account.id);

    // 3. Bearer token palsu ditolak 401 INVALID_TOKEN
    const meInvalid = await fetch(`${baseUrl}/api/customer/auth/saya`, {
      headers: { Authorization: 'Bearer token.palsu.invalid' }
    });
    expect(meInvalid.status).toBe(401);

    // 4. Refresh Access Token menggunakan HttpOnly Refresh Token Cookie
    const refreshRes = await fetch(`${baseUrl}/api/customer/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl, Cookie: refreshCookie },
      body: '{}'
    });
    expect(refreshRes.status).toBe(200);
    const refreshBody = (await refreshRes.json()) as { accessToken?: string; account: { id: string } };
    expect(refreshBody.accessToken).toBeTruthy();
    expect(refreshBody.account.id).toBe(regBody.account.id);

    // 5. Sign Out mencabut sesi sehingga Bearer JWT sebelumnya langsung ditolak 401 dan refresh gagal
    const outRes = await fetch(`${baseUrl}/api/customer/auth/keluar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl, Cookie: refreshCookie },
      body: '{}'
    });
    expect(outRes.status).toBe(200);

    const afterLogoutMe = await fetch(`${baseUrl}/api/customer/auth/saya`, {
      headers: { Authorization: `Bearer ${refreshBody.accessToken}` }
    });
    expect(afterLogoutMe.status).toBe(401);

    const afterLogoutRefresh = await fetch(`${baseUrl}/api/customer/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl, Cookie: refreshCookie },
      body: '{}'
    });
    expect(afterLogoutRefresh.status).toBe(401);
  });
});
