import { hasValue } from '../env.ts';
import type { Firestore } from './firestore.ts';

const YALIDINE_API = 'https://api.yalidine.app/v1/';
const QUOTA_DOC = 'yalidine/quota';
const LIMITS = { second: 4, minute: 45, hour: 900, day: 9000 } as const;

const S = 1000;
const M = 60_000;
const H = 3_600_000;
const D = 86_400_000;
const MARGIN = 50;

interface Quota {
  recent: number[];
  minutes: Record<string, number>;
  hours: Record<string, number>;
  blockedUntil?: number;
}

export interface YalidineKeys {
  YALIDINE_API_ID?: string;
  YALIDINE_API_TOKEN?: string;
}

export const yalidineReady = (env: YalidineKeys) => hasValue(env.YALIDINE_API_ID) && hasValue(env.YALIDINE_API_TOKEN);

export class YalidineBusyError extends Error {
  readonly waitMs: number;
  constructor(waitMs: number) {
    super('yalidine-busy');
    this.waitMs = waitMs;
  }
}

export class YalidineError extends Error {
  readonly status: number;
  readonly uncertain: boolean;
  constructor(status: number, message: string, uncertain = false) {
    super(message);
    this.status = status;
    this.uncertain = uncertain;
  }
}

const keepBuckets = (buckets: Record<string, number>, span: number, size: number, now: number) =>
  Object.fromEntries(Object.entries(buckets).filter(([k, n]) => (Number(k) + 1) * size > now - span && n > 0));

function bucketWait(buckets: Record<string, number>, limit: number, span: number, size: number, now: number) {
  const keys = Object.keys(buckets)
    .map(Number)
    .sort((a, b) => a - b);
  let total = keys.reduce((a, k) => a + buckets[k], 0);
  if (total < limit) return 0;
  for (const k of keys) {
    total -= buckets[k];
    if (total < limit) return (k + 1) * size + span - now + MARGIN;
  }
  return span;
}

function reserve(saved: Quota | null, now: number): { quota: Quota; wait: number } {
  const recent = (saved?.recent ?? []).filter((t) => t > now - M).sort((a, b) => a - b);
  const minutes = keepBuckets(saved?.minutes ?? {}, H, M, now);
  const hours = keepBuckets(saved?.hours ?? {}, D, H, now);
  const blockedUntil = saved?.blockedUntil && saved.blockedUntil > now ? saved.blockedUntil : undefined;
  const inSecond = recent.filter((t) => t > now - S);
  const wait = Math.max(
    blockedUntil ? blockedUntil - now : 0,
    inSecond.length >= LIMITS.second ? inSecond[inSecond.length - LIMITS.second] + S - now + MARGIN : 0,
    recent.length >= LIMITS.minute ? recent[recent.length - LIMITS.minute] + M - now + MARGIN : 0,
    bucketWait(minutes, LIMITS.hour, H, M, now),
    bucketWait(hours, LIMITS.day, D, H, now),
  );
  const base = { recent, minutes, hours, ...(blockedUntil ? { blockedUntil } : {}) };
  if (wait > 0) return { quota: base, wait: Math.ceil(wait) };
  const mk = String(Math.floor(now / M));
  const hk = String(Math.floor(now / H));
  return {
    quota: { ...base, recent: [...recent, now], minutes: { ...minutes, [mk]: (minutes[mk] ?? 0) + 1 }, hours: { ...hours, [hk]: (hours[hk] ?? 0) + 1 } },
    wait: 0,
  };
}

const HEADER_FLOORS: [string, number, number][] = [
  ['second-quota-left', S, 1],
  ['minute-quota-left', M, 3],
  ['hour-quota-left', H, 20],
  ['day-quota-left', D, 100],
];

