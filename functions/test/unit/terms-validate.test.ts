import { describe, expect, it } from 'vitest';
import { checkTerms } from '../../src/terms';
import { createSchema, checkSiteRules } from '../../src/validate';
import { resolveSite } from '../../src/sites';

const site = resolveSite('daily-health');
const body = '這是一段足夠長的內文。'.repeat(30);
const base = {
  siteId: 'daily-health', slug: 'sleep-tips', title: '睡眠小技巧', summary: '摘要', category: 'sleep', bodyMarkdown: body,
  references: [{ title: 'A', url: 'https://a.example' }, { title: 'B', url: 'https://b.example' }],
};

describe('checkTerms', () => {
  it('separates blocked and warning terms', () => {
    const r = checkTerms(site, '這個方法保證有效', '目前無法根治，需要治療');
    expect(r.blocked).toEqual(['保證有效']);
    expect(r.warnings).toEqual(expect.arrayContaining(['根治', '治療', '保證']));
  });
  it('returns nothing for clean text', () => {
    expect(checkTerms(site, '規律作息有助睡眠')).toEqual({ blocked: [], warnings: [] });
  });
});

describe('createSchema', () => {
  it('defaults status to review', () => {
    expect(createSchema.parse(base).status).toBe('review');
  });
  it('rejects raw HTML in body', () => {
    expect(createSchema.safeParse({ ...base, bodyMarkdown: body + '<script>x</script>' }).success).toBe(false);
  });
  it('defaults trend to null and validates its date', () => {
    expect(createSchema.parse(base).trend).toBeNull();
    expect(createSchema.parse({ ...base, trend: { keyword: '流感', date: '2026-12-06' } }).trend).toEqual({ keyword: '流感', date: '2026-12-06' });
    expect(createSchema.safeParse({ ...base, trend: { keyword: '流感', date: '12/06' } }).success).toBe(false);
  });
  it('requires publishAt when scheduled', () => {
    expect(createSchema.safeParse({ ...base, status: 'scheduled' }).success).toBe(false);
  });
  it('requires siteId or domain', () => {
    const { siteId: _s, ...noSite } = base;
    expect(createSchema.safeParse(noSite).success).toBe(false);
    expect(createSchema.safeParse({ ...noSite, domain: 'daily-health.web.app' }).success).toBe(true);
  });
  it('rejects non-kebab slugs and http references', () => {
    expect(createSchema.safeParse({ ...base, slug: 'Sleep Tips' }).success).toBe(false);
    expect(createSchema.safeParse({ ...base, references: [{ title: 'x', url: 'http://x.example' }] }).success).toBe(false);
  });
});

describe('site rules', () => {
  it('resolves a site by domain alias', () => {
    expect(resolveSite(undefined, 'https://daily-health.web.app/').siteId).toBe('daily-health');
  });
  it('rejects unknown category and too few references', () => {
    expect(() => checkSiteRules(site, { category: 'supplements' })).toThrow(/category/);
    expect(() => checkSiteRules(site, { references: [{}] })).toThrow(/2 references/);
  });
});
