import type { SiteConfig } from '../../../shared/types';

const modules = import.meta.glob<SiteConfig>('../../../sites/*/site.json', { eager: true, import: 'default' });
export const SITES: SiteConfig[] = Object.values(modules).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));

const BY_ID = new Map(SITES.map((s) => [s.siteId, s]));
export const siteById = (siteId: string): SiteConfig | undefined => BY_ID.get(siteId);

/** Primary public domain shown next to each article, e.g. "ririhealth.com". */
export const siteDomain = (site: SiteConfig): string => site.domains[0] ?? new URL(site.url).hostname;
