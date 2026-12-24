import type { ArticleStatus } from '../../../shared/types';
import type { TransitionAction } from './api';

export const PIPELINE: ArticleStatus[] = ['draft', 'review', 'scheduled', 'published'];

export const STATUS_LABEL: Record<ArticleStatus, string> = {
  draft: '草稿', review: '待審', scheduled: '已排程', published: '已發布', archived: '已封存',
};

export interface ActionDef {
  action: TransitionAction;
  label: string;
  tone: 'primary' | 'neutral' | 'danger';
  /** Ask before running: irreversible or public-facing. */
  confirm?: string;
}

const publish: ActionDef = { action: 'publish', label: '立即發布', tone: 'primary', confirm: '文章會在網站重新建置後公開（約 3 分鐘）。確定要發布嗎？' };
const archive: ActionDef = { action: 'archive', label: '封存', tone: 'danger', confirm: '封存後文章會從網站移除，之後可以還原為草稿。確定要封存嗎？' };
const reject: ActionDef = { action: 'reject', label: '退回草稿', tone: 'neutral' };

export const ACTIONS: Record<ArticleStatus, ActionDef[]> = {
  draft: [{ action: 'submit', label: '送審', tone: 'primary' }, archive],
  review: [publish, { action: 'schedule', label: '排程發布', tone: 'neutral' }, reject, archive],
  scheduled: [publish, { action: 'schedule', label: '修改排程時間', tone: 'neutral' }, { action: 'unschedule', label: '取消排程', tone: 'neutral' }, reject, archive],
  published: [archive],
  archived: [{ action: 'restore', label: '還原為草稿', tone: 'neutral' }],
};

export const DONE_MESSAGE: Record<TransitionAction, string> = {
  submit: '已送審', publish: '已發布，網站將在幾分鐘內更新', schedule: '已排程', unschedule: '已取消排程',
  reject: '已退回草稿', archive: '已封存', restore: '已還原為草稿',
};

const fmt = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});
export const formatTime = (iso: string | null | undefined) => (iso ? fmt.format(new Date(iso)) : '');
