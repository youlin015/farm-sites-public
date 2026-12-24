import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createArticle, listArticles, updateArticle } from '../../src/articles';
import { resolveSite } from '../../src/sites';
import { createSchema } from '../../src/validate';
import type { Caller } from '../../src/auth';

const site = resolveSite('daily-health');
const caller: Caller = { producerId: 'local-script', kind: 'apiKey' };
const body = '規律作息可以幫助身體建立穩定的節奏。'.repeat(20);
const input = (over: Record<string, unknown> = {}) => createSchema.parse({
  siteId: 'daily-health', slug: 'sleep-routine', title: '建立固定作息', summary: '摘要', category: 'sleep', bodyMarkdown: body,
  references: [{ title: 'A', url: 'https://a.example' }, { title: 'B', url: 'https://b.example' }], ...over,
});

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('run under the Firestore emulator');
  if (!getApps().length) initializeApp({ projectId: 'demo-farm-sites' });
});
beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-farm-sites/databases/(default)/documents`, { method: 'DELETE' });
});

describe('createArticle', () => {
  it('creates in review with version, audit and slug index', async () => {
    const { status, article } = await createArticle(input(), site, caller);
    expect(status).toBe(201);
    expect(article).toMatchObject({ status: 'review', version: 1, generation: { source: 'manual', producerId: 'local-script' } });
    const db = getFirestore();
    expect((await db.doc(`articles/${article.id}/versions/1`).get()).exists).toBe(true);
    expect((await db.collection(`articles/${article.id}/audit`).get()).size).toBe(1);
    expect((await db.doc('slugIndex/daily-health__sleep-routine').get()).get('articleId')).toBe(article.id);
  });

  it('replays the same response for a repeated Idempotency-Key', async () => {
    const a = await createArticle(input(), site, caller, 'key-1');
    const b = await createArticle(input(), site, caller, 'key-1');
    expect(b.status).toBe(200);
    expect(b.article.id).toBe(a.article.id);
    expect((await getFirestore().collection('articles').get()).size).toBe(1);
  });

  it('rejects a duplicate slug on the same site with 409', async () => {
    await createArticle(input(), site, caller);
    await expect(createArticle(input(), site, caller)).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });
  });

  it('rejects blocked terms with 422 and records warnings', async () => {
    await expect(createArticle(input({ title: '神效助眠法' }), site, caller)).rejects.toMatchObject({ status: 422, code: 'BLOCKED_TERMS' });
    const { article } = await createArticle(input({ summary: '目前無法根治，但可以改善' }), site, caller);
    expect(article.termWarnings).toContain('根治');
  });

  it('refuses scheduled publishing when the site requires review', async () => {
    await expect(createArticle(input({ status: 'scheduled', publishAt: '2027-01-01T00:00:00Z' }), site, caller))
      .rejects.toMatchObject({ status: 403 });
  });
});

describe('updateArticle', () => {
  it('bumps version, snapshots, and moves the slug index', async () => {
    const { article } = await createArticle(input(), site, caller);
    const next = await updateArticle(article.id, { title: '新標題', slug: 'new-slug', expectedVersion: 1 }, caller);
    expect(next.version).toBe(2);
    const db = getFirestore();
    expect((await db.doc(`articles/${article.id}/versions/2`).get()).get('title')).toBe('新標題');
    expect((await db.doc('slugIndex/daily-health__sleep-routine').get()).exists).toBe(false);
    expect((await db.doc('slugIndex/daily-health__new-slug').get()).exists).toBe(true);
  });

  it('rejects a stale expectedVersion', async () => {
    const { article } = await createArticle(input(), site, caller);
    await expect(updateArticle(article.id, { title: 'x', expectedVersion: 5 }, caller)).rejects.toMatchObject({ status: 409 });
  });
});

describe('listArticles', () => {
  it('lists summaries for one site, newest first', async () => {
    await createArticle(input({ slug: 'a' }), site, caller);
    await createArticle(input({ slug: 'b' }), site, caller);
    const list = await listArticles('daily-health', null, 10);
    expect(list.map((a) => a.slug)).toEqual(['b', 'a']);
    expect(list[0]).not.toHaveProperty('bodyMarkdown');
  });
});

describe('transitionArticle', () => {
  const admin: Caller = { producerId: 'admin:owner@example.com', kind: 'admin' };

  it('lets admins publish from review and records the audit entry', async () => {
    const { transitionArticle } = await import('../../src/articles');
    const { article } = await createArticle(input(), site, caller);
    const next = await transitionArticle(article.id, { action: 'publish' }, admin);
    expect(next.status).toBe('published');
    expect(next.publishedAt).not.toBeNull();
    const audit = await getFirestore().collection(`articles/${article.id}/audit`).where('action', '==', 'publish').get();
    expect(audit.docs[0].get('fromStatus')).toBe('review');
  });

  it('rejects publishing by API key and illegal moves', async () => {
    const { transitionArticle } = await import('../../src/articles');
    const { article } = await createArticle(input(), site, caller);
    await expect(transitionArticle(article.id, { action: 'publish' }, caller)).rejects.toMatchObject({ status: 403 });
    await expect(transitionArticle(article.id, { action: 'restore' }, admin)).rejects.toMatchObject({ status: 409 });
  });

  it('lets the local-script key schedule and unschedule, but nothing else', async () => {
    const { transitionArticle } = await import('../../src/articles');
    const { article } = await createArticle(input(), site, caller);
    const future = new Date(Date.now() + 3600_000).toISOString();
    expect(await transitionArticle(article.id, { action: 'schedule', publishAt: future }, caller))
      .toMatchObject({ status: 'scheduled', publishAt: future });
    const audit = await getFirestore().collection(`articles/${article.id}/audit`).where('action', '==', 'schedule').get();
    expect(audit.docs[0].get('by')).toBe('local-script');
    for (const action of ['submit', 'publish', 'reject', 'archive', 'restore'] as const) {
      await expect(transitionArticle(article.id, { action }, caller)).rejects.toMatchObject({ status: 403 });
    }
    expect(await transitionArticle(article.id, { action: 'unschedule' }, caller)).toMatchObject({ status: 'review', publishAt: null });
  });

  it('does not let other API keys schedule', async () => {
    const { transitionArticle } = await import('../../src/articles');
    const { article } = await createArticle(input(), site, caller);
    const future = new Date(Date.now() + 3600_000).toISOString();
    await expect(transitionArticle(article.id, { action: 'schedule', publishAt: future }, { producerId: 'other', kind: 'apiKey' }))
      .rejects.toMatchObject({ status: 403 });
  });

  it('requires a future publishAt to schedule', async () => {
    const { transitionArticle } = await import('../../src/articles');
    const { article } = await createArticle(input(), site, caller);
    await expect(transitionArticle(article.id, { action: 'schedule', publishAt: '2020-01-01T00:00:00Z' }, admin))
      .rejects.toMatchObject({ status: 400 });
    const future = new Date(Date.now() + 3600_000).toISOString();
    const next = await transitionArticle(article.id, { action: 'schedule', publishAt: future }, admin);
    expect(next).toMatchObject({ status: 'scheduled', publishAt: future });
  });
});

describe('promoteDueArticles', () => {
  it('publishes only scheduled articles whose time has passed', async () => {
    const { promoteDueArticles } = await import('../../src/publishing');
    const db = getFirestore();
    const due = (await createArticle(input({ slug: 'due' }), site, caller)).article;
    const later = (await createArticle(input({ slug: 'later' }), site, caller)).article;
    await db.doc(`articles/${due.id}`).update({ status: 'scheduled', publishAt: '2026-01-01T00:00:00.000Z' });
    await db.doc(`articles/${later.id}`).update({ status: 'scheduled', publishAt: '2099-01-01T00:00:00.000Z' });

    expect(await promoteDueArticles(new Date('2026-06-01T00:00:00Z'))).toEqual([due.id]);
    expect((await db.doc(`articles/${due.id}`).get()).data()).toMatchObject({
      status: 'published', publishedAt: '2026-01-01T00:00:00.000Z', publishAt: null,
    });
    expect((await db.doc(`articles/${later.id}`).get()).get('status')).toBe('scheduled');
    const audit = await db.collection(`articles/${due.id}/audit`).where('by', '==', 'system:scheduler').get();
    expect(audit.size).toBe(1);
  });
});
