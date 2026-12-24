import { getFirestore, type Transaction } from 'firebase-admin/firestore';
import type { Article, GenerationInfo, SiteConfig } from '../../shared/types';
import type { Caller } from './auth';
import { sha256 } from './auth';
import { ApiError } from './http';
import { getSite } from './sites';
import { checkTerms } from './terms';
import { checkSiteRules, type CreateInput, type UpdateInput } from './validate';

const db = () => getFirestore();
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const slugKey = (siteId: string, slug: string) => `${siteId}__${slug}`;
const toUtc = (iso: string | null) => (iso ? new Date(iso).toISOString() : null);

function assertTerms(site: SiteConfig, a: Pick<Article, 'title' | 'summary' | 'bodyMarkdown'>): string[] {
  const { blocked, warnings } = checkTerms(site, a.title, a.summary, a.bodyMarkdown);
  if (blocked.length) {
    throw new ApiError(422, 'BLOCKED_TERMS', `blocked terms found: ${blocked.join(', ')}`, { blocked, warnings });
  }
  return warnings;
}

function audit(tx: Transaction, articleId: string, entry: Record<string, unknown>): void {
  tx.set(db().collection(`articles/${articleId}/audit`).doc(), { ...entry, at: new Date().toISOString() });
}

function snapshot(tx: Transaction, a: Article, by: string): void {
  const { id, ...rest } = a;
  tx.set(db().doc(`articles/${id}/versions/${a.version}`), { ...rest, savedBy: by, savedAt: a.updatedAt });
}

export async function createArticle(
  input: CreateInput, site: SiteConfig, caller: Caller, idempotencyKey?: string,
): Promise<{ status: number; article: Article }> {
  checkSiteRules(site, input);
  if (input.status === 'scheduled' && !site.autoPublish && caller.kind !== 'admin') {
    throw new ApiError(403, 'FORBIDDEN', `site ${site.siteId} requires review; use status "review"`);
  }
  const termWarnings = assertTerms(site, input);
  const idemRef = idempotencyKey ? db().doc(`idempotency/${sha256(`${caller.producerId}:${idempotencyKey}`)}`) : null;

  return db().runTransaction(async (tx) => {
    if (idemRef) {
      const prev = await tx.get(idemRef);
      if (prev.exists) return { status: 200, article: prev.get('article') as Article };
    }
    const slugRef = db().doc(`slugIndex/${slugKey(site.siteId, input.slug)}`);
    if ((await tx.get(slugRef)).exists) {
      throw new ApiError(409, 'CONFLICT', `slug "${input.slug}" already exists on ${site.siteId}`);
    }

    const now = new Date().toISOString();
    const ref = db().collection('articles').doc();
    const generation: GenerationInfo = {
      source: input.generation?.source ?? 'manual',
      producerId: caller.producerId,
      model: input.generation?.model ?? null,
      prompt: input.generation?.prompt ?? null,
      generatedAt: toUtc(input.generation?.generatedAt ?? null),
    };
    const article: Article = {
      id: ref.id,
      siteId: site.siteId,
      slug: input.slug,
      title: input.title,
      summary: input.summary,
      category: input.category,
      tags: input.tags,
      bodyMarkdown: input.bodyMarkdown,
      coverImage: input.coverImage,
      references: input.references,
      status: input.status,
      publishAt: toUtc(input.publishAt),
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
      generation,
      trend: input.trend,
      termWarnings,
      version: 1,
    };
    const { id, ...doc } = article;
    tx.set(ref, doc);
    tx.set(slugRef, { articleId: id });
    snapshot(tx, article, caller.producerId);
    audit(tx, id, { action: 'create', by: caller.producerId, toStatus: article.status });
    if (idemRef) tx.set(idemRef, { article, expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS) });
    return { status: 201, article };
  });
}

export async function updateArticle(id: string, patch: UpdateInput, caller: Caller): Promise<Article> {
  const ref = db().doc(`articles/${id}`);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ApiError(404, 'NOT_FOUND', `article ${id} not found`);
    const current = { id, ...snap.data() } as Article;
    if (patch.expectedVersion && patch.expectedVersion !== current.version) {
      throw new ApiError(409, 'CONFLICT', `version mismatch: stored ${current.version}, expected ${patch.expectedVersion}`);
    }
    const site = getSite(current.siteId);
    const { expectedVersion: _ignored, ...changes } = patch;
    checkSiteRules(site, changes);
    const next: Article = { ...current, ...changes, version: current.version + 1, updatedAt: new Date().toISOString() };
    next.termWarnings = assertTerms(site, next);

    if (changes.slug && changes.slug !== current.slug) {
      const newSlugRef = db().doc(`slugIndex/${slugKey(site.siteId, changes.slug)}`);
      if ((await tx.get(newSlugRef)).exists) {
        throw new ApiError(409, 'CONFLICT', `slug "${changes.slug}" already exists on ${site.siteId}`);
      }
      tx.delete(db().doc(`slugIndex/${slugKey(site.siteId, current.slug)}`));
      tx.set(newSlugRef, { articleId: id });
    }
    const { id: _id, ...doc } = next;
    tx.set(ref, doc);
    snapshot(tx, next, caller.producerId);
    audit(tx, id, { action: 'update', by: caller.producerId, fields: Object.keys(changes), version: next.version });
    return next;
  });
}

