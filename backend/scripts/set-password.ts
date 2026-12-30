import { createInterface } from 'node:readline/promises';
import { ADMIN_DOCS, hashPassword, verifyPassword, type AdminAccount, type AdminSecrets } from '../src/lib/auth.ts';
import { firestoreFrom } from '../src/lib/firestore.ts';

const env = process.env as Record<string, string>;
for (const k of ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY']) {
  if (!env[k] || env[k].includes('REPLACE')) {
    console.error(`${k} is missing in backend/.env`);
    process.exit(1);
  }
}

const args: string[] = process.argv.slice(2);
const account: AdminAccount = args.includes('--developer') ? 'developer' : 'owner';
const other: AdminAccount = account === 'owner' ? 'developer' : 'owner';
const label = (a: AdminAccount) => (a === 'owner' ? 'shop owner' : 'developer');
const db = firestoreFrom(env as never);

if (args.includes('--remove')) {
  if (account !== 'developer') {
    console.error('Only the developer access can be removed.');
    process.exit(1);
  }
  await db.commit([{ delete: ADMIN_DOCS.developer }]);
  console.log('Developer access removed. Its sessions are signed out.');
  process.exit(0);
}

let password = args.find((a) => !a.startsWith('--'));
if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  password = await rl.question(`New ${label(account)} password (10 characters or more): `);
  rl.close();
}
if (!password || password.length < 10) {
  console.error('The password needs at least 10 characters.');
  process.exit(1);
}

const theirs = await db.get<AdminSecrets>(ADMIN_DOCS[other]);
if (theirs && (await verifyPassword(password, theirs.passwordHash))) {
  console.error(`Choose a password different from the ${label(other)}'s.`);
  process.exit(1);
}

const current = await db.get<AdminSecrets>(ADMIN_DOCS[account]);
await db.commit([{ set: ADMIN_DOCS[account], data: { passwordHash: await hashPassword(password), tokenVersion: (current?.tokenVersion ?? 0) + 1 } }]);
console.log(current ? `The ${label(account)} password changed. The ${label(account)}'s sessions have been signed out.` : `The ${label(account)} password is set.`);
