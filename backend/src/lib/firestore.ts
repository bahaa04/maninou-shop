interface FirestoreConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

type Data = Record<string, unknown>;
interface Doc<T = Data> {
  id: string;
  data: T;
}

type Value =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: Value[] } }
  | { mapValue: { fields?: Record<string, Value> } };

type Op = '==' | '<' | '<=' | '>' | '>=' | 'in' | 'array-contains';
const OPS: Record<Op, string> = {
  '==': 'EQUAL',
  '<': 'LESS_THAN',
  '<=': 'LESS_THAN_OR_EQUAL',
  '>': 'GREATER_THAN',
  '>=': 'GREATER_THAN_OR_EQUAL',
  in: 'IN',
  'array-contains': 'ARRAY_CONTAINS',
};

interface Query {
  where?: [field: string, op: Op, value: unknown][];
  orderBy?: [field: string, dir: 'asc' | 'desc'][];
  limit?: number;
  startAfter?: unknown[];
}

export type Write =
  | { set: string; data: Data }
  | { create: string; data: Data }
  | { delete: string };

const SEGMENT = /^[A-Za-z0-9_-]{1,100}$/;

export class FirestoreError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function encode(v: unknown): Value {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  if (typeof v === 'object') return { mapValue: { fields: encodeFields(v as Data) } };
  throw new Error(`Cannot store ${typeof v} in Firestore`);
}

function encodeFields(o: Data): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = encode(v);
  return out;
}

function decode(v: Value): unknown {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(decode);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields ?? {});
  return null;
}

const decodeFields = (f: Record<string, Value>): Data =>
  Object.fromEntries(Object.entries(f).map(([k, v]) => [k, decode(v)]));

const tokens = new Map<string, { token: string; exp: number }>();

const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

