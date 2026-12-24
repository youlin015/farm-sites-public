import type { Article, CoverImage, Reference } from '../../../shared/types';
import { auth } from './firebase';

const API_URL = import.meta.env.VITE_API_URL ?? 'https://service.example.com';

interface Envelope<T> { code: string; data: T; message: string }

export class ApiFailure extends Error {
  constructor(public status: number, public code: string, message: string, public data: unknown) {
    super(message);
  }
}

async function call<T>(path: string, method: string, body: unknown): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new ApiFailure(401, 'UNAUTHENTICATED', '登入已過期，請重新登入', null);
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !json) throw new ApiFailure(res.status, json?.code ?? 'NETWORK', json?.message ?? res.statusText, json?.data ?? null);
  return json.data;
}

export interface ContentPatch {
  slug?: string; title?: string; summary?: string; category?: string; tags?: string[];
  bodyMarkdown?: string; coverImage?: CoverImage | null; references?: Reference[]; expectedVersion?: number;
}

export type TransitionAction = 'submit' | 'publish' | 'schedule' | 'unschedule' | 'reject' | 'archive' | 'restore';

export const updateArticle = (id: string, patch: ContentPatch) => call<Article>(`/articles/${id}`, 'PATCH', patch);

export const transitionArticle = (
  id: string, body: { action: TransitionAction; publishAt?: string; note?: string; expectedVersion: number },
) => call<Article>(`/articles/${id}/transition`, 'POST', body);

/** Turn API failures into a sentence the reviewer can act on. */
export function describeFailure(err: unknown): string {
  if (!(err instanceof ApiFailure)) return '連線失敗，請檢查網路後再試一次。';
  switch (err.code) {
    case 'CONFLICT':
      return err.message.startsWith('version mismatch')
        ? '這篇文章剛被更新過。重新整理清單後再修改，避免覆蓋別人的變更。'
        : err.message.startsWith('slug') ? '這個網址代稱已經被其他文章使用，請換一個。' : `目前狀態不允許這個操作：${err.message}`;
    case 'BLOCKED_TERMS': {
      const blocked = (err.data as { blocked?: string[] } | null)?.blocked ?? [];
      return `內容含有不允許的用詞：${blocked.join('、')}。請改寫後再儲存。`;
    }
    case 'INVALID_ARGUMENT': {
      const issues = Array.isArray(err.data) ? (err.data as { path: string; message: string }[]) : [];
      return issues.length ? `欄位有誤：${issues.map((i) => `${i.path}（${i.message}）`).join('；')}` : err.message;
    }
    case 'FORBIDDEN':
      return '這個帳號沒有權限執行這個操作。';
    case 'UNAUTHENTICATED':
      return '登入已過期，請重新登入。';
    default:
      return `操作失敗：${err.message}`;
  }
}
