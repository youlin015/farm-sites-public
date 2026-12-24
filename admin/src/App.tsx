import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Article, ArticleStatus } from '../../shared/types';
import { useAuth } from './hooks/useAuth';
import { useArticles } from './hooks/useArticles';
import { siteById } from './lib/sites';
import { ACTIONS, DONE_MESSAGE, type ActionDef } from './lib/status';
import { describeFailure, transitionArticle } from './lib/api';
import { SignIn } from './components/SignIn';
import { TopBar } from './components/TopBar';
import { StatusRail } from './components/StatusRail';
import { SiteFilter } from './components/SiteFilter';
import { QueueList } from './components/QueueList';
import { ArticlePane } from './components/ArticlePane';
import { Dialog } from './components/Dialog';
import type { User } from 'firebase/auth';
import { signOut } from 'firebase/auth';
import { auth } from './lib/firebase';

interface Toast { id: number; msg: string; tone: 'ok' | 'error' }
interface Batch { def: ActionDef; targets: Article[] }

/** Trending-topic articles first (newest trend day first); the rest keep the feed's updatedAt order. */
function trendFirst(list: Article[]): Article[] {
  return [...list].sort((a, b) => (b.trend?.date ?? '').localeCompare(a.trend?.date ?? ''));
}

function Console({ user }: { user: User }) {
  const { articles, state } = useArticles();
  const [status, setStatus] = useState<ArticleStatus>('review');
  const [siteId, setSiteId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [guard, setGuard] = useState<(() => void) | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [batch, setBatch] = useState<Batch | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => setChecked(new Set()), [status, siteId]);

  const notify = useCallback((msg: string, tone: 'ok' | 'error' = 'ok') => setToast({ id: Date.now(), msg, tone }), []);
  const selected = articles.find((a) => a.id === selectedId) ?? null;
  const siteArticles = useMemo(() => (siteId ? articles.filter((a) => a.siteId === siteId) : articles), [articles, siteId]);
  const inStatus = useMemo(() => articles.filter((a) => a.status === status), [articles, status]);
  const items = useMemo(() => trendFirst(siteArticles.filter((a) => a.status === status)), [siteArticles, status]);
  // Articles that left this status (e.g. after a batch) drop out of the selection automatically.
  const visibleChecked = useMemo(() => new Set(items.filter((a) => checked.has(a.id)).map((a) => a.id)), [items, checked]);
  // Scheduling needs a per-article time, so it stays a single-article action.
  const batchActions = ACTIONS[status].filter((d) => d.action !== 'schedule');

  // Follow the open article when its status changes (e.g. after publishing).
  const selectedStatus = selected?.status;
  useEffect(() => { if (selectedStatus && selectedStatus !== status) setStatus(selectedStatus); }, [selectedStatus, status]);

  /** Run navigation now, or after confirming that unsaved edits will be discarded. */
  const guarded = (fn: () => void) => (dirty ? setGuard(() => fn) : fn());

  function openBatch(def: ActionDef) {
    const targets = items.filter((a) => visibleChecked.has(a.id));
    const open = () => {
      // Close the open article if it is part of the batch, so the view does not jump to its new status.
      if (selectedId && targets.some((a) => a.id === selectedId)) setSelectedId(null);
      setBatch({ def, targets });
    };
    if (selectedId && targets.some((a) => a.id === selectedId)) guarded(open); else open();
  }

  async function runBatch({ def, targets }: Batch) {
    const failures: string[] = [];
    for (let i = 0; i < targets.length; i++) {
      setProgress(i);
      const a = targets[i]!;
      try {
        await transitionArticle(a.id, { action: def.action, expectedVersion: a.version });
      } catch (e) {
        failures.push(`「${a.title}」${describeFailure(e)}`);
      }
    }
    setProgress(null);
    setBatch(null);
    const ok = targets.length - failures.length;
    if (failures.length === 0) notify(`${ok} 篇${DONE_MESSAGE[def.action]}`);
    else notify(`成功 ${ok} 篇，失敗 ${failures.length} 篇：${failures.join('；')}`, 'error');
  }

  if (state === 'denied') {
    return (
      <main className="signin">
        <div className="signin-box">
          <h1>沒有審稿權限</h1>
          <p>{user.email} 不在管理員名單中。請用已授權的帳號登入，或請管理員把這個帳號加入名單。</p>
          <button className="btn btn-neutral btn-block" onClick={() => signOut(auth)}>換一個帳號登入</button>
        </div>
      </main>
    );
  }

  const selectedSite = selected ? siteById(selected.siteId) : undefined;
  const warned = batch?.targets.filter((a) => a.termWarnings.length > 0) ?? [];

  return (
    <div className="console">
      <TopBar user={user} feed={state} />
      <SiteFilter articles={inStatus} current={siteId} onSelect={(s) => guarded(() => { setSiteId(s); setSelectedId(null); })} />
      <StatusRail articles={siteArticles} current={status} onSelect={(s) => guarded(() => { setStatus(s); setSelectedId(null); })} />
      <div className="workspace">
        <QueueList
          items={items} status={status} selectedId={selectedId} onSelect={(id) => guarded(() => setSelectedId(id))}
          checked={visibleChecked} onCheckedChange={setChecked} batchActions={batchActions} onBatch={openBatch}
        />
        {selected && selectedSite ? (
          <ArticlePane key={selected.id} site={selectedSite} article={selected} onDirtyChange={setDirty} notify={notify} />
        ) : selected ? (
          <section className="pane pane-empty"><p>找不到網站設定 {selected.siteId}（sites/{selected.siteId}/site.json）。</p></section>
        ) : (
          <section className="pane pane-empty"><p>從左側清單選一篇文章開始審稿，或勾選多篇一次處理。</p></section>
        )}
      </div>
      {guard && (
        <Dialog title="放棄未儲存的修改？" confirmLabel="放棄修改並離開" tone="danger" busy={false}
          onCancel={() => setGuard(null)} onConfirm={() => { const fn = guard; setGuard(null); setDirty(false); fn(); }}>
          <p>目前這篇文章有尚未儲存的修改，離開後會遺失。</p>
        </Dialog>
      )}
      {batch && (
        <Dialog
          title={`${batch.def.label}：${batch.targets.length} 篇`}
          confirmLabel={progress === null ? `${batch.def.label} ${batch.targets.length} 篇` : `處理中 ${progress + 1}/${batch.targets.length}`}
          tone={batch.def.tone === 'danger' ? 'danger' : 'primary'}
          busy={progress !== null}
          onCancel={() => setBatch(null)}
          onConfirm={() => runBatch(batch)}
        >
          {batch.def.confirm && <p>{batch.def.confirm}</p>}
          <ul className="batch-list">
            {batch.targets.map((a) => <li key={a.id}>{a.title}</li>)}
          </ul>
          {warned.length > 0 && (batch.def.action === 'publish') && (
            <p className="warn-inline">其中 {warned.length} 篇有需要確認的用詞：{warned.map((a) => a.title).join('、')}。</p>
          )}
        </Dialog>
      )}
      <div className="toast-region" aria-live="polite">
        {toast && <p key={toast.id} className={`toast toast-${toast.tone}`}>{toast.msg}</p>}
      </div>
    </div>
  );
}

export function App() {
  const { user, ready } = useAuth();
  if (!ready) return <main className="signin"><p role="status">載入中…</p></main>;
  return user ? <Console user={user} /> : <SignIn />;
}
