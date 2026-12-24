import type { APIRoute } from 'astro';
import { existsSync, readFileSync } from 'node:fs';
import { site, siteDir } from '../lib/site';

// Each site ships its own sites/<siteId>/favicon.svg; without one, fall back to the
// site's initial on its theme colour so a new site never shows another site's icon.
export const GET: APIRoute = () => {
  const file = new URL('favicon.svg', siteDir);
  const body = existsSync(file)
    ? readFileSync(file, 'utf8')
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${site.theme.primary}"/><text x="32" y="44" font-size="34" font-weight="700" text-anchor="middle" fill="#fff" font-family="sans-serif">${site.name.slice(0, 1)}</text></svg>`;
  return new Response(body, { headers: { 'Content-Type': 'image/svg+xml' } });
};
