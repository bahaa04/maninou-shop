import type { Firestore } from './firestore.ts';

export interface AdminSecrets {
  passwordHash: string;
  tokenVersion: number;
}

export const ADMIN_DOC = 'settings/admin';

const ITERATIONS = 40_000;
const enc = new TextEncoder();

const toB64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${toB64(salt)}$${toB64(await pbkdf2(password, salt, ITERATIONS))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, iter, salt, hash] = stored.split('$');
  if (scheme !== 'pbkdf2' || !iter || !salt || !hash) return false;
  return sameBytes(await pbkdf2(password, fromB64(salt), Number(iter)), fromB64(hash));
}

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

export async function signToken(secret: string, tokenVersion: number): Promise<string> {
  const payload = toB64(enc.encode(JSON.stringify({ v: tokenVersion, iat: Date.now() })));
  return `${payload}.${toB64(await hmac(secret, payload))}`;
}

export async function readToken(secret: string, token: string): Promise<number | null> {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  try {
    if (!sameBytes(await hmac(secret, payload), fromB64(sig))) return null;
    const { v } = JSON.parse(new TextDecoder().decode(fromB64(payload))) as { v: number };
    return typeof v === 'number' ? v : null;
  } catch {
    return null;
  }
}

let cachedVersion: { v: number; until: number } | undefined;

export async function currentTokenVersion(db: Firestore): Promise<number | null> {
  if (cachedVersion && cachedVersion.until > Date.now()) return cachedVersion.v;
  const doc = await db.get<AdminSecrets>(ADMIN_DOC);
  if (!doc) return null;
  cachedVersion = { v: doc.tokenVersion, until: Date.now() + 60_000 };
  return doc.tokenVersion;
}

export const forgetTokenVersion = () => {
  cachedVersion = undefined;
};
