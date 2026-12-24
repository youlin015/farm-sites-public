import { initializeApp } from 'firebase-admin/app';
import { onRequest } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { authenticate } from './auth';
import { createArticle, listArticles, transitionArticle, updateArticle } from './articles';
import { ApiError, send } from './http';
import { resolveSite } from './sites';
import { createSchema, parse, transitionSchema, updateSchema } from './validate';
import { dispatchRebuild, needsRebuild, promoteDueArticles } from './publishing';
import type { Article } from '../../shared/types';

initializeApp();
const API_KEYS = defineSecret('API_KEYS');
const GITHUB_DISPATCH_TOKEN = defineSecret('GITHUB_DISPATCH_TOKEN');

export const api = onRequest(
  {
    region: 'asia-east1', secrets: [API_KEYS], maxInstances: 5, memory: '256MiB', timeoutSeconds: 30,
    // Browser access only from the admin console; producers call server-to-server.
    cors: ['https://demo-project.web.app', 'https://service.example.com', 'http://localhost:5173'],
  },
  async (req, res) => {
    try {
      const caller = await authenticate(req, API_KEYS.value());
      const parts = req.path.split('/').filter(Boolean); // ["articles", ":id"?]
      if (parts[0] !== 'articles' || parts.length > 3) throw new ApiError(404, 'NOT_FOUND', `no route for ${req.path}`);

      if (parts.length === 1 && req.method === 'POST') {
        const input = parse(createSchema, req.body);
        const site = resolveSite(input.siteId, input.domain);
        const { status, article } = await createArticle(input, site, caller, req.header('idempotency-key'));
        logger.info('article created', { id: article.id, siteId: site.siteId, producer: caller.producerId, replay: status === 200 });
        return send(res, status, status === 201 ? 'CREATED' : 'OK', article);
      }
      if (parts.length === 1 && req.method === 'GET') {
        const site = resolveSite(req.query.siteId as string | undefined, req.query.domain as string | undefined);
        const since = typeof req.query.since === 'string' ? req.query.since : null;
        if (since && Number.isNaN(Date.parse(since))) throw new ApiError(400, 'INVALID_ARGUMENT', 'since must be an ISO date');
        const limit = Math.min(Math.max(Number(req.query.limit ?? 100) || 100, 1), 500);
        return send(res, 200, 'OK', await listArticles(site.siteId, since, limit));
      }
      if (parts.length === 2 && req.method === 'PATCH') {
        const article = await updateArticle(parts[1], parse(updateSchema, req.body), caller);
        logger.info('article updated', { id: article.id, version: article.version, producer: caller.producerId });
        return send(res, 200, 'OK', article);
      }
      if (parts.length === 3 && parts[2] === 'transition' && req.method === 'POST') {
        const article = await transitionArticle(parts[1], parse(transitionSchema, req.body), caller);
        logger.info('article transitioned', { id: article.id, status: article.status, by: caller.producerId });
        return send(res, 200, 'OK', article);
      }
      throw new ApiError(405, 'METHOD_NOT_ALLOWED', `${req.method} not allowed on ${req.path}`);
    } catch (err) {
      if (err instanceof ApiError) return send(res, err.status, err.code, err.data, err.message);
      logger.error('unhandled API error', err);
      return send(res, 500, 'INTERNAL', null, 'internal error');
    }
  },
);

export const onArticleWritten = onDocumentWritten(
  { document: 'articles/{id}', region: 'asia-east1', secrets: [GITHUB_DISPATCH_TOKEN], maxInstances: 2 },
  async (event) => {
    const before = event.data?.before.data() as Article | undefined;
    const after = event.data?.after.data() as Article | undefined;
    if (!needsRebuild(before, after)) return;
    const siteId = after?.siteId ?? before?.siteId ?? 'unknown';
    try {
      await dispatchRebuild(GITHUB_DISPATCH_TOKEN.value(), { siteId, articleId: event.params.id });
    } catch (err) {
      // Not retried: the daily scheduled build in GitHub Actions is the safety net.
      logger.error('site rebuild dispatch failed', { siteId, articleId: event.params.id, err: String(err) });
    }
  },
);

export const promoteScheduled = onSchedule(
  { schedule: 'every 15 minutes', timeZone: 'Asia/Taipei', region: 'asia-east1', maxInstances: 1 },
  async () => {
    const promoted = await promoteDueArticles();
    if (promoted.length) logger.info('scheduled articles published', { promoted });
  },
);
