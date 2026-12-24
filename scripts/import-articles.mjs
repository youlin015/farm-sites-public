#!/usr/bin/env node
// Import markdown articles (YAML front matter + body) through the article API.
//
// Usage:
//   node scripts/import-articles.mjs <file-or-dir>... [--dry-run]
// Env:
//   FARM_API_URL  default https://service.example.com
//   FARM_API_KEY  or the key file at ~/.farm-sites/api-key-local-script.txt
//
// Each file is sent once: Idempotency-Key = siteId:slug, so re-running is safe.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const YAML = require('yaml');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const inputs = args.filter((a) => !a.startsWith('--'));
if (!inputs.length) {
  console.error('usage: node scripts/import-articles.mjs <file-or-dir>... [--dry-run]');
  process.exit(2);
}

const API = process.env.FARM_API_URL ?? 'https://service.example.com';
const keyFile = join(homedir(), '.farm-sites', 'api-key-local-script.txt');
const KEY = process.env.FARM_API_KEY ?? (existsSync(keyFile) ? readFileSync(keyFile, 'utf8').trim() : '');
if (!KEY && !dryRun) {
  console.error(`missing API key: set FARM_API_KEY or create ${keyFile}`);
  process.exit(2);
}

const files = inputs.flatMap((p) =>
  statSync(p).isDirectory()
    ? readdirSync(p).filter((f) => extname(f) === '.md').sort().map((f) => join(p, f))
    : [p],
);

function parseFile(path) {
  const src = readFileSync(path, 'utf8').replace(/^﻿/, '');
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(src);
  if (!m) throw new Error('missing YAML front matter');
  return { ...YAML.parse(m[1]), bodyMarkdown: m[2].trim() };
}

let failed = 0;
for (const file of files) {
  let article;
  try {
    article = parseFile(file);
  } catch (e) {
    failed++;
    console.error(`✗ ${file}: ${e.message}`);
    continue;
  }
  const label = `${article.siteId ?? article.domain}/${article.slug}`;
  if (dryRun) {
    console.log(`• ${label} (${article.bodyMarkdown.length} chars, ${article.references?.length ?? 0} refs)`);
    continue;
  }
  const res = await fetch(`${API}/articles`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': KEY,
      'Idempotency-Key': `${article.siteId ?? article.domain}:${article.slug}`,
    },
    body: JSON.stringify(article),
  });
  const json = await res.json().catch(() => ({ code: 'BAD_RESPONSE', message: res.statusText }));
  if (res.ok) {
    const warn = json.data.termWarnings?.length ? ` ⚠ 待審注意用詞：${json.data.termWarnings.join('、')}` : '';
    console.log(`✓ ${label} → ${json.data.id} [${json.data.status}]${res.status === 200 ? ' (already imported)' : ''}${warn}`);
  } else {
    failed++;
    console.error(`✗ ${label}: ${res.status} ${json.code} ${json.message}`);
    if (Array.isArray(json.data)) for (const i of json.data) console.error(`    ${i.path}: ${i.message}`);
    else if (json.data) console.error(`    ${JSON.stringify(json.data)}`);
  }
}
process.exit(failed ? 1 : 0);
