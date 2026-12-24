import type { Article } from '../../../shared/types';
import { SITES } from '../lib/sites';

interface Props {
  /** Articles in the current status, across all sites; counts come from these. */
  articles: Article[];
  /** null = all sites. */
  current: string | null;
  onSelect: (siteId: string | null) => void;
}

export function SiteFilter({ articles, current, onSelect }: Props) {
  const count = (siteId: string | null) => (siteId ? articles.filter((a) => a.siteId === siteId).length : articles.length);
  const option = (siteId: string | null, label: string) => (
    <button key={siteId ?? 'all'} className="site-option" aria-pressed={current === siteId} onClick={() => onSelect(siteId)}>
      {label}<span className="site-count">{count(siteId)}</span>
    </button>
  );
  return (
    <nav className="site-filter" aria-label="網站篩選">
      {option(null, '全部網站')}
      {SITES.map((s) => option(s.siteId, s.name))}
    </nav>
  );
}
