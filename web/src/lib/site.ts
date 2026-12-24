import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { SiteConfig } from '../../../shared/types';

const siteId = process.env.SITE_ID ?? 'daily-health';
// Resolved from cwd (web/) because bundled chunks move away from src/.
const sitesRoot = pathToFileURL(resolve(process.cwd(), '../sites') + '/');

export const siteDir = new URL(`${siteId}/`, sitesRoot);
export const site: SiteConfig = JSON.parse(readFileSync(new URL('site.json', siteDir), 'utf8'));

/** schema.org Organization for the site, shared by the home page and article JSON-LD. */
export const organization = {
  '@type': 'Organization',
  '@id': `${site.url}/#organization`,
  name: site.name,
  url: site.url,
  logo: `${site.url}/favicon.svg`,
  description: site.description,
  publishingPrinciples: `${site.url}/editorial-policy`,
  ...(site.contactEmail ? { email: site.contactEmail } : {}),
};

/** Byline entity: the site's editorial desk (articles are AI-assisted drafts reviewed by editors). */
export const editorialDesk = {
  '@type': 'Organization',
  name: `${site.name}編輯部`,
  url: `${site.url}/about`,
  publishingPrinciples: `${site.url}/editorial-policy`,
  parentOrganization: { '@id': organization['@id'] },
};

export function categoryName(slug: string): string {
  return site.categories.find((c) => c.slug === slug)?.name ?? slug;
}
