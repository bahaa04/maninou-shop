import type { Firestore } from './firestore.ts';

export interface AdminSecrets {
  passwordHash: string;
  tokenVersion: number;
}

export type AdminAccount = 'owner' | 'developer';

export const ADMIN_DOCS: Record<AdminAccount, string> = { owner: 'settings/admin', developer: 'settings/admin-developer' };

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

export async function signToken(secret: string, tokenVersion: number, account: AdminAccount = 'owner'): Promise<string> {
  const body = account === 'owner' ? { v: tokenVersion, iat: Date.now() } : { v: tokenVersion, a: account, iat: Date.now() };
  const payload = toB64(enc.encode(JSON.stringify(body)));
  return `${payload}.${toB64(await hmac(secret, payload))}`;
}

export async function readToken(secret: string, token: string): Promise<{ account: AdminAccount; version: number } | null> {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  try {
    if (!sameBytes(await hmac(secret, payload), fromB64(sig))) return null;
    const { v, a } = JSON.parse(new TextDecoder().decode(fromB64(payload))) as { v?: unknown; a?: unknown };
    if (typeof v !== 'number') return null;
    if (a === undefined) return { account: 'owner', version: v };
    return a === 'developer' ? { account: 'developer', version: v } : null;
  } catch {
    return null;
  }
}

const cachedVersions = new Map<AdminAccount, { v: number; until: number }>();

export async function currentTokenVersion(db: Firestore, account: AdminAccount): Promise<number | null> {
  const cached = cachedVersions.get(account);
  if (cached && cached.until > Date.now()) return cached.v;
  const doc = await db.get<AdminSecrets>(ADMIN_DOCS[account]);
  if (!doc) {
    cachedVersions.delete(account);
    return null;
  }
  cachedVersions.set(account, { v: doc.tokenVersion, until: Date.now() + 60_000 });
  return doc.tokenVersion;
}

export const forgetTokenVersion = (account: AdminAccount) => {
  cachedVersions.delete(account);
};

export async function sessionAccount(secret: string, db: Firestore, token: string): Promise<AdminAccount | null> {
  const session = token ? await readToken(secret, token) : null;
  if (!session) return null;
  return session.version === (await currentTokenVersion(db, session.account)) ? session.account : null;
}

export async function signIn(db: Firestore, password: string, owner: AdminSecrets): Promise<{ account: AdminAccount; tokenVersion: number } | null> {
  if (await verifyPassword(password, owner.passwordHash)) return { account: 'owner', tokenVersion: owner.tokenVersion };
  const developer = await db.get<AdminSecrets>(ADMIN_DOCS.developer);
  if (developer && (await verifyPassword(password, developer.passwordHash))) return { account: 'developer', tokenVersion: developer.tokenVersion };
  return null;
}
