import type { APIRoute, GetStaticPaths } from 'astro';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { siteDir } from '../../lib/site';

// Cover images live in sites/<siteId>/covers/ and are served as /covers/<slug>.webp.
// Hosting caches images as immutable: replace an image under a new file name.
const dir = new URL('covers/', siteDir);

export const getStaticPaths: GetStaticPaths = () =>
  existsSync(dir)
    ? readdirSync(fileURLToPath(dir)).filter((f) => f.endsWith('.webp')).map((file) => ({ params: { file } }))
    : [];

export const GET: APIRoute = ({ params }) =>
  new Response(readFileSync(new URL(String(params.file), dir)), { headers: { 'Content-Type': 'image/webp' } });
