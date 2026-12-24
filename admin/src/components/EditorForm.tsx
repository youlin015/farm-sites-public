import type { SiteConfig } from '../../../shared/types';
import type { Draft } from '../lib/draft';

interface Props { site: SiteConfig; draft: Draft; onChange: (d: Draft) => void; readOnly: boolean }

export function EditorForm({ site, draft, onChange, readOnly }: Props) {
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => onChange({ ...draft, [key]: value });
  const setRef = (i: number, key: 'title' | 'url' | 'publisher', value: string) =>
    set('references', draft.references.map((r, j) => (j === i ? { ...r, [key]: value } : r)));

  return (
    <fieldset className="editor" disabled={readOnly}>
      <div className="field">
        <label htmlFor="f-title">標題</label>
        <input id="f-title" value={draft.title} maxLength={120} onChange={(e) => set('title', e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="f-summary">摘要 <small>顯示在列表與搜尋結果，{draft.summary.length}/300 字</small></label>
        <textarea id="f-summary" rows={3} maxLength={300} value={draft.summary} onChange={(e) => set('summary', e.target.value)} />
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="f-slug">網址代稱 <small>/posts/…</small></label>
          <input id="f-slug" value={draft.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" onChange={(e) => set('slug', e.target.value.toLowerCase())} />
        </div>
        <div className="field">
          <label htmlFor="f-category">分類</label>
          <select id="f-category" value={draft.category} onChange={(e) => set('category', e.target.value)}>
            {site.categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-tags">標籤 <small>用頓號分隔</small></label>
          <input id="f-tags" value={draft.tagsText} onChange={(e) => set('tagsText', e.target.value)} />
        </div>
      </div>

      <div className="field">
        <label htmlFor="f-body">內文（Markdown）</label>
        <textarea id="f-body" className="body-input" rows={22} value={draft.bodyMarkdown} onChange={(e) => set('bodyMarkdown', e.target.value)} />
      </div>

      <section className="field-group" aria-labelledby="cover-h">
        <h3 id="cover-h">封面圖 <small>從 Unsplash 或 Pexels 挑選，填入圖片網址與攝影者</small></h3>
        <div className="cover-grid">
          <div className="cover-thumb">{draft.coverUrl ? <img src={draft.coverUrl} alt="" /> : <span>尚未設定</span>}</div>
          <div className="cover-fields">
            <div className="field"><label htmlFor="f-cu">圖片網址</label><input id="f-cu" type="url" value={draft.coverUrl} onChange={(e) => set('coverUrl', e.target.value)} /></div>
            <div className="field"><label htmlFor="f-ca">替代文字 <small>描述圖片內容，給視障讀者</small></label><input id="f-ca" value={draft.coverAlt} onChange={(e) => set('coverAlt', e.target.value)} /></div>
            <div className="field-row">
              <div className="field"><label htmlFor="f-cc">攝影者</label><input id="f-cc" value={draft.coverCredit} placeholder="Photo by … on Unsplash" onChange={(e) => set('coverCredit', e.target.value)} /></div>
              <div className="field"><label htmlFor="f-cs">來源頁面</label><input id="f-cs" type="url" value={draft.coverSourceUrl} onChange={(e) => set('coverSourceUrl', e.target.value)} /></div>
            </div>
          </div>
        </div>
      </section>

      {site.ymyl.references && (
        <section className="field-group" aria-labelledby="refs-h">
          <h3 id="refs-h">參考資料 <small>至少 2 則，只接受 https</small></h3>
          {draft.references.map((r, i) => (
            <div className="ref-row" key={i}>
              <input aria-label={`參考資料 ${i + 1} 標題`} placeholder="標題" value={r.title} onChange={(e) => setRef(i, 'title', e.target.value)} />
              <input aria-label={`參考資料 ${i + 1} 網址`} placeholder="https://" type="url" value={r.url} onChange={(e) => setRef(i, 'url', e.target.value)} />
              <input aria-label={`參考資料 ${i + 1} 出處`} placeholder="出處（選填）" value={r.publisher ?? ''} onChange={(e) => setRef(i, 'publisher', e.target.value)} />
              <button type="button" className="btn btn-quiet" onClick={() => set('references', draft.references.filter((_, j) => j !== i))}>刪除</button>
            </div>
          ))}
          <button type="button" className="btn btn-neutral" onClick={() => set('references', [...draft.references, { title: '', url: '' }])}>新增參考資料</button>
        </section>
      )}
    </fieldset>
  );
}
