import type { SiteConfig } from '../../shared/types';

export interface TermCheck { blocked: string[]; warnings: string[] }

/** Scan text for the site's banned terms. Block hits reject the article; warn hits are flagged for review. */
export function checkTerms(site: SiteConfig, ...texts: string[]): TermCheck {
  const text = texts.join('\n');
  const hits = (list: string[]) => [...new Set(list.filter((t) => t && text.includes(t)))];
  return { blocked: hits(site.ymyl.bannedTerms.block), warnings: hits(site.ymyl.bannedTerms.warn) };
}
