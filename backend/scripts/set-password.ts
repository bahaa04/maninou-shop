import { createInterface } from 'node:readline/promises';
import { ADMIN_DOC, hashPassword, type AdminSecrets } from '../src/lib/auth.ts';
import { firestoreFrom } from '../src/lib/firestore.ts';

const env = process.env as Record<string, string>;
for (const k of ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY']) {
  if (!env[k] || env[k].includes('REPLACE')) {
    console.error(`${k} is missing in backend/.env`);
    process.exit(1);
  }
}

let password = process.argv[2];
if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  password = await rl.question('New admin password (10 characters or more): ');
  rl.close();
}
if (!password || password.length < 10) {
  console.error('The password needs at least 10 characters.');
  process.exit(1);
}

const db = firestoreFrom(env as never);
const current = await db.get<AdminSecrets>(ADMIN_DOC);
await db.commit([{ set: ADMIN_DOC, data: { passwordHash: await hashPassword(password), tokenVersion: (current?.tokenVersion ?? 0) + 1 } }]);
console.log(current ? 'Password changed. Every admin session has been signed out.' : 'Admin password set.');
