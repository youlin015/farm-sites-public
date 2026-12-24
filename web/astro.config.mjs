// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readFileSync } from 'node:fs';

const siteId = process.env.SITE_ID ?? 'daily-health';
const site = JSON.parse(
  readFileSync(new URL(`../sites/${siteId}/site.json`, import.meta.url), 'utf8'),
);

/**
 * Article URLs get <lastmod> from the page's own JSON-LD, so the two never disagree.
 * The later date wins because a scheduled article can be last edited before it goes live.
 * Other pages have no reliable modification date and are left without one.
 * @param {import('@astrojs/sitemap').SitemapItem} item
 */
function withLastmod(item) {
  const { pathname } = new URL(item.url);
  if (!pathname.startsWith('/posts/')) return item;
  const html = readFileSync(new URL(`./dist/${siteId}${pathname}.html`, import.meta.url), 'utf8');
  const dates = [...html.matchAll(/"date(?:Published|Modified)":"([^"]+)"/g)].map((m) => m[1] ?? '');
  const lastmod = dates.sort().at(-1);
  return lastmod ? { ...item, lastmod } : item;
}

export default defineConfig({
  site: site.url,
  outDir: `./dist/${siteId}`,
  trailingSlash: 'never',
  build: { format: 'file', inlineStylesheets: 'always' },
  integrations: [sitemap({ serialize: withLastmod })],
});
