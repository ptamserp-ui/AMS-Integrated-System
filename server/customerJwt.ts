import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const CUSTOMER_JWT_ISSUER = 'ams-ecommerce';
export const CUSTOMER_ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 menit

export interface CustomerJwtPayload {
  sub: string;
  role: 'customer';
  email: string;
  uid: string;
  sid: string;
  authTime: number;
  typ: 'access';
  iss: typeof CUSTOMER_JWT_ISSUER;
  iat: number;
  exp: number;
}

export interface SignedCustomerAccessToken {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  expiresAt: number;
}

export type VerifyCustomerJwtResult =
  | { ok: true; payload: CustomerJwtPayload }
  | { ok: false; reason: 'expired' | 'invalid' };

const HEADER_B64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');

function signSegment(input: string, secret: Buffer): string {
  return crypto.createHmac('sha256', secret).update(input).digest('base64url');
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Memuat atau membuat secret HMAC khusus JWT customer dengan domain separation
 * agar token customer tidak pernah dapat digunakan pada endpoint RBAC karyawan ERP.
 */
export function resolveCustomerJwtSecret(dataDir?: string): Buffer {
  const explicit = process.env.CUSTOMER_JWT_SECRET?.trim();
  if (explicit && explicit.length >= 32) {
    return crypto.createHmac('sha256', explicit).update('ams-customer-jwt-v1').digest();
  }
  const sessionSecret = process.env.SESSION_SECRET?.trim();
  if (sessionSecret && sessionSecret.length >= 16) {
    return crypto.createHmac('sha256', sessionSecret).update('ams-customer-jwt-v1').digest();
  }
  if (dataDir) {
    const secretFile = path.join(dataDir, '.customer-jwt-secret');
    try {
      if (fs.existsSync(secretFile)) {
        const existing = fs.readFileSync(secretFile, 'utf8').trim();
        if (existing.length >= 32) {
          return crypto.createHmac('sha256', existing).update('ams-customer-jwt-v1').digest();
        }
      }
      fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
      const generated = crypto.randomBytes(48).toString('base64url');
      fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
      return crypto.createHmac('sha256', generated).update('ams-customer-jwt-v1').digest();
    } catch {
      // Fallback ke secret memori proses jika direktori tidak dapat ditulis
    }
  }
  return crypto.randomBytes(32);
}

export function signCustomerAccessToken(
  claims: { sub: string; email: string; uid: string; sid: string; authTime: number },
  secret: Buffer,
  nowMs = Date.now(),
  ttlSeconds = CUSTOMER_ACCESS_TOKEN_TTL_SECONDS
): SignedCustomerAccessToken {
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + ttlSeconds;
  const payload: CustomerJwtPayload = {
    sub: claims.sub,
    role: 'customer',
    email: claims.email.toLowerCase(),
    uid: claims.uid,
    sid: claims.sid,
    authTime: claims.authTime,
    typ: 'access',
    iss: CUSTOMER_JWT_ISSUER,
    iat,
    exp
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${HEADER_B64}.${payloadB64}`;
  const sig = signSegment(signingInput, secret);
  return {
    accessToken: `${signingInput}.${sig}`,
    tokenType: 'Bearer',
    expiresIn: ttlSeconds,
    expiresAt: exp * 1000
  };
}

export function verifyCustomerAccessToken(
  token: string,
  secret: Buffer,
  nowMs = Date.now()
): VerifyCustomerJwtResult {
  if (typeof token !== 'string' || token.length < 20 || token.length > 4096) {
    return { ok: false, reason: 'invalid' };
  }
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'invalid' };
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return { ok: false, reason: 'invalid' };

  let header: unknown;
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  if (!header || typeof header !== 'object' || (header as Record<string, unknown>).alg !== 'HS256' || (header as Record<string, unknown>).typ !== 'JWT') {
    return { ok: false, reason: 'invalid' };
  }

  const expectedSig = signSegment(`${headerB64}.${payloadB64}`, secret);
  if (!timingSafeEqualStr(sigB64, expectedSig)) {
    return { ok: false, reason: 'invalid' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'invalid' };
  }
  const p = parsed as Record<string, unknown>;
  if (
    p.iss !== CUSTOMER_JWT_ISSUER ||
    p.typ !== 'access' ||
    p.role !== 'customer' ||
    typeof p.sub !== 'string' || !p.sub ||
    typeof p.email !== 'string' || !p.email ||
    typeof p.uid !== 'string' || !p.uid ||
    typeof p.sid !== 'string' || !/^[a-f0-9]{64}$/.test(p.sid) ||
    typeof p.authTime !== 'number' || !Number.isFinite(p.authTime) ||
    typeof p.iat !== 'number' || !Number.isFinite(p.iat) ||
    typeof p.exp !== 'number' || !Number.isFinite(p.exp)
  ) {
    return { ok: false, reason: 'invalid' };
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (p.exp <= nowSec) {
    return { ok: false, reason: 'expired' };
  }
  if (p.iat > nowSec + 60) {
    return { ok: false, reason: 'invalid' };
  }

  return { ok: true, payload: p as unknown as CustomerJwtPayload };
}

export function extractBearerToken(authHeader?: string): string {
  if (typeof authHeader !== 'string') return '';
  const match = /^Bearer\s+([^\s]+)$/i.exec(authHeader.trim());
  return match?.[1] ?? '';
}
