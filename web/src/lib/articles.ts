import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Article } from '../../../shared/types';
import { site } from './site';

// DATA_SOURCE=firestore (default for builds) reads via Application Default Credentials;
// DATA_SOURCE=mock reads web/mock/articles.json for offline layout work.
const source = process.env.DATA_SOURCE ?? 'firestore';

async function loadFromFirestore(): Promise<Article[]> {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  if (!getApps().length) initializeApp({ projectId: process.env.FIREBASE_PROJECT ?? 'demo-project' });
  const snap = await getFirestore()
    .collection('articles')
    .where('siteId', '==', site.siteId)
    .where('status', 'in', ['published', 'scheduled'])
    .get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Article);
}

function loadFromMock(): Article[] {
  return JSON.parse(readFileSync(resolve(process.cwd(), 'mock/articles.json'), 'utf8')) as Article[];
}

function isLive(a: Article, now: Date): boolean {
  if (a.siteId !== site.siteId) return false;
  if (a.status === 'published') return true;
  return a.status === 'scheduled' && a.publishAt !== null && new Date(a.publishAt) <= now;
}

export function effectiveDate(a: Article): string {
  return a.publishedAt ?? a.publishAt ?? a.createdAt;
}

let cache: Promise<Article[]> | null = null;

/** Live articles for the current site, newest first. Loaded once per build. */
export function getPublishedArticles(): Promise<Article[]> {
  cache ??= (async () => {
    const all = source === 'mock' ? loadFromMock() : await loadFromFirestore();
    const now = new Date();
    return all.filter((a) => isLive(a, now)).sort((a, b) => effectiveDate(b).localeCompare(effectiveDate(a)));
  })();
  return cache;
}
