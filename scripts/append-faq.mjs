#!/usr/bin/env node
// Append a "## 常見問題" section to a site's articles from content/<siteId>/faq.json ({ "<slug>": [{ q, a }] }).
// Reads the current body from Firestore (ADC) so admin edits are kept, writes through the article API
// (PATCH with expectedVersion, so term checks and version history apply), and mirrors the section
// into the matching content/<siteId>/*.md file. Articles that already have the section are skipped.
//
// Usage: node scripts/append-faq.mjs <siteId> [--dry-run]
// Env: FARM_API_URL, FARM_API_KEY (or ~/.farm-sites/api-key-local-script.txt); ADC for Firestore reads.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const HEADING = '## 常見問題';
const args = process.argv.slice(2);
const siteId = args.find((a) => !a.startsWith('--'));
const dryRun = args.includes('--dry-run');
if (!siteId) {
  console.error('usage: node scripts/append-faq.mjs <siteId> [--dry-run]');
  process.exit(2);
}

const contentDir = new URL(`../content/${siteId}/`, import.meta.url);
const faqs = JSON.parse(readFileSync(new URL('faq.json', contentDir), 'utf8'));
const API = process.env.FARM_API_URL ?? 'https://service.example.com';
const keyFile = join(homedir(), '.farm-sites', 'api-key-local-script.txt');
const KEY = process.env.FARM_API_KEY ?? (existsSync(keyFile) ? readFileSync(keyFile, 'utf8').trim() : '');
if (!KEY && !dryRun) {
  console.error(`missing API key: set FARM_API_KEY or create ${keyFile}`);
  process.exit(2);
}

const section = (items) => `${HEADING}\n\n${items.map((i) => `### ${i.q}\n\n${i.a}`).join('\n\n')}`;

// slug -> markdown file, from front matter
const files = new Map();
for (const f of readdirSync(contentDir).filter((n) => n.endsWith('.md'))) {
  const slug = /^slug:\s*(\S+)/m.exec(readFileSync(new URL(f, contentDir), 'utf8'))?.[1];
  if (slug) files.set(slug, new URL(f, contentDir));
}

initializeApp({ projectId: process.env.FIREBASE_PROJECT ?? 'demo-project' });
const snap = await getFirestore().collection('articles').where('siteId', '==', siteId).get();
let failed = 0;

for (const doc of snap.docs) {
  const a = doc.data();
  const items = faqs[a.slug];
  if (!items?.length) { console.log(`- ${a.slug}: no FAQ in faq.json`); continue; }
  if (a.bodyMarkdown.includes(HEADING)) { console.log(`- ${a.slug}: already has FAQ`); continue; }
  const body = `${a.bodyMarkdown.trimEnd()}\n\n${section(items)}\n`;
  if (dryRun) { console.log(`• ${a.slug} [${a.status}] +${items.length} Q`); continue; }

  const res = await fetch(`${API}/articles/${doc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': KEY },
    body: JSON.stringify({ bodyMarkdown: body, expectedVersion: a.version }),
  });
  const json = await res.json().catch(() => ({ message: res.statusText }));
  if (!res.ok) { failed++; console.error(`✗ ${a.slug}: ${res.status} ${json.code ?? ''} ${json.message ?? ''}`); continue; }
  const warn = json.data.termWarnings?.length ? ` ⚠ ${json.data.termWarnings.join('、')}` : '';
  console.log(`✓ ${a.slug} [${a.status}] v${json.data.version}${warn}`);

  const file = files.get(a.slug);
  if (file) {
    const src = readFileSync(file, 'utf8');
    if (!src.includes(HEADING)) writeFileSync(file, `${src.trimEnd()}\n\n${section(items)}\n`);
  }
}
process.exit(failed ? 1 : 0);
