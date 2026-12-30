import type { Env } from '../env.ts';
import { hasValue } from '../env.ts';

const KEY = 'site-control';
const CACHE_MS = 10_000;
let cache: { disabled: boolean; until: number } | undefined;

export const siteControlConfigured = (env: Env) => hasValue(env.SITE_CONTROL_SECRET);

export async function siteDisabled(env: Env): Promise<boolean> {
  if (cache && cache.until > Date.now()) return cache.disabled;
  let disabled = false;
  try {
    const v = (await env.CATALOG.get(KEY, 'json')) as { disabled?: boolean } | null;
    disabled = v?.disabled === true;
  } catch {
    disabled = false;
  }
  cache = { disabled, until: Date.now() + CACHE_MS };
  return disabled;
}

export async function setSiteDisabled(env: Env, disabled: boolean): Promise<void> {
  await env.CATALOG.put(KEY, JSON.stringify({ disabled, at: Date.now() }));
  cache = { disabled, until: Date.now() + CACHE_MS };
}

export function siteControlAuthorized(env: Env, authHeader: string | undefined): boolean {
  const secret = env.SITE_CONTROL_SECRET?.trim();
  if (!secret) return false;
  const token = (authHeader ?? '').replace(/^Bearer\s+/i, '').trim();
  const enc = new TextEncoder();
  const a = enc.encode(token);
  const b = enc.encode(secret);
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
