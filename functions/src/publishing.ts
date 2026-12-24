import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import type { Article } from '../../shared/types';

const REPO = 'youlin015/farm-sites';
type Doc = Pick<Article, 'status' | 'version' | 'siteId'> | undefined;

/** A rebuild is needed when an article enters/leaves the public site, or a public article changes. */
export function needsRebuild(before: Doc, after: Doc): boolean {
  const was = before?.status === 'published';
  const is = after?.status === 'published';
  if (!was && !is) return false;
  return was !== is || before?.version !== after?.version;
}

/** Ask GitHub Actions to rebuild and deploy the public sites (workflow listens to `publish`). */
export async function dispatchRebuild(token: string, payload: Record<string, string>): Promise<void> {
  if (!token.startsWith('github_pat_') && !token.startsWith('ghp_')) {
    logger.warn('GITHUB_DISPATCH_TOKEN is not configured; skipping site rebuild', payload);
    return;
  }
  const res = await fetch(`https://api.github.com/repos/${REPO}/dispatches`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'farm-sites-functions' },
    body: JSON.stringify({ event_type: 'publish', client_payload: payload }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`GitHub dispatch failed: ${res.status} ${await res.text()}`);
  logger.info('site rebuild dispatched', payload);
}

/** Move scheduled articles whose publishAt has passed to published. Returns promoted ids. */
export async function promoteDueArticles(now = new Date()): Promise<string[]> {
  const db = getFirestore();
  const due = await db.collection('articles')
    .where('status', '==', 'scheduled')
    .where('publishAt', '<=', now.toISOString())
    .get();
  const promoted: string[] = [];
  for (const doc of due.docs) {
    const ok = await db.runTransaction(async (tx) => {
      const snap = await tx.get(doc.ref);
      const a = snap.data() as Article | undefined;
      // Re-check inside the transaction: an admin may have unscheduled it meanwhile.
      if (!a || a.status !== 'scheduled' || !a.publishAt || a.publishAt > now.toISOString()) return false;
      tx.update(doc.ref, { status: 'published', publishedAt: a.publishedAt ?? a.publishAt, publishAt: null, updatedAt: now.toISOString() });
      tx.set(doc.ref.collection('audit').doc(), {
        action: 'publish', by: 'system:scheduler', fromStatus: 'scheduled', toStatus: 'published',
        publishAt: null, note: `scheduled for ${a.publishAt}`, at: now.toISOString(),
      });
      return true;
    });
    if (ok) promoted.push(doc.id);
  }
  return promoted;
}
