import { writeFileSync } from 'node:fs';
import { firestoreFrom } from '../src/lib/firestore.ts';
import { yalidine, yalidineReady } from '../src/lib/yalidine.ts';

const FROM = 34;
const env = process.env as Record<string, string>;
if (!yalidineReady(env)) {
  console.error('YALIDINE_API_ID and YALIDINE_API_TOKEN are missing in backend/.env');
  process.exit(1);
}
for (const k of ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY']) {
  if (!env[k] || env[k].includes('REPLACE')) {
    console.error(`${k} is missing in backend/.env`);
    process.exit(1);
  }
}

const db = firestoreFrom(env as never);
let calls = 0;
const get = async <T>(path: string) => {
  calls++;
  return yalidine<T>(db, env, path, { maxWaitMs: 30 * 60_000 });
};

interface Page<T> {
  has_more: boolean;
  data: T[];
}

async function all<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; ; page++) {
    const res = await get<Page<T>>(`${path}?page_size=1000&page=${page}`);
    out.push(...res.data);
    if (!res.has_more) return out;
  }
}

interface ApiWilaya {
  id: number;
  name: string;
}
interface ApiCommune {
  id: number;
  name: string;
  wilaya_id: number;
  is_deliverable: number | boolean;
}
interface ApiCenter {
  center_id: number;
  name: string;
  address: string;
  commune_id: number;
  wilaya_id: number;
}
interface ApiFees {
  per_commune?: Record<string, { express_home: number | null; express_desk: number | null }>;
}

const wilayas = (await all<ApiWilaya>('wilayas/')).sort((a, b) => a.id - b.id);
const communes = await all<ApiCommune>('communes/');
const centers = await all<ApiCenter>('centers/');
const fees = new Map<number, NonNullable<ApiFees['per_commune']>>();
for (const w of wilayas) {
  fees.set(w.id, (await get<ApiFees>(`fees/?from_wilaya_id=${FROM}&to_wilaya_id=${w.id}`)).per_commune ?? {});
  process.stdout.write('.');
}
process.stdout.write('\n');

const rows = communes
  .map((c) => {
    const f = fees.get(c.wilaya_id)?.[String(c.id)];
    const home = f?.express_home ?? null;
    const desk = f?.express_desk ?? null;
    return { id: c.id, name: c.name.trim(), wilaya: c.wilaya_id, served: Boolean(c.is_deliverable) && home !== null, home: home ?? 0, desk: desk ?? 0, hasDesk: desk !== null };
  })
  .sort((a, b) => a.wilaya - b.wilaya || a.id - b.id);
const byId = new Map(rows.map((r) => [r.id, r]));
const offices = centers
  .filter((o) => byId.get(o.commune_id)?.hasDesk)
  .map((o) => ({ id: o.center_id, name: o.name.trim(), address: o.address.trim(), commune: o.commune_id, wilaya: o.wilaya_id }))
  .sort((a, b) => a.id - b.id);

const prices = [...rows.filter((r) => r.served).map((r) => r.home), ...offices.map((o) => byId.get(o.commune)!.desk)];
const range = { min: Math.min(...prices), max: Math.max(...prices) };

const s = JSON.stringify;
const out = [
  'export interface YalidineCommune {',
  '  id: number;',
  '  name: string;',
  '  wilaya: number;',
  '  served: boolean;',
  '  home: number;',
  '  desk: number;',
  '}',
  '',
  'export interface YalidineOffice {',
  '  id: number;',
  '  name: string;',
  '  address: string;',
  '  commune: number;',
  '  wilaya: number;',
  '}',
  '',
  `export const YALIDINE_FROM = ${FROM};`,
  '',
  'export const YALIDINE_WILAYAS: Record<number, string> = {',
  ...wilayas.map((w) => `  ${w.id}: ${s(w.name.trim())},`),
  '};',
  '',
  'export const COMMUNES: YalidineCommune[] = [',
  ...rows.map((r) => `  { id: ${r.id}, name: ${s(r.name)}, wilaya: ${r.wilaya}, served: ${r.served}, home: ${r.home}, desk: ${r.desk} },`),
  '];',
  '',
  'export const OFFICES: YalidineOffice[] = [',
  ...offices.map((o) => `  { id: ${o.id}, name: ${s(o.name)}, address: ${s(o.address)}, commune: ${o.commune}, wilaya: ${o.wilaya} },`),
  '];',
  '',
].join('\n');

writeFileSync('../frontend/src/data/yalidine.ts', out);
writeFileSync('../frontend/src/data/deliveryRange.ts', `export const DELIVERY_RANGE = { min: ${range.min}, max: ${range.max} } as const;\n`);
console.log(
  `${wilayas.length} wilayas, ${rows.length} communes (${rows.filter((r) => r.served).length} served), ${offices.length} offices, prices ${range.min}-${range.max} DA, ${calls} Yalidine calls.`,
);
