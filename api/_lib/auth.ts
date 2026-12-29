import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { SignJWT, jwtVerify } from 'jose';

export const SESSION_COOKIE_NAME = 'bp_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 jours

function getJwtSecretBytes(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET manquant ou trop court (minimum 16 caractères).');
  }
  return new TextEncoder().encode(secret);
}

function sha256Digest(input: string): Buffer {
  return crypto.createHash('sha256').update(input, 'utf8').digest();
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = sha256Digest(a);
  const hashB = sha256Digest(b);
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyDashboardPassword(submittedPassword: string): boolean {
  const expected = process.env.DASHBOARD_PASSWORD;
  if (!expected) {
    return false;
  }
  return timingSafeStringEqual(submittedPassword, expected);
}

export async function signSessionToken(): Promise<string> {
  const secret = getJwtSecretBytes();
  return new SignJWT({ sub: 'admin', role: 'owner' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(secret);
}

export async function verifySessionToken(token: string): Promise<boolean> {
  try {
    const secret = getJwtSecretBytes();
    await jwtVerify(token, secret, { algorithms: ['HS256'] });
    return true;
  } catch {
    return false;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const val = part.slice(index + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

function isProductionEnv(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
}

export function buildSessionCookieHeader(token: string): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (isProductionEnv()) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookieHeader(): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
  ];
  if (isProductionEnv()) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export async function isAuthenticated(req: VercelRequest): Promise<boolean> {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return false;
  return verifySessionToken(token);
}

export async function requireAuth(req: VercelRequest, res: VercelResponse): Promise<boolean> {
  try {
    const ok = await isAuthenticated(req);
    if (!ok) {
      res.status(401).json({ error: 'Non authentifié. Veuillez vous connecter.' });
      return false;
    }
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur de configuration serveur';
    res.status(500).json({ error: message });
    return false;
  }
}

export function verifyCronAuth(req: VercelRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return false;
  const header = req.headers.authorization ?? '';
  return timingSafeStringEqual(header, `Bearer ${cronSecret}`);
}
