import { z } from 'zod';
import type { SiteConfig } from '../../shared/types';
import { ApiError } from './http';

const httpsUrl = z.string().url().refine((u) => u.startsWith('https://'), 'must be https');
const rawHtml = /<\/?[a-zA-Z][^>]*>/;

const coverImage = z.object({
  url: httpsUrl,
  alt: z.string().min(1).max(200),
  credit: z.string().min(1).max(120),
  sourceUrl: httpsUrl,
});

const reference = z.object({
  title: z.string().min(1).max(300),
  url: httpsUrl,
  publisher: z.string().max(120).optional(),
});

const generation = z.object({
  source: z.string().min(1).max(60),
  model: z.string().max(120).nullable().optional(),
  prompt: z.string().max(20000).nullable().optional(),
  generatedAt: z.string().datetime({ offset: true }).nullable().optional(),
});

const trend = z.object({
  keyword: z.string().min(1).max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD'),
});

const content = {
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase letters, digits and hyphens').max(80),
  title: z.string().min(1).max(120),
  summary: z.string().min(1).max(300),
  category: z.string().min(1),
  tags: z.array(z.string().min(1).max(30)).max(10).default([]),
  bodyMarkdown: z.string().min(200).max(50000).refine((s) => !rawHtml.test(s), 'raw HTML is not allowed in bodyMarkdown'),
  coverImage: coverImage.nullable().default(null),
  references: z.array(reference).max(10).default([]),
};

export const createSchema = z
  .object({
    siteId: z.string().optional(),
    domain: z.string().optional(),
    ...content,
    status: z.enum(['draft', 'review', 'scheduled']).default('review'),
    publishAt: z.string().datetime({ offset: true }).nullable().default(null),
    generation: generation.optional(),
    trend: trend.nullable().default(null),
  })
  .refine((v) => v.siteId || v.domain, { message: 'siteId or domain is required', path: ['siteId'] })
  .refine((v) => v.status !== 'scheduled' || v.publishAt, { message: 'publishAt is required when status is scheduled', path: ['publishAt'] });

export const updateSchema = z
  .object({
    slug: content.slug,
    title: content.title,
    summary: content.summary,
    category: content.category,
    tags: z.array(z.string().min(1).max(30)).max(10),
    bodyMarkdown: content.bodyMarkdown,
    coverImage: coverImage.nullable(),
    references: z.array(reference).max(10),
    trend: trend.nullable(),
    /** Optimistic concurrency: reject when the stored version differs. */
    expectedVersion: z.number().int().positive(),
  })
  .partial()
  .refine((v) => Object.keys(v).some((k) => k !== 'expectedVersion'), 'nothing to update');

export const transitionSchema = z.object({
  action: z.enum(['submit', 'publish', 'schedule', 'unschedule', 'reject', 'archive', 'restore']),
  publishAt: z.string().datetime({ offset: true }).nullable().optional(),
  note: z.string().max(500).optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export type CreateInput = z.infer<typeof createSchema>;
export type UpdateInput = z.infer<typeof updateSchema>;

export function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) {
    const issues = r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw new ApiError(400, 'INVALID_ARGUMENT', 'request body is invalid', issues);
  }
  return r.data;
}

/** Site-specific rules that the generic schema cannot express. */
export function checkSiteRules(site: SiteConfig, v: { category?: string; references?: unknown[] }): void {
  if (v.category !== undefined && !site.categories.some((c) => c.slug === v.category)) {
    throw new ApiError(400, 'INVALID_ARGUMENT', `category must be one of: ${site.categories.map((c) => c.slug).join(', ')}`);
  }
  if (site.ymyl.references && v.references !== undefined && v.references.length < 2) {
    throw new ApiError(400, 'INVALID_ARGUMENT', 'this site requires at least 2 references');
  }
}
