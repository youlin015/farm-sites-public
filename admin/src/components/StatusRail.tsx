import type { Article, ArticleStatus } from '../../../shared/types';
import { PIPELINE, STATUS_LABEL } from '../lib/status';

interface Props { articles: Article[]; current: ArticleStatus; onSelect: (s: ArticleStatus) => void }

export function StatusRail({ articles, current, onSelect }: Props) {
  const count = (s: ArticleStatus) => articles.filter((a) => a.status === s).length;
  const station = (s: ArticleStatus) => (
    <button
      key={s}
      className={`station station-${s}`}
      aria-pressed={current === s}
      onClick={() => onSelect(s)}
    >
      <span className="station-count">{count(s)}</span>
      <span className="station-label">{STATUS_LABEL[s]}</span>
    </button>
  );
  return (
    <nav className="rail" aria-label="文章狀態">
      <div className="rail-line">{PIPELINE.map(station)}</div>
      <div className="rail-side">{station('archived')}</div>
    </nav>
  );
}
