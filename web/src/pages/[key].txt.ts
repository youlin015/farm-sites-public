import type { APIRoute, GetStaticPaths } from 'astro';
import { existsSync, readFileSync } from 'node:fs';
import { siteDir } from '../lib/site';

// IndexNow ownership file: /<key>.txt containing the key (shared by all sites, see scripts/indexnow.mjs).
const file = new URL('../_indexnow-key.txt', siteDir);
const key = existsSync(file) ? readFileSync(file, 'utf8').trim() : '';

export const getStaticPaths: GetStaticPaths = () => (key ? [{ params: { key } }] : []);

export const GET: APIRoute = () => new Response(key, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
