#!/usr/bin/env node
// Notify IndexNow (Bing, Yandex, Naver, Seznam...) about pages that changed in this deploy.
//
// Usage (from repo root, after `SITE_ID=<siteId> npm run build -w web`):
//   node scripts/indexnow.mjs plan <siteId> <planFile> [--all]   # before deploy: diff dist vs live site
//   node scripts/indexnow.mjs submit <siteId> <planFile>         # after deploy: send the planned URLs
//
// "Changed" = URL new to the sitemap, removed from it, or an article whose dateModified differs
// from the live page. --all plans every sitemap URL (one-off initial submission).
// Failures only warn: IndexNow is best-effort and must never fail a deploy.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const [mode, siteId, planFile, flag] = process.argv.slice(2);
if (!['plan', 'submit'].includes(mode) || !siteId || !planFile) {
  console.error('usage: node scripts/indexnow.mjs plan|submit <siteId> <planFile> [--all]');
  process.exit(1);
}

const key = readFileSync('sites/_indexnow-key.txt', 'utf8').trim();
const siteUrl = JSON.parse(readFileSync(`sites/${siteId}/site.json`, 'utf8')).url.replace(/\/$/, '');
const dist = `web/dist/${siteId}`;
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const modified = (html) => html.match(/"dateModified":"([^"]+)"/)?.[1] ?? null;
const distFile = (url) => {
  const path = new URL(url).pathname;
  return `${dist}${path === '/' ? '/index' : path}.html`;
};

async function plan() {
  const built = locs(readFileSync(`${dist}/sitemap-0.xml`, 'utf8'));
  if (flag === '--all') return built;
  const res = await fetch(`${siteUrl}/sitemap-0.xml`);
  if (!res.ok) throw new Error(`live sitemap ${res.status}`);
  const live = new Set(locs(await res.text()));
  const changed = built.filter((u) => !live.has(u));
  const removed = [...live].filter((u) => !built.includes(u));
  const posts = built.filter((u) => live.has(u) && u.includes('/posts/') && existsSync(distFile(u)));
  await Promise.all(
    posts.map(async (u) => {
      const r = await fetch(u);
      const before = r.ok ? modified(await r.text()) : null;
      if (before !== modified(readFileSync(distFile(u), 'utf8'))) changed.push(u);
    }),
  );
  return [...changed, ...removed];
}

async function submit() {
  const urlList = JSON.parse(readFileSync(planFile, 'utf8'));
  if (urlList.length === 0) return console.log(`${siteId}: nothing to submit`);
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(siteUrl).host, key, keyLocation: `${siteUrl}/${key}.txt`, urlList }),
  });
  // 200 OK / 202 Accepted are success; anything else is reported but not fatal.
  console.log(`${siteId}: submitted ${urlList.length} URL(s) -> ${res.status} ${res.statusText}`);
}

try {
  if (mode === 'plan') {
    const urls = await plan();
    writeFileSync(planFile, JSON.stringify(urls));
    console.log(`${siteId}: ${urls.length} URL(s) planned${urls.length ? '\n  ' + urls.join('\n  ') : ''}`);
  } else {
    await submit();
  }
} catch (err) {
  console.log(`::warning::IndexNow ${mode} ${siteId} failed: ${err instanceof Error ? err.message : err}`);
  if (mode === 'plan') writeFileSync(planFile, '[]');
}
