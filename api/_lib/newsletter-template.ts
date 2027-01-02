import * as cheerio from 'cheerio';
import {
  renderBleuProvenceNewsletterHtmlPure,
  type NewsletterTemplateInput,
} from './newsletter-html.js';
import type { ScrapedSiteContent } from './types.js';

export type { NewsletterTemplateInput };

export function isSafePublicUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL invalide.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Seules les URL http:// ou https:// sont autorisées.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host)
  ) {
    throw new Error('Cette adresse réseau n’est pas autorisée.');
  }

  return parsed;
}

function resolveAbsoluteUrl(candidate: string | undefined, baseUrl: string): string | null {
  if (!candidate?.trim()) return null;
  try {
    const resolved = new URL(candidate.trim(), baseUrl);
    if (resolved.protocol === 'https:' || resolved.protocol === 'http:') {
      return resolved.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function extractJsonLdDates($: cheerio.CheerioAPI): {
  eventDate: string | null;
  publishedAt: string | null;
} {
  let eventDate: string | null = null;
  let publishedAt: string | null = null;

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).text();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as unknown;
      const nodes = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const record = node as Record<string, unknown>;
        if (!eventDate && typeof record.startDate === 'string') {
          eventDate = record.startDate;
        }
        if (!publishedAt && typeof record.datePublished === 'string') {
          publishedAt = record.datePublished;
        }
        const graph = record['@graph'];
        if (Array.isArray(graph)) {
          for (const g of graph) {
            if (!g || typeof g !== 'object') continue;
            const gr = g as Record<string, unknown>;
            if (!eventDate && typeof gr.startDate === 'string') {
              eventDate = gr.startDate;
            }
            if (!publishedAt && typeof gr.datePublished === 'string') {
              publishedAt = gr.datePublished;
            }
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  return { eventDate, publishedAt };
}

export async function scrapeSiteContent(rawUrl: string): Promise<ScrapedSiteContent> {
  const safeUrl = isSafePublicUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  let html: string;
  let finalUrl = safeUrl.toString();
  try {
    const res = await fetch(safeUrl.toString(), {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'BleuProvenceCommandCenter/1.0 (+Newsletter-Composer)',
        Accept: 'text/html,application/xhtml+xml,*/*',
      },
    });
    if (!res.ok) {
      throw new Error(`Impossible de charger la page (HTTP ${res.status}).`);
    }
    finalUrl = res.url || finalUrl;
    html = await res.text();
  } finally {
    clearTimeout(timer);
  }

  const $ = cheerio.load(html);
  const title =
    $('meta[property="og:title"]').attr('content')?.trim() ||
    $('meta[name="twitter:title"]').attr('content')?.trim() ||
    $('h1').first().text().replace(/\s+/g, ' ').trim() ||
    $('title').first().text().replace(/\s+/g, ' ').trim() ||
    null;

  const description =
    $('meta[property="og:description"]').attr('content')?.trim() ||
    $('meta[name="description"]').attr('content')?.trim() ||
    $('meta[name="twitter:description"]').attr('content')?.trim() ||
    null;

  const rawImage =
    $('meta[property="og:image"]').attr('content') ||
    $('meta[name="twitter:image"]').attr('content') ||
    $('article img').first().attr('src') ||
    undefined;
  const imageUrl = resolveAbsoluteUrl(rawImage, finalUrl);

  const canonical = resolveAbsoluteUrl(
    $('link[rel="canonical"]').attr('href'),
    finalUrl
  );

  const { eventDate, publishedAt } = extractJsonLdDates($);

  const paragraphs: string[] = [];
  $('article p, main p').each((_, el) => {
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (text.length >= 40 && paragraphs.length < 4) {
      paragraphs.push(text);
    }
  });
  const excerpt = paragraphs.length > 0 ? paragraphs.join(' ').slice(0, 700) : null;

  return {
    url: canonical ?? finalUrl,
    title,
    description,
    imageUrl,
    eventDate,
    publishedAt,
    excerpt,
  };
}

export function renderBleuProvenceNewsletterHtml(input: NewsletterTemplateInput): string {
  const assetBaseUrl =
    input.assetBaseUrl || process.env.NEWSLETTER_ASSET_BASE_URL?.trim() || null;

  const vercelOrigin = (
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    ''
  )
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');

  const logoUrl =
    input.logoUrl ||
    (assetBaseUrl
      ? `${assetBaseUrl.replace(/\/+$/, '')}/bleu-provence-logo.png`
      : vercelOrigin
        ? `https://${vercelOrigin}/newsletter/bleu-provence-logo.png`
        : null);

  return renderBleuProvenceNewsletterHtmlPure({
    ...input,
    assetBaseUrl,
    logoUrl,
  });
}
