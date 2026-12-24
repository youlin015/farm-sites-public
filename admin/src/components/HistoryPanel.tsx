import type { VersionEntry, AuditEntry } from '../hooks/useHistory';
import { STATUS_LABEL, formatTime } from '../lib/status';
import type { ArticleStatus } from '../../../shared/types';

interface Props {
  versions: VersionEntry[]; audit: AuditEntry[]; currentVersion: number;
  onRestore: (v: VersionEntry) => void; restoreDisabled: boolean;
}

const ACTION_LABEL: Record<string, string> = {
  create: '建立', update: '修改內容', submit: '送審', publish: '發布', schedule: '排程', unschedule: '取消排程',
  reject: '退回草稿', archive: '封存', restore: '還原',
};
const who = (by: string) => by.replace(/^admin:/, '');
const statusLabel = (s?: string) => (s ? STATUS_LABEL[s as ArticleStatus] ?? s : '');

export function HistoryPanel({ versions, audit, currentVersion, onRestore, restoreDisabled }: Props) {
  return (
    <div className="history">
      <section>
        <h3>內容版本</h3>
        <ol className="history-list">
          {versions.map((v) => (
            <li key={v.n}>
              <div>
                <strong>第 {v.n} 版</strong>{v.n === currentVersion && <span className="badge-current">目前版本</span>}
                <p className="history-meta">{formatTime(v.savedAt)}，{who(v.savedBy)}</p>
                <p className="history-title">{v.title}</p>
              </div>
              {v.n !== currentVersion && (
                <button className="btn btn-neutral" disabled={restoreDisabled} onClick={() => onRestore(v)}>載入這個版本</button>
              )}
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3>操作紀錄</h3>
        <ol className="history-list">
          {audit.map((e) => (
            <li key={e.id}>
              <div>
                <strong>{ACTION_LABEL[e.action] ?? e.action}</strong>
                {e.fromStatus && e.toStatus && <span className="history-move">{statusLabel(e.fromStatus)} 改為 {statusLabel(e.toStatus)}</span>}
                <p className="history-meta">{formatTime(e.at)}，{who(e.by)}</p>
                {e.fields && <p className="history-meta">修改欄位：{e.fields.join('、')}</p>}
                {e.publishAt && <p className="history-meta">排定發布：{formatTime(e.publishAt)}</p>}
                {e.note && <p className="history-note">{e.note}</p>}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
