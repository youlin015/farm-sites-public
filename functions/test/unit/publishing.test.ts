import { describe, expect, it } from 'vitest';
import { needsRebuild } from '../../src/publishing';

const doc = (status: 'draft' | 'review' | 'scheduled' | 'published' | 'archived', version = 1) =>
  ({ status, version, siteId: 'daily-health' });

describe('needsRebuild', () => {
  it('rebuilds when an article is published or unpublished', () => {
    expect(needsRebuild(doc('review'), doc('published'))).toBe(true);
    expect(needsRebuild(doc('scheduled'), doc('published'))).toBe(true);
    expect(needsRebuild(doc('published'), doc('archived'))).toBe(true);
    expect(needsRebuild(doc('published'), undefined)).toBe(true);
  });
  it('rebuilds when a published article is edited', () => {
    expect(needsRebuild(doc('published', 2), doc('published', 3))).toBe(true);
  });
  it('ignores changes that never touch the public site', () => {
    expect(needsRebuild(undefined, doc('review'))).toBe(false);
    expect(needsRebuild(doc('review', 1), doc('review', 2))).toBe(false);
    expect(needsRebuild(doc('review'), doc('scheduled'))).toBe(false);
    expect(needsRebuild(doc('published', 3), doc('published', 3))).toBe(false);
  });
});
