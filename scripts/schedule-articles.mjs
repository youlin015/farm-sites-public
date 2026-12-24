#!/usr/bin/env node
// Schedule review articles into daily time slots (Taiwan time) through the article API.
//
// Usage:
//   node scripts/schedule-articles.mjs <siteId> --start 2026-12-18 --times 09:00,18:00 (--count N | <slug>...) [--dry-run]
//   node scripts/schedule-articles.mjs <siteId> --unschedule <slug>... [--dry-run]
//   node scripts/schedule-articles.mjs <siteId> --list
// --count takes the first N review articles in content/<siteId>/ file order; slugs are scheduled in the given order.
// Slots that are in the past or already used by another scheduled article of the site are skipped.
// Env: FARM_API_URL, FARM_API_KEY (or ~/.farm-sites/api-key-local-script.txt), same as import-articles.mjs.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_LEAD_MS = 5 * 60 * 1000; // the API needs 1 minute; leave room for a long batch

function fail(message) {
  console.error(message);
  process.exit(2);
}

const { values: opt, positionals: [siteId, ...slugs] } = parseArgs({
  allowPositionals: true,
  options: {
    start: { type: 'string' }, times: { type: 'string' }, count: { type: 'string' },
    unschedule: { type: 'boolean' }, list: { type: 'boolean' }, 'dry-run': { type: 'boolean' },
  },
});
const dryRun = opt['dry-run'];
const times = (opt.times ?? '').split(',').map((t) => t.trim()).sort();
const count = Number(opt.count);

if (!siteId) fail('usage: node scripts/schedule-articles.mjs <siteId> --start YYYY-MM-DD --times HH:mm,... (--count N | <slug>...) [--dry-run]');
if (new Set(slugs).size !== slugs.length) fail('duplicate slugs');
if (opt.unschedule && !slugs.length) fail('--unschedule needs at least one slug');
if (!opt.unschedule && !opt.list) {
  const day = new Date(`${opt.start}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== opt.start) fail('--start must be a valid YYYY-MM-DD date');
  if (!times.every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) fail('--times must be HH:mm, comma separated');
  if (new Set(times).size !== times.length) fail('duplicate --times');
  if (Boolean(opt.count) === Boolean(slugs.length)) fail('give either --count N or a list of slugs');
  if (opt.count && !(Number.isInteger(count) && count > 0)) fail('--count must be a positive integer');
}

const API = process.env.FARM_API_URL ?? 'https://service.example.com';
const keyFile = join(homedir(), '.farm-sites', 'api-key-local-script.txt');
const KEY = process.env.FARM_API_KEY ?? (existsSync(keyFile) ? readFileSync(keyFile, 'utf8').trim() : '');
if (!KEY) fail(`missing API key: set FARM_API_KEY or create ${keyFile}`);
const headers = { 'Content-Type': 'application/json', 'X-API-Key': KEY };

async function call(method, path, body) {
  const res = await fetch(`${API}${path}`, { method, headers, body: body && JSON.stringify(body) });
  const json = await res.json().catch(() => ({ message: res.statusText }));
  if (!res.ok) throw new Error(`${res.status} ${json.code ?? ''} ${json.message ?? ''}`);
  return json.data;
}

const formatTaipei = (iso) => new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Taipei' }).slice(0, 16);

const articles = await call('GET', `/articles?siteId=${siteId}&limit=500`);
const bySlug = new Map(articles.map((a) => [a.slug, a]));
const scheduled = articles.filter((a) => a.status === 'scheduled').sort((a, b) => a.publishAt.localeCompare(b.publishAt));

if (opt.list) {
  for (const a of scheduled) console.log(`${formatTaipei(a.publishAt)}  ${a.slug}  ${a.title}`);
  console.log(`${scheduled.length} scheduled, ${articles.filter((a) => a.status === 'review').length} in review`);
  process.exit(0);
}

/** First N review articles, ordered by their numbered file names. */
function pickFromContent(n) {
  const dir = new URL(`../content/${siteId}/`, import.meta.url);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
    .map((f) => /^slug:\s*["']?([\w-]+)/m.exec(readFileSync(new URL(f, dir), 'utf8'))?.[1])
    .filter((slug) => bySlug.get(slug)?.status === 'review')
    .slice(0, n);
}

const picked = opt.count ? pickFromContent(count) : slugs;
if (opt.count && picked.length < count) fail(`only ${picked.length} review articles available`);

const allowed = opt.unschedule ? ['scheduled'] : ['review', 'scheduled'];
const invalid = picked.filter((slug) => !allowed.includes(bySlug.get(slug)?.status));
if (invalid.length) fail(`cannot process: ${invalid.map((s) => `${s} [${bySlug.get(s)?.status ?? 'not found'}]`).join(', ')}`);

/** Free slots in time order, starting at --start. */
function* freeSlots() {
  const taken = new Set(scheduled.filter((a) => !picked.includes(a.slug)).map((a) => a.publishAt));
  for (let day = Date.parse(`${opt.start}T00:00:00Z`); ; day += DAY_MS) {
    for (const time of times) {
      const at = new Date(`${new Date(day).toISOString().slice(0, 10)}T${time}:00+08:00`);
      if (at.getTime() > Date.now() + MIN_LEAD_MS && !taken.has(at.toISOString())) yield at.toISOString();
    }
  }
}

const slots = opt.unschedule ? null : freeSlots();
let failed = 0;
for (const slug of picked) {
  const { id, title } = bySlug.get(slug);
  const publishAt = slots?.next().value;
  const label = `${publishAt ? formatTaipei(publishAt) : 'unschedule'}  ${slug}  ${title}`;
  if (dryRun) { console.log(`• ${label}`); continue; }
  try {
    await call('POST', `/articles/${id}/transition`, publishAt ? { action: 'schedule', publishAt } : { action: 'unschedule' });
    console.log(`✓ ${label}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${label}: ${e.message}`);
  }
}
process.exitCode = failed ? 1 : 0;
