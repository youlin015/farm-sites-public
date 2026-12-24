import type { APIRoute, GetStaticPaths } from 'astro';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { siteDir } from '../lib/site';

// Search-engine ownership files (e.g. Bing's BingSiteAuth.xml) live in
// sites/<siteId>/verification/ and are served from the site root.
const dir = new URL('verification/', siteDir);

export const getStaticPaths: GetStaticPaths = () =>
  existsSync(dir)
    ? readdirSync(fileURLToPath(dir))
        .filter((f) => f.endsWith('.xml'))
        .map((f) => ({ params: { name: f.slice(0, -'.xml'.length) } }))
    : [];

export const GET: APIRoute = ({ params }) =>
  new Response(readFileSync(new URL(`${params.name}.xml`, dir)), { headers: { 'Content-Type': 'application/xml' } });
