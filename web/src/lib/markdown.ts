import { Marked } from 'marked';

// Article bodies come from the API; raw HTML in markdown is escaped, not rendered.
const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Only web, mail and same-site links; blocks javascript:, data: and similar schemes. */
const isSafeUrl = (href: string) => /^(https?:|mailto:|\/(?!\/)|#)/i.test(href.trim());

const marked = new Marked({
  gfm: true,
  renderer: {
    html({ text }) {
      return escapeHtml(text);
    },
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      if (!isSafeUrl(href)) return text;
      const external = /^https?:/i.test(href);
      const t = title ? ` title="${escapeHtml(title)}"` : '';
      return `<a href="${escapeHtml(href)}"${t}${external ? ' rel="nofollow noopener" target="_blank"' : ''}>${text}</a>`;
    },
    image({ href, title, text }) {
      if (!/^https:/i.test(href)) return escapeHtml(text);
      const t = title ? ` title="${escapeHtml(title)}"` : '';
      return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}"${t} loading="lazy">`;
    },
  },
});

export function renderMarkdown(md: string): string {
  return marked.parse(md, { async: false });
}

/** Insert `adHtml` after every `every` top-level paragraphs, at most `max` times. */
export function injectAds(html: string, adHtml: string, every: number, max: number): string {
  if (!adHtml || every <= 0 || max <= 0) return html;
  let count = 0;
  let inserted = 0;
  return html.replace(/<\/p>\n?/g, (m) => {
    count += 1;
    if (inserted < max && count % every === 0) {
      inserted += 1;
      return `${m}${adHtml}`;
    }
    return m;
  });
}

export interface FaqItem { question: string; answer: string }

/** Heading that marks an article's FAQ section; each `### ` under it is one question. */
export const FAQ_HEADING = '常見問題';

/** Strip inline markdown so FAQ answers are plain text in JSON-LD. */
const plain = (md: string) =>
  md.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`>]/g, '')
    .replace(/^\s*(?:[-+]|\d+\.)\s+/gm, '').replace(/\s*\n\s*/g, ' ').trim();

/** FAQ items from the visible `## 常見問題` section, so FAQPage JSON-LD always matches the page. */
export function extractFaq(md: string): FaqItem[] {
  const section = new RegExp(`^## +${FAQ_HEADING}\\s*$([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm').exec(md);
  if (!section) return [];
  return section[1]!.split(/^### +/m).slice(1).flatMap((block) => {
    const [q = '', ...rest] = block.split(/\r?\n/);
    const question = plain(q);
    const answer = plain(rest.join('\n'));
    return question && answer ? [{ question, answer }] : [];
  });
}

/** Minimal front matter parser for trust pages (title/description only). */
export function parseFrontMatter(src: string): { data: Record<string, string>; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(src);
  if (!match) return { data: {}, body: src };
  const data: Record<string, string> = {};
  for (const line of (match[1] ?? '').split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) data[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { data, body: src.slice(match[0].length) };
}
