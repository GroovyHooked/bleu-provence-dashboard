import * as cheerio from 'cheerio';
import type { NewsletterContentType, ScrapedSiteContent } from './types.js';

export interface NewsletterTemplateInput {
  contentType: NewsletterContentType;
  eyebrow: string;
  headline: string;
  preheader?: string;
  bodyParagraphs: string[];
  ctaLabel: string;
  ctaUrl: string;
  imageUrl?: string | null;
  eventDate?: string | null;
}

const DEFAULT_SITE_URL = 'https://www.bleuprovencenaples.com';
const DEFAULT_RESY_URL = 'https://resy.com/cities/naples-fl/venues/bleu-provence';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHttpUrl(raw: string | null | undefined, fallback = DEFAULT_SITE_URL): string {
  if (!raw) return fallback;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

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
  const eyebrow = escapeHtml(input.eyebrow || 'From Our Table');
  const headline = escapeHtml(input.headline);
  const preheader = escapeHtml(input.preheader || input.headline);
  const ctaLabel = escapeHtml(input.ctaLabel || 'Discover More');
  const ctaUrl = escapeHtml(sanitizeHttpUrl(input.ctaUrl, DEFAULT_SITE_URL));
  const safeImageUrl = input.imageUrl ? escapeHtml(sanitizeHttpUrl(input.imageUrl, '')) : '';
  const eventDate = input.eventDate ? escapeHtml(input.eventDate) : '';

  const paragraphsHtml = input.bodyParagraphs
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.7;color:#2E3540;">${escapeHtml(p)}</p>`
    )
    .join('\n                ');

  const imageBlock = safeImageUrl
    ? `
            <tr>
              <td style="padding:0;line-height:0;">
                <a href="${ctaUrl}" style="text-decoration:none;border:0;display:block;">
                  <img src="${safeImageUrl}" alt="${headline}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;" />
                </a>
              </td>
            </tr>`
    : '';

  const eventDateBlock = eventDate
    ? `
                <p style="margin:0 0 18px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#9E7B42;">
                  ${eventDate}
                </p>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${headline}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4EFE6;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">
    ${preheader}
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F4EFE6;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background-color:#FAF7F2;border:1px solid #E5DCCB;border-radius:4px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td align="center" style="background-color:#13233C;padding:28px 24px 24px 24px;border-bottom:2px solid #C6A46C;">
              <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:2.5px;text-transform:uppercase;color:#FAF7F2;font-weight:400;">
                Bleu Provence
              </p>
              <p style="margin:6px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:2.2px;text-transform:uppercase;color:#D8BE8F;">
                Crayton Cove &middot; Naples, Florida
              </p>
            </td>
          </tr>
          ${imageBlock}
          <!-- Body -->
          <tr>
            <td style="padding:36px 36px 28px 36px;">
              <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#9E7B42;">
                ${eyebrow}
              </p>
              <h1 style="margin:0 0 16px 0;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.25;font-weight:400;color:#13233C;">
                ${headline}
              </h1>
              ${eventDateBlock}
              <div style="width:44px;height:1px;background-color:#C6A46C;margin:0 0 22px 0;"></div>
              ${paragraphsHtml}
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:26px 0 8px 0;">
                <tr>
                  <td align="center" style="background-color:#13233C;border-radius:3px;">
                    <a href="${ctaUrl}" style="display:inline-block;padding:13px 28px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#FAF7F2;text-decoration:none;">
                      ${ctaLabel}
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td align="center" style="padding:22px 28px 26px 28px;background-color:#F0E9DC;border-top:1px solid #E2D7C3;">
              <p style="margin:0 0 10px 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;">
                <a href="${DEFAULT_SITE_URL}" style="color:#13233C;text-decoration:none;font-weight:700;">bleuprovencenaples.com</a>
                &nbsp;&middot;&nbsp;
                <a href="${DEFAULT_RESY_URL}" style="color:#9E7B42;text-decoration:none;font-weight:700;">Reserve on Resy</a>
              </p>
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;color:#666D77;">
                1234 8th St S, Naples, FL 34102 &middot; Wine Spectator Grand Award
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