function blockFromHeaders(headers: Headers, status: number, now: number): number {
  let until = 0;
  for (const [name, span, floor] of HEADER_FLOORS) {
    const raw = headers.get(name) ?? headers.get(`x-${name}`);
    if (raw === null || raw.trim() === '') continue;
    const left = Number(raw);
    if (Number.isFinite(left) && left <= floor) until = Math.max(until, now + span);
  }
  if (status === 429) {
    const retry = Number(headers.get('retry-after'));
    until = Math.max(until, now + (Number.isFinite(retry) && retry > 0 ? retry * S : M));
  }
  return until;
}

async function takeSlot(db: Firestore): Promise<number> {
  return db.transaction<number>(async (tx) => {
    const docs = await db.getAll<Quota>([QUOTA_DOC], tx);
    const { quota, wait } = reserve(docs.get(QUOTA_DOC) ?? null, Date.now());
    return { writes: wait ? [] : [{ set: QUOTA_DOC, data: { ...quota } }], result: wait };
  });
}

async function blockUntil(db: Firestore, until: number) {
  await db.transaction<void>(async (tx) => {
    const docs = await db.getAll<Quota>([QUOTA_DOC], tx);
    const saved = docs.get(QUOTA_DOC);
    if ((saved?.blockedUntil ?? 0) >= until) return { writes: [], result: undefined };
    const quota = { recent: saved?.recent ?? [], minutes: saved?.minutes ?? {}, hours: saved?.hours ?? {}, blockedUntil: until };
    return { writes: [{ set: QUOTA_DOC, data: { ...quota } }], result: undefined };
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function errorMessage(text: string) {
  try {
    const j = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
    return (typeof j.error === 'string' ? j.error : j.error?.message) ?? j.message;
  } catch {
    return undefined;
  }
}

interface YalidineCall {
  method?: 'GET' | 'POST' | 'DELETE';
  body?: unknown;
  maxWaitMs?: number;
}

export async function yalidine<T>(db: Firestore, env: YalidineKeys, path: string, { method = 'GET', body, maxWaitMs = 5000 }: YalidineCall = {}): Promise<T> {
  if (!yalidineReady(env)) throw new YalidineError(503, 'yalidine-off');
  let budget = maxWaitMs;
  for (;;) {
    const wait = await takeSlot(db);
    if (!wait) break;
    if (wait > budget) throw new YalidineBusyError(wait);
    budget -= wait;
    await sleep(wait);
  }
  let res: Response;
  try {
    res = await fetch(`${YALIDINE_API}${path}`, {
      method,
      headers: {
        'X-API-ID': env.YALIDINE_API_ID!.trim(),
        'X-API-TOKEN': env.YALIDINE_API_TOKEN!.trim(),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new YalidineError(502, 'yalidine-unreachable', method !== 'GET');
  }
  const until = blockFromHeaders(res.headers, res.status, Date.now());
  if (until) await blockUntil(db, until).catch((e) => console.error('yalidine quota', e));
  const text = await res.text();
  if (res.status === 429) throw new YalidineBusyError(Math.max(until - Date.now(), S));
  if (!res.ok) throw new YalidineError(res.status, errorMessage(text) ?? `yalidine-${res.status}`);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new YalidineError(502, 'yalidine-bad-response');
  }
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const MOVING = new Set(
  [
    'Ramassé',
    'Expédié',
    'Centre',
    'En localisation',
    'En transit',
    'Vers Wilaya',
    'Reçu à Wilaya',
    'Transfert',
    'Vers Station',
    'En station',
    'Prêt pour livreur',
    'Dispatché',
    'Sorti en livraison',
    'En attente du client',
    'En attente',
    'Tentative échouée',
    'Echèc livraison',
    'En alerte',
    'Alerte résolue',
    'Bloqué',
    'Débloqué',
  ].map(fold),
);

export function orderStatusFor(yalidineStatus: string): 'shipped' | 'delivered' | 'returned' | null {
  const s = fold(yalidineStatus);
  if (s === 'livre') return 'delivered';
  if (s === 'retourne au vendeur') return 'returned';
  if (MOVING.has(s) || s.startsWith('retour')) return 'shipped';
  return null;
}
