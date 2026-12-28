import type { Env } from '../env.ts';
import { hasValue } from '../env.ts';

const TURNSTILE_ACTION = 'order';
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const IP = /^[0-9a-fA-F.:]{3,45}$/;

export const turnstileOn = (env: Env) => hasValue(env.TURNSTILE_SITEKEY) && hasValue(env.TURNSTILE_SECRET);

export const turnstileSiteKey = (env: Env) => (turnstileOn(env) ? env.TURNSTILE_SITEKEY!.trim() : undefined);

export async function verifyTurnstile(env: Env, token: unknown, ip: string, hostname: string): Promise<boolean> {
  if (typeof token !== 'string' || token.length === 0 || token.length > 2048) return false;
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET!, response: token });
  if (IP.test(ip)) body.set('remoteip', ip);
  try {
    const res = await fetch(SITEVERIFY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body,
    });
    if (!res.ok) throw new Error(`siteverify ${res.status}`);
    const r = (await res.json()) as { success?: unknown; action?: unknown; hostname?: unknown };
    return r.success === true && r.action === TURNSTILE_ACTION && r.hostname === hostname;
  } catch (e) {
    console.error('turnstile', e instanceof Error ? e.message : e);
    return false;
  }
}