function pemToDer(pem: string): Uint8Array {
  const text = pem.trim().replace(/^["']|["']$/g, '').replace(/\\n/g, '\n');
  const body = text
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '');
  if (body.length < 100) throw new Error('FIREBASE_PRIVATE_KEY is not a valid private key');
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
}

async function accessToken(cfg: FirestoreConfig): Promise<string> {
  const cached = tokens.get(cfg.clientEmail);
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;

  const now = Math.floor(Date.now() / 1000);
  const enc = new TextEncoder();
  const head = b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claim = b64url(
    enc.encode(
      JSON.stringify({
        iss: cfg.clientEmail,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      }),
    ),
  );
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(cfg.privateKey), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${head}.${claim}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${b64url(sig)}` }),
  });
  if (!res.ok) throw new FirestoreError(res.status, 'AUTH', `Google refused the service account (${res.status}): ${await res.text()}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  tokens.set(cfg.clientEmail, { token: json.access_token, exp: Date.now() + json.expires_in * 1000 });
  return json.access_token;
}

export class Firestore {
  readonly root: string;
  private readonly cfg: FirestoreConfig;

  constructor(cfg: FirestoreConfig) {
    this.cfg = cfg;
    this.root = `projects/${cfg.projectId}/databases/(default)/documents`;
  }

  private name(path: string) {
    const parts = path.split('/');
    if (parts.length % 2 !== 0 || !parts.every((p) => SEGMENT.test(p))) {
      throw new FirestoreError(400, 'INVALID_PATH', 'invalid document path');
    }
    return `${this.root}/${path}`;
  }

  private async call<T>(method: string, url: string, body?: unknown): Promise<T> {
    const res = await fetch(`https://firestore.googleapis.com/v1/${url}`, {
      method,
      headers: { Authorization: `Bearer ${await accessToken(this.cfg)}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 404 && method === 'GET') return null as T;
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: { status?: string; message?: string } };
      throw new FirestoreError(res.status, err.error?.status ?? 'UNKNOWN', err.error?.message ?? `Firestore ${res.status}`);
    }
    return (await res.json()) as T;
  }

  private toDoc<T>(d: { name: string; fields?: Record<string, Value> }): Doc<T> {
    return { id: d.name.slice(d.name.lastIndexOf('/') + 1), data: decodeFields(d.fields ?? {}) as T };
  }

  async get<T = Data>(path: string): Promise<T | null> {
    const d = await this.call<{ name: string; fields?: Record<string, Value> } | null>('GET', this.name(path));
    return d ? this.toDoc<T>(d).data : null;
  }

  async getAll<T = Data>(paths: string[], tx?: string): Promise<Map<string, T | null>> {
    const out = new Map<string, T | null>(paths.map((p) => [p, null]));
    if (!paths.length) return out;
    const res = await this.call<{ found?: { name: string; fields?: Record<string, Value> }; missing?: string }[]>(
      'POST',
      `${this.root}:batchGet`,
      { documents: paths.map((p) => this.name(p)), ...(tx ? { transaction: tx } : {}) },
    );
    for (const r of res) if (r.found) out.set(r.found.name.slice(this.root.length + 1), this.toDoc<T>(r.found).data);
    return out;
  }

  private structured(collection: string, q: Query) {
    const filters = (q.where ?? []).map(([field, op, value]) => ({
      fieldFilter: { field: { fieldPath: field }, op: OPS[op], value: encode(value) },
    }));
    return {
      from: [{ collectionId: collection }],
      ...(filters.length === 1 ? { where: filters[0] } : filters.length ? { where: { compositeFilter: { op: 'AND', filters } } } : {}),
      ...(q.orderBy ? { orderBy: q.orderBy.map(([f, d]) => ({ field: { fieldPath: f }, direction: d === 'desc' ? 'DESCENDING' : 'ASCENDING' })) } : {}),
      ...(q.startAfter ? { startAt: { values: q.startAfter.map(encode), before: false } } : {}),
      ...(q.limit ? { limit: q.limit } : {}),
    };
  }

  async query<T = Data>(collection: string, q: Query = {}): Promise<Doc<T>[]> {
    const res = await this.call<{ document?: { name: string; fields?: Record<string, Value> } }[]>('POST', `${this.root}:runQuery`, {
      structuredQuery: this.structured(collection, q),
    });
    return res.filter((r) => r.document).map((r) => this.toDoc<T>(r.document!));
  }

  async count(collection: string, q: Query = {}): Promise<number> {
    const res = await this.call<{ result?: { aggregateFields?: { n?: Value } } }[]>('POST', `${this.root}:runAggregationQuery`, {
      structuredAggregationQuery: { structuredQuery: this.structured(collection, q), aggregations: [{ alias: 'n', count: {} }] },
    });
    const n = res[0]?.result?.aggregateFields?.n;
    return n ? Number(decode(n)) : 0;
  }

  private toWrite(w: Write) {
    if ('delete' in w) return { delete: this.name(w.delete) };
    if ('create' in w) return { update: { name: this.name(w.create), fields: encodeFields(w.data) }, currentDocument: { exists: false } };
    return { update: { name: this.name(w.set), fields: encodeFields(w.data) } };
  }

  async commit(writes: Write[], tx?: string): Promise<void> {
    if (!writes.length && !tx) return;
    await this.call('POST', `${this.root}:commit`, { writes: writes.map((w) => this.toWrite(w)), ...(tx ? { transaction: tx } : {}) });
  }

  async transaction<R>(fn: (tx: string) => Promise<{ writes: Write[]; result: R }>, attempts = 5): Promise<R> {
    let retry: string | undefined;
    for (let i = 1; ; i++) {
      const { transaction: tx } = await this.call<{ transaction: string }>('POST', `${this.root}:beginTransaction`, {
        options: { readWrite: retry ? { retryTransaction: retry } : {} },
      });
      try {
        const { writes, result } = await fn(tx);
        await this.commit(writes, tx);
        return result;
      } catch (e) {
        const contention = e instanceof FirestoreError && (e.code === 'ABORTED' || e.status === 409);
        if (!contention) await this.call('POST', `${this.root}:rollback`, { transaction: tx }).catch(() => {});
        if (!contention || i >= attempts) throw e;
        retry = tx;
        await new Promise((r) => setTimeout(r, 40 * i + Math.random() * 60));
      }
    }
  }
}

export const firestoreFrom = (env: {
  FIREBASE_PROJECT_ID: string;
  FIREBASE_CLIENT_EMAIL: string;
  FIREBASE_PRIVATE_KEY: string;
}) =>
  new Firestore({
    projectId: env.FIREBASE_PROJECT_ID,
    clientEmail: env.FIREBASE_CLIENT_EMAIL,
    privateKey: env.FIREBASE_PRIVATE_KEY,
  });
