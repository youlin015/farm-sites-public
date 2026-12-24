import type { Article, Reference } from '../../../shared/types';
import type { ContentPatch } from './api';

export interface Draft {
  title: string; summary: string; slug: string; category: string; tagsText: string; bodyMarkdown: string;
  coverUrl: string; coverAlt: string; coverCredit: string; coverSourceUrl: string; references: Reference[];
}

export function toDraft(a: Pick<Article, 'title' | 'summary' | 'slug' | 'category' | 'tags' | 'bodyMarkdown' | 'coverImage' | 'references'>): Draft {
  return {
    title: a.title, summary: a.summary, slug: a.slug, category: a.category, tagsText: a.tags.join('、'),
    bodyMarkdown: a.bodyMarkdown,
    coverUrl: a.coverImage?.url ?? '', coverAlt: a.coverImage?.alt ?? '',
    coverCredit: a.coverImage?.credit ?? '', coverSourceUrl: a.coverImage?.sourceUrl ?? '',
    references: a.references.map((r) => ({ ...r })),
  };
}

const parseTags = (s: string) => s.split(/[、,，\s]+/).map((t) => t.trim()).filter(Boolean);

/** Client-side checks that give a precise message before the API is called. */
export function draftProblems(d: Draft): string[] {
  const problems: string[] = [];
  const cover = [d.coverUrl, d.coverAlt, d.coverCredit, d.coverSourceUrl];
  if (cover.some(Boolean) && !cover.every(Boolean)) problems.push('封面圖的網址、替代文字、攝影者、來源頁面要全部填寫，或全部留空。');
  if (d.references.some((r) => !r.title.trim() || !r.url.trim())) problems.push('每一則參考資料都需要標題和網址，空白的請刪除。');
  return problems;
}

/** Only the fields that changed, so the API records an accurate audit trail. */
export function diffDraft(original: Draft, d: Draft): ContentPatch {
  const patch: ContentPatch = {};
  if (d.title !== original.title) patch.title = d.title.trim();
  if (d.summary !== original.summary) patch.summary = d.summary.trim();
  if (d.slug !== original.slug) patch.slug = d.slug.trim();
  if (d.category !== original.category) patch.category = d.category;
  if (d.tagsText !== original.tagsText) patch.tags = parseTags(d.tagsText);
  if (d.bodyMarkdown !== original.bodyMarkdown) patch.bodyMarkdown = d.bodyMarkdown;
  const coverChanged = ['coverUrl', 'coverAlt', 'coverCredit', 'coverSourceUrl'].some(
    (k) => d[k as keyof Draft] !== original[k as keyof Draft],
  );
  if (coverChanged) {
    patch.coverImage = d.coverUrl
      ? { url: d.coverUrl.trim(), alt: d.coverAlt.trim(), credit: d.coverCredit.trim(), sourceUrl: d.coverSourceUrl.trim() }
      : null;
  }
  if (JSON.stringify(d.references) !== JSON.stringify(original.references)) {
    patch.references = d.references.map((r) => ({
      title: r.title.trim(), url: r.url.trim(), ...(r.publisher?.trim() ? { publisher: r.publisher.trim() } : {}),
    }));
  }
  return patch;
}
