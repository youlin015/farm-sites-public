import type { Article, ArticleStatus } from '../../../shared/types';
import { STATUS_LABEL, formatTime, type ActionDef } from '../lib/status';
import { siteById, siteDomain } from '../lib/sites';

interface Props {
  items: Article[]; status: ArticleStatus; selectedId: string | null; onSelect: (id: string) => void;
  checked: ReadonlySet<string>; onCheckedChange: (ids: Set<string>) => void;
  batchActions: ActionDef[]; onBatch: (def: ActionDef) => void;
}

const EMPTY: Record<ArticleStatus, string> = {
  draft: '沒有草稿。被退回的文章會出現在這裡。',
  review: '沒有待審文章。用匯入工具或 API 送進新文章後，會即時出現在這裡。',
  scheduled: '沒有排程中的文章。在待審文章按「排程發布」即可安排時間。',
  published: '還沒有發布的文章。',
  archived: '沒有封存的文章。',
};

export function QueueList({ items, status, selectedId, onSelect, checked, onCheckedChange, batchActions, onBatch }: Props) {
  const allChecked = items.length > 0 && items.every((a) => checked.has(a.id));
  const toggle = (id: string) => {
    const next = new Set(checked);
    if (next.has(id)) next.delete(id); else next.add(id);
    onCheckedChange(next);
  };

  return (
    <section className="queue" aria-label={`${STATUS_LABEL[status]}清單`}>
      {items.length === 0 ? (
        <p className="queue-empty">{EMPTY[status]}</p>
      ) : (
        <>
          <div className="batchbar">
            <label className="check-all">
              <input
                type="checkbox"
                checked={allChecked}
                ref={(el) => { if (el) el.indeterminate = checked.size > 0 && !allChecked; }}
                onChange={() => onCheckedChange(allChecked ? new Set() : new Set(items.map((a) => a.id)))}
              />
              {checked.size > 0 ? `已選 ${checked.size} 篇` : `全選（${items.length}）`}
            </label>
            {checked.size > 0 && batchActions.length > 0 && (
              <div className="batch-actions">
                {batchActions.map((def) => (
                  <button key={def.action} className={`btn btn-${def.tone}`} onClick={() => onBatch(def)}>{def.label}</button>
                ))}
              </div>
            )}
          </div>
          <ul>
            {items.map((a) => {
              const site = siteById(a.siteId);
              const catName = site?.categories.find((c) => c.slug === a.category)?.name ?? a.category;
              return (
                <li key={a.id} className="queue-row">
                  <input
                    type="checkbox"
                    className="queue-check"
                    aria-label={`選取「${a.title}」`}
                    checked={checked.has(a.id)}
                    onChange={() => toggle(a.id)}
                  />
                  <button className="queue-item" aria-current={a.id === selectedId} onClick={() => onSelect(a.id)}>
                    <span className="queue-site">
                      {a.trend && <span className="flag-trend" title={`依 ${a.trend.date} 的熱門搜尋「${a.trend.keyword}」撰寫`}>當日熱門 {a.trend.date.slice(5).replace('-', '/')}・{a.trend.keyword}</span>}
                      {site ? siteDomain(site) : a.siteId}
                    </span>
                    <span className="queue-title">{a.title}</span>
                    <span className="queue-meta">
                      <span>{catName}</span>
                      <span>
                        {status === 'scheduled' ? `排定 ${formatTime(a.publishAt)}` : `更新 ${formatTime(a.updatedAt)}`}
                      </span>
                      {a.termWarnings.length > 0 && <span className="flag-warn">注意用詞 {a.termWarnings.length}</span>}
                      {!a.coverImage && <span className="flag-muted">缺封面圖</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
