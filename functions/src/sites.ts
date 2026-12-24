import type { SiteConfig } from '../../shared/types';
import sitesJson from './generated/sites.json';
import { ApiError } from './http';

const sites = sitesJson as unknown as SiteConfig[];

/** Resolve a site by stable siteId, or by any of its domains (aliases). */
export function resolveSite(siteId?: string, domain?: string): SiteConfig {
  const host = domain?.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const site = siteId
    ? sites.find((s) => s.siteId === siteId)
    : sites.find((s) => s.domains.map((d) => d.toLowerCase()).includes(host ?? ''));
  if (!site) throw new ApiError(400, 'INVALID_ARGUMENT', `unknown site: ${siteId ?? domain ?? '(missing siteId or domain)'}`);
  return site;
}

export function getSite(siteId: string): SiteConfig {
  return resolveSite(siteId);
}
