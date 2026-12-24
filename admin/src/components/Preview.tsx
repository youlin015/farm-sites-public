import { useMemo } from 'react';
import type { SiteConfig } from '../../../shared/types';
import type { Draft } from '../lib/draft';
import { findTerms, renderPreview } from '../lib/preview';

interface Props { site: SiteConfig; draft: Draft }

export function Preview({ site, draft }: Props) {
  const warnings = useMemo(
    () => findTerms(`${draft.title}\n${draft.summary}\n${draft.bodyMarkdown}`, site.ymyl.bannedTerms.warn),
    [draft.title, draft.summary, draft.bodyMarkdown, site],
  );
  const html = useMemo(() => renderPreview(draft.bodyMarkdown, warnings), [draft.bodyMarkdown, warnings]);
  const catName = site.categories.find((c) => c.slug === draft.category)?.name ?? draft.category;

  return (
    <div className="preview">
      {warnings.length > 0 && (
        <p className="warn-banner" role="note">
          有 {warnings.length} 個用詞需要確認上下文：{warnings.join('、')}。請確認不是療效宣稱，例如「目前無法根治」是合理的說明。
        </p>
      )}
      <article className="preview-page">
        <p className="preview-cat">{catName}</p>
        <h1>{draft.title}</h1>
        <p className="preview-summary">{draft.summary}</p>
        {draft.coverUrl && (
          <figure>
            <img src={draft.coverUrl} alt={draft.coverAlt} />
            <figcaption>圖片來源：{draft.coverCredit}</figcaption>
          </figure>
        )}
        <div className="preview-body" dangerouslySetInnerHTML={{ __html: html }} />
        {site.ymyl.references && draft.references.length > 0 && (
          <section className="preview-refs">
            <h2>參考資料</h2>
            <ol>{draft.references.map((r, i) => <li key={i}><a href={r.url} target="_blank" rel="noopener">{r.title}</a>{r.publisher && `（${r.publisher}）`}</li>)}</ol>
          </section>
        )}
      </article>
    </div>
  );
}
