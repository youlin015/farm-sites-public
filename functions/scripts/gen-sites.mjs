// Bundles every sites/*/site.json into src/generated/sites.json so the deployed
// function (which only ships functions/) knows all sites and their term lists.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../sites');
const sites = readdirSync(root)
  .filter((d) => existsSync(resolve(root, d, 'site.json')))
  .map((d) => JSON.parse(readFileSync(resolve(root, d, 'site.json'), 'utf8')));
const out = resolve(import.meta.dirname, '../src/generated');
mkdirSync(out, { recursive: true });
writeFileSync(resolve(out, 'sites.json'), JSON.stringify(sites, null, 2));
console.log(`gen-sites: ${sites.map((s) => s.siteId).join(', ')}`);
