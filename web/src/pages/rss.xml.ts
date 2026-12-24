import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { getPublishedArticles, effectiveDate } from '../lib/articles';
import { site } from '../lib/site';

export const GET: APIRoute = async () =>
  rss({
    title: site.name,
    description: site.description,
    site: site.url,
    items: (await getPublishedArticles()).slice(0, 50).map((a) => ({
      title: a.title,
      description: a.summary,
      link: `/posts/${a.slug}`,
      pubDate: new Date(effectiveDate(a)),
      categories: [a.category],
    })),
    customData: `<language>${site.locale}</language>`,
  });
