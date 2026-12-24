#!/usr/bin/env node
// Add or remove admin allowlist entries (admins/{email}) using Application Default Credentials.
// Usage: node scripts/set-admins.mjs add demo-478abec743@example.com demo-48232851fe@example.com | remove demo-478abec743@example.com | list
import { createRequire } from 'node:module';
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

initializeApp({ projectId: process.env.FIREBASE_PROJECT ?? 'demo-project' });
const db = getFirestore();
const [cmd, ...emails] = process.argv.slice(2);

if (cmd === 'add') {
  for (const e of emails) await db.doc(`admins/${e.toLowerCase()}`).set({ role: 'owner', addedAt: new Date().toISOString() });
} else if (cmd === 'remove') {
  for (const e of emails) await db.doc(`admins/${e.toLowerCase()}`).delete();
} else if (cmd !== 'list') {
  console.error('usage: node scripts/set-admins.mjs add|remove <email>... | list');
  process.exit(2);
}
console.log('admins:', (await db.collection('admins').get()).docs.map((d) => d.id).join(', ') || '(none)');
