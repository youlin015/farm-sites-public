#!/usr/bin/env node
// Attach cover images from sites/<siteId>/covers/ to that site's articles via the article API.
//
// Usage:
//   node scripts/attach-covers.mjs <siteId> [--dry-run]
// Reads sites/<siteId>/covers/covers.json ({ "<slug>": "<alt text>" }); the image must exist as
// sites/<siteId>/covers/<slug>.webp and be deployed (served at <site.url>/covers/<slug>.webp).
// Re-running is safe: it sets the same coverImage again (bumps the article version).
// Env: FARM_API_URL, FARM_API_KEY (or ~/.farm-sites/api-key-local-script.txt), same as import-articles.mjs.
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const siteId = args.find((a) => !a.startsWith('--'));
const dryRun = args.includes('--dry-run');
if (!siteId) {
  console.error('usage: node scripts/attach-covers.mjs <siteId> [--dry-run]');
  process.exit(2);
}

const root = new URL('../', import.meta.url);
const site = JSON.parse(readFileSync(new URL(`sites/${siteId}/site.json`, root), 'utf8'));
const alts = JSON.parse(readFileSync(new URL(`sites/${siteId}/covers/covers.json`, root), 'utf8'));

const API = process.env.FARM_API_URL ?? 'https://service.example.com';
const keyFile = join(homedir(), '.farm-sites', 'api-key-local-script.txt');
const KEY = process.env.FARM_API_KEY ?? (existsSync(keyFile) ? readFileSync(keyFile, 'utf8').trim() : '');
if (!KEY) {
  console.error(`missing API key: set FARM_API_KEY or create ${keyFile}`);
  process.exit(2);
}
const headers = { 'Content-Type': 'application/json', 'X-API-Key': KEY };

async function call(method, path, body) {
  const res = await fetch(`${API}${path}`, { method, headers, body: body && JSON.stringify(body) });
  const json = await res.json().catch(() => ({ message: res.statusText }));
  if (!res.ok) throw new Error(`${res.status} ${json.code ?? ''} ${json.message ?? ''}`);
  return json.data;
}

const list = await call('GET', `/articles?siteId=${siteId}&limit=500`);
const bySlug = new Map(list.map((a) => [a.slug, a]));
let failed = 0;

for (const [slug, alt] of Object.entries(alts)) {
  const file = new URL(`sites/${siteId}/covers/${slug}.webp`, root);
  const article = bySlug.get(slug);
  if (!existsSync(file)) { failed++; console.error(`✗ ${slug}: image file missing`); continue; }
  if (!article) { failed++; console.error(`✗ ${slug}: no article with this slug`); continue; }

  const url = `${site.url}/covers/${slug}.webp`;
  try {
    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok) throw new Error(`${url} returned ${head.status} (deployed yet?)`);
    if (dryRun) { console.log(`• ${slug} → ${article.id} [${article.status}] ${url}`); continue; }
    const updated = await call('PATCH', `/articles/${article.id}`, {
      coverImage: { url, alt, credit: 'AI 生成示意圖', sourceUrl: site.url },
    });
    console.log(`✓ ${slug} → ${article.id} v${updated.version}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${slug}: ${e.message}`);
  }
}
process.exit(failed ? 1 : 0);
