import { useEffect, useMemo, useState } from 'react';
import type { Article, SiteConfig } from '../../../shared/types';
import { describeFailure, transitionArticle, updateArticle, type TransitionAction } from '../lib/api';
import { diffDraft, draftProblems, toDraft, type Draft } from '../lib/draft';
import { ACTIONS, DONE_MESSAGE, STATUS_LABEL, formatTime, type ActionDef } from '../lib/status';
import { useHistory, type VersionEntry } from '../hooks/useHistory';
import { EditorForm } from './EditorForm';
import { Preview } from './Preview';
import { HistoryPanel } from './HistoryPanel';
import { Dialog } from './Dialog';

type Tab = 'edit' | 'preview' | 'history';

interface Props {
  site: SiteConfig; article: Article;
  onDirtyChange: (dirty: boolean) => void; notify: (msg: string, tone?: 'ok' | 'error') => void;
}

/** Default schedule suggestion: tomorrow 08:00 Taiwan time, as a datetime-local value. */
function defaultScheduleValue(): string {
  const d = new Date(Date.now() + 24 * 3600_000);
  const tw = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${tw.getFullYear()}-${pad(tw.getMonth() + 1)}-${pad(tw.getDate())}T08:00`;
}
/** datetime-local values are entered in Taiwan time regardless of the browser's zone. */
const taipeiLocalToIso = (v: string) => new Date(`${v}:00+08:00`).toISOString();

export function ArticlePane({ site, article, onDirtyChange, notify }: Props) {
  const original = useMemo(() => toDraft(article), [article]);
  const [draft, setDraft] = useState<Draft>(original);
  const [tab, setTab] = useState<Tab>('preview');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<ActionDef | null>(null);
  const [scheduleAt, setScheduleAt] = useState(defaultScheduleValue);
  const [note, setNote] = useState('');
  const { versions, audit } = useHistory(article.id);

  // A new article (or a newer version from the live feed) resets the form.
  useEffect(() => { setDraft(original); setError(null); }, [original]);

  const patch = useMemo(() => diffDraft(original, draft), [original, draft]);
  const dirty = Object.keys(patch).length > 0;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const readOnly = article.status === 'archived';
  const problems = draftProblems(draft);

  async function save() {
    if (problems.length) { setError(problems.join(' ')); return; }
    setBusy(true);
    setError(null);
    try {
      await updateArticle(article.id, { ...patch, expectedVersion: article.version });
      notify(`已儲存第 ${article.version + 1} 版`);
    } catch (e) {
      setError(describeFailure(e));
    } finally {
      setBusy(false);
    }
  }

  async function runAction(def: ActionDef) {
    setBusy(true);
    setError(null);
    try {
      await transitionArticle(article.id, {
        action: def.action as TransitionAction,
        expectedVersion: article.version,
        ...(def.action === 'schedule' ? { publishAt: taipeiLocalToIso(scheduleAt) } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      notify(DONE_MESSAGE[def.action]);
      setPending(null);
      setNote('');
    } catch (e) {
      setError(describeFailure(e));
      setPending(null);
    } finally {
      setBusy(false);
    }
  }

  function loadVersion(v: VersionEntry) {
    setDraft(toDraft(v));
    setTab('edit');
    notify(`已載入第 ${v.n} 版的內容，確認後按「儲存修改」即可還原`);
  }

  const needsDialog = (def: ActionDef) => def.confirm || def.action === 'schedule' || def.action === 'reject';

  return (
    <section className="pane" aria-labelledby="pane-title">
      <header className="pane-head">
        <div>
          <p className={`chip chip-${article.status}`}>{STATUS_LABEL[article.status]}</p>
          <h2 id="pane-title">{article.title}</h2>
          <p className="pane-meta">
            第 {article.version} 版，更新於 {formatTime(article.updatedAt)}
            {article.status === 'scheduled' && <>，排定 {formatTime(article.publishAt)} 發布</>}
            {article.status === 'published' && (
              <>，<a href={`${site.url}/posts/${article.slug}`} target="_blank" rel="noopener">在網站上查看</a></>
            )}
            {article.generation && <>，來源：{article.generation.source}{article.generation.model ? `（${article.generation.model}）` : ''}</>}
          </p>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="檢視方式">
        {([['preview', '預覽'], ['edit', '編輯'], ['history', '版本與紀錄']] as const).map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} className="tab" onClick={() => setTab(key)}>
            {label}{key === 'edit' && dirty && <span className="dirty-dot" aria-label="有未儲存的修改" />}
          </button>
        ))}
      </div>

      <div className="pane-body">
        {tab === 'preview' && <Preview site={site} draft={draft} />}
        {tab === 'edit' && <EditorForm site={site} draft={draft} onChange={setDraft} readOnly={readOnly} />}
        {tab === 'history' && (
          <HistoryPanel versions={versions} audit={audit} currentVersion={article.version} onRestore={loadVersion} restoreDisabled={readOnly} />
        )}
      </div>

      <footer className="actionbar">
        {error && <p className="actionbar-error" role="alert">{error}</p>}
        <div className="actionbar-buttons">
          {dirty ? (
            <>
              <button className="btn btn-primary btn-lg" onClick={save} disabled={busy}>{busy ? '儲存中…' : '儲存修改'}</button>
              <button className="btn btn-quiet btn-lg" onClick={() => setDraft(original)} disabled={busy}>放棄修改</button>
              <p className="actionbar-hint">儲存後才能發布或變更狀態。</p>
            </>
          ) : (
            ACTIONS[article.status].map((def) => (
              <button
                key={def.action}
                className={`btn btn-${def.tone} btn-lg`}
                disabled={busy}
                onClick={() => (needsDialog(def) ? setPending(def) : runAction(def))}
              >
                {def.label}
              </button>
            ))
          )}
        </div>
      </footer>

      {pending && (
        <Dialog
          title={pending.label}
          confirmLabel={pending.label}
          tone={pending.tone === 'danger' ? 'danger' : 'primary'}
          busy={busy}
          onCancel={() => setPending(null)}
          onConfirm={() => runAction(pending)}
          confirmDisabled={pending.action === 'schedule' && !scheduleAt}
        >
          {pending.confirm && <p>{pending.confirm}</p>}
          {pending.action === 'schedule' && (
            <div className="field">
              <label htmlFor="d-at">發布時間（台灣時間）</label>
              <input id="d-at" type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} />
            </div>
          )}
          {article.termWarnings.length > 0 && (pending.action === 'publish' || pending.action === 'schedule') && (
            <p className="warn-inline">這篇還有需要確認的用詞：{article.termWarnings.join('、')}。</p>
          )}
          {(pending.action === 'reject' || pending.action === 'archive') && (
            <div className="field">
              <label htmlFor="d-note">原因 <small>選填，會記錄在操作紀錄</small></label>
              <textarea id="d-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          )}
        </Dialog>
      )}
    </section>
  );
}
