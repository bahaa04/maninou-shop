import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const values = parseEnv(readFileSync('.env', 'utf8')) as Record<string, string>;
const secrets = Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim() && !v.includes('REPLACE')));
const skipped = Object.keys(values).filter((k) => !(k in secrets));

if (!Object.keys(secrets).length) {
  console.error('Nothing to upload: fill in backend/.env first.');
  process.exit(1);
}

const file = join(tmpdir(), `maninou-secrets-${process.pid}.json`);
writeFileSync(file, JSON.stringify(secrets), { mode: 0o600 });
try {
  execFileSync('npx', ['wrangler', 'secret', 'bulk', file], { stdio: 'inherit', shell: process.platform === 'win32' });
  console.log(`Uploaded: ${Object.keys(secrets).join(', ')}`);
  if (skipped.length) console.log(`Skipped (empty or placeholder): ${skipped.join(', ')}`);
} finally {
  rmSync(file, { force: true });
}