export interface ArticleSummary {
  id: string; slug: string; title: string; summary: string; category: string;
  tags: string[]; status: Article['status']; publishAt: string | null; publishedAt: string | null; updatedAt: string;
}

/** Lightweight listing so producers can avoid duplicate topics and build internal links. */
export async function listArticles(siteId: string, since: string | null, limit: number): Promise<ArticleSummary[]> {
  let q = db().collection('articles').where('siteId', '==', siteId).orderBy('updatedAt', 'desc');
  if (since) q = q.where('updatedAt', '>=', new Date(since).toISOString());
  const snap = await q.limit(limit).get();
  return snap.docs.map((d) => {
    const a = d.data() as Omit<Article, 'id'>;
    return {
      id: d.id, slug: a.slug, title: a.title, summary: a.summary, category: a.category, tags: a.tags,
      status: a.status, publishAt: a.publishAt, publishedAt: a.publishedAt, updatedAt: a.updatedAt,
    };
  });
}

export type TransitionAction = 'submit' | 'publish' | 'schedule' | 'unschedule' | 'reject' | 'archive' | 'restore';

/** Allowed status moves. Admins may use all of them; API keys only those in KEY_ACTIONS. */
export const TRANSITIONS: Record<TransitionAction, { from: Article['status'][]; to: Article['status'] }> = {
  submit: { from: ['draft'], to: 'review' },
  publish: { from: ['review', 'scheduled'], to: 'published' },
  schedule: { from: ['review', 'scheduled'], to: 'scheduled' },
  unschedule: { from: ['scheduled'], to: 'review' },
  reject: { from: ['review', 'scheduled'], to: 'draft' },
  archive: { from: ['draft', 'review', 'scheduled', 'published'], to: 'archived' },
  restore: { from: ['archived'], to: 'draft' },
};

/** Status moves granted to individual API keys. Scheduling makes an article public later, so grant it per key. */
const KEY_ACTIONS = new Map<string, readonly TransitionAction[]>([['local-script', ['schedule', 'unschedule']]]);

const canTransition = (caller: Caller, action: TransitionAction): boolean =>
  caller.kind === 'admin' || (KEY_ACTIONS.get(caller.producerId)?.includes(action) ?? false);

export async function transitionArticle(
  id: string,
  t: { action: TransitionAction; publishAt?: string | null; note?: string; expectedVersion?: number },
  caller: Caller,
): Promise<Article> {
  if (!canTransition(caller, t.action)) throw new ApiError(403, 'FORBIDDEN', `this caller is not allowed to ${t.action} articles`);
  const rule = TRANSITIONS[t.action];
  const ref = db().doc(`articles/${id}`);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ApiError(404, 'NOT_FOUND', `article ${id} not found`);
    const current = { id, ...snap.data() } as Article;
    if (t.expectedVersion && t.expectedVersion !== current.version) {
      throw new ApiError(409, 'CONFLICT', `version mismatch: stored ${current.version}, expected ${t.expectedVersion}`);
    }
    if (!rule.from.includes(current.status)) {
      throw new ApiError(409, 'CONFLICT', `cannot ${t.action} an article in status "${current.status}"`);
    }
    const now = new Date();
    const next: Article = { ...current, status: rule.to, updatedAt: now.toISOString() };
    if (t.action === 'schedule') {
      const at = t.publishAt ? new Date(t.publishAt) : null;
      if (!at || Number.isNaN(at.getTime()) || at.getTime() <= now.getTime() + 60_000) {
        throw new ApiError(400, 'INVALID_ARGUMENT', 'publishAt must be at least 1 minute in the future');
      }
      next.publishAt = at.toISOString();
    }
    if (t.action === 'publish') {
      next.publishAt = null;
      next.publishedAt = current.publishedAt ?? now.toISOString();
    }
    if (t.action === 'unschedule' || t.action === 'reject') next.publishAt = null;

    const { id: _id, ...doc } = next;
    tx.set(ref, doc);
    audit(tx, id, {
      action: t.action, by: caller.producerId, fromStatus: current.status, toStatus: next.status,
      publishAt: next.publishAt, note: t.note ?? null,
    });
    return next;
  });
}
