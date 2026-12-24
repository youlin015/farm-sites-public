#!/usr/bin/env node
// Print Google Trends "Trending now" (Taiwan) from the public RSS feed as a compact list,
// so topic research does not need a browser session.
//
// Usage: node scripts/trends-daily.mjs [--geo TW] [--news 2] [--json]
// Note: the RSS has no category field; it is the overall trending list (~10–20 items).

import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    geo: { type: 'string', default: 'TW' },
    news: { type: 'string', default: '2' },
    json: { type: 'boolean', default: false },
  },
});

const url = `https://trends.google.com.tw/trending/rss?geo=${encodeURIComponent(values.geo)}`;
const res = await fetch(url);
if (!res.ok) {
  console.error(`Fetch failed: ${res.status} ${res.statusText} (${url})`);
  process.exit(1);
}
const xml = await res.text();

const decode = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : '';
};
const taipeiTime = (rfc822) =>
  new Date(rfc822).toLocaleString('sv-SE', { timeZone: 'Asia/Taipei' }).slice(0, 16);

const newsLimit = Number(values.news);
const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, block]) => ({
  keyword: tag(block, 'title'),
  traffic: tag(block, 'ht:approx_traffic'),
  time: taipeiTime(tag(block, 'pubDate')),
  news: [...block.matchAll(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/g)]
    .map(([, n]) => ({ title: tag(n, 'ht:news_item_title'), source: tag(n, 'ht:news_item_source'), url: tag(n, 'ht:news_item_url') }))
    .filter((n, i, all) => all.findIndex((o) => o.title === n.title) === i)
    .slice(0, newsLimit),
}));

if (values.json) {
  console.log(JSON.stringify(items, null, 2));
} else {
  console.log(`Google Trends ${values.geo} — ${items.length} items (times in Asia/Taipei)\n`);
  for (const it of items) {
    console.log(`${it.keyword} | ${it.traffic} | ${it.time}`);
    for (const n of it.news) console.log(`  - ${n.title}（${n.source}）`);
  }
}
