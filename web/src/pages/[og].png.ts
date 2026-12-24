import type { APIRoute, GetStaticPaths } from 'astro';
import { existsSync, readFileSync } from 'node:fs';
import { siteDir } from '../lib/site';

// Default social-share image: sites/<siteId>/og-default.png, served as /og-default.png.
// PNG is cached as immutable: to change the image, also change its file name here and in Base.astro.
const file = new URL('og-default.png', siteDir);

export const getStaticPaths: GetStaticPaths = () => (existsSync(file) ? [{ params: { og: 'og-default' } }] : []);

export const GET: APIRoute = () => new Response(readFileSync(file), { headers: { 'Content-Type': 'image/png' } });
