// Shared domain types for web, functions and admin.

export type ArticleStatus = 'draft' | 'review' | 'scheduled' | 'published' | 'archived';

export interface Category {
  slug: string;
  name: string;
  description: string;
}

export interface AdSlotConfig {
  enabled: boolean;
  /** data-ad-slot id from AdSense; slot is not rendered until set. */
  slotId: string | null;
}

export interface SiteConfig {
  siteId: string;
  name: string;
  tagline: string;
  description: string;
  locale: string;
  /** Canonical origin, e.g. https://daily-health.web.app */
  url: string;
  /** Extra domains accepted by the article API as aliases of siteId. */
  domains: string[];
  theme: { primary: string; primaryDark: string; accent: string };
  categories: Category[];
  ymyl: {
    disclaimer: boolean;
    /** Wording for non-health YMYL sites; omitted = the health wording. */
    disclaimerText?: { footer: string; article: string };
    references: boolean;
    /** block: API rejects the article. warn: accepted, flagged for the reviewer. */
    bannedTerms: { block: string[]; warn: string[] };
  };
  /** When false, API-created articles always land in "review". */
  autoPublish: boolean;
  ads: {
    client: string | null;
    autoAds: boolean;
    slots: {
      belowTitle: AdSlotConfig;
      inArticle: AdSlotConfig & { everyParagraphs: number; maxCount: number };
      endOfArticle: AdSlotConfig;
      multiplex: AdSlotConfig;
      sidebar: AdSlotConfig;
    };
  };
  analytics: { ga4Id: string | null };
  contactEmail: string | null;
}

export interface CoverImage {
  url: string;
  alt: string;
  credit: string;
  sourceUrl: string;
}

export interface Reference {
  title: string;
  url: string;
  publisher?: string;
}

export interface GenerationInfo {
  /** "manual" for chat-produced drafts, otherwise the agent/script name. */
  source: string;
  producerId: string;
  model: string | null;
  prompt: string | null;
  generatedAt: string | null;
}

/** Set when the article was written for that day's trending search (Google Trends daily trends). */
export interface TrendInfo {
  keyword: string;
  /** YYYY-MM-DD, Asia/Taipei. */
  date: string;
}

export interface Article {
  id: string;
  siteId: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  bodyMarkdown: string;
  coverImage: CoverImage | null;
  references: Reference[];
  status: ArticleStatus;
  /** ISO 8601 strings at the web boundary. */
  publishAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  generation: GenerationInfo | null;
  /** Absent on articles created before the field existed. */
  trend?: TrendInfo | null;
  /** Soft banned terms found in title/summary/body, for the reviewer. */
  termWarnings: string[];
  version: number;
}
