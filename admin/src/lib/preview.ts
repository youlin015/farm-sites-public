import { renderMarkdown } from '../../../web/src/lib/markdown';

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Render markdown exactly like the public site, then mark warning terms in text nodes only. */
export function renderPreview(markdown: string, terms: string[]): string {
  const html = renderMarkdown(markdown);
  if (!terms.length) return html;
  const re = new RegExp(`(${[...terms].sort((a, b) => b.length - a.length).map(escapeRegExp).join('|')})`, 'g');
  return html
    .split(/(<[^>]+>)/)
    .map((part) => (part.startsWith('<') ? part : part.replace(re, '<mark class="term">$1</mark>')))
    .join('');
}

/** Find which of the site's warn terms appear (client-side, so edits update live). */
export function findTerms(text: string, terms: string[]): string[] {
  return terms.filter((t) => t && text.includes(t));
}
