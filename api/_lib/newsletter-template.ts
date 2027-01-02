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
  assetBaseUrl?: string | null;
  logoUrl?: string | null;
}

const DEFAULT_SITE_URL = 'https://www.bleuprovencenaples.com';
const DEFAULT_MENU_URL = 'https://www.bleuprovencenaples.com/menu';
const DEFAULT_GIFT_CARD_URL = 'https://www.bleuprovencenaples.com/giftcard';
const DEFAULT_WINES_URL = 'https://bleuprovencefinewines.com';
const DEFAULT_RESY_URL = 'https://resy.com/cities/naples-fl/venues/bleu-provence';
const DEFAULT_RESY_IOS_URL = 'https://apps.apple.com/us/app/resy/id866163372';
const DEFAULT_RESY_ANDROID_URL = 'https://play.google.com/store/apps/details?id=com.resy.android';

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
        `<p class="bp-dark-text" style="margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.7;color:#2E3540;">${escapeHtml(p)}</p>`
    )
    .join('\n                ');

  const preheaderPadding = '&zwnj;&nbsp;'.repeat(90);
  const showReserveShortcut = !ctaUrl.toLowerCase().includes('resy.com');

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

const RECURRING_IMAGE_URLS = {
  roland: 'https://files.constantcontact.com/10b326c0101/810f690c-48c5-48dc-8ef0-008f697892c1.jpg',
  happyHour: 'https://files.constantcontact.com/10b326c0101/0220567c-9544-4685-b9c0-0f09c3c8f6fb.jpg',
  curbside: 'https://files.constantcontact.com/10b326c0101/1c519fe4-dd2b-43af-ac31-2e19720c8684.jpg',
  perfectPairing: 'https://files.constantcontact.com/10b326c0101/4c75823c-5ac6-488d-b29e-2af2afdc7796.jpg',
  giftCard: 'https://files.constantcontact.com/10b326c0101/01523a25-2d3a-4d11-870f-5a0599a4920a.png',
  resy: 'https://files.constantcontact.com/10b326c0101/c622c0f7-9f09-4e34-a089-3be8debc5c94.jpg',
  wineSpectator: 'https://files.constantcontact.com/10b326c0101/aed695ea-da8e-4f54-a46a-9fd2a7647df8.jpg',
} as const;

  const customBaseRaw = (input.assetBaseUrl || process.env.NEWSLETTER_ASSET_BASE_URL || '').trim();
  const customBase = customBaseRaw ? sanitizeHttpUrl(customBaseRaw, '').replace(/\/+$/, '') : '';

  const resolveAssetUrl = (key: keyof typeof RECURRING_IMAGE_URLS, fallbackFile: string) =>
    escapeHtml(customBase ? `${customBase}/${fallbackFile}` : RECURRING_IMAGE_URLS[key]);

  const vercelOrigin = (
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    ''
  )
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  const resolvedLogoUrl = escapeHtml(
    input.logoUrl
      ? sanitizeHttpUrl(input.logoUrl, '')
      : customBase
        ? `${customBase}/bleu-provence-logo.png`
        : vercelOrigin
          ? `https://${vercelOrigin}/newsletter/bleu-provence-logo.png`
          : '/newsletter/bleu-provence-logo.png'
  );

  const renderFeatureRow = (opts: {
    imageSrc: string;
    imageAlt: string;
    eyebrowText?: string;
    title: string;
    subtitle?: string;
    bodyHtml: string;
    linkHref?: string;
    imageHref?: string;
    borderTop?: boolean;
    compactMobileImage?: boolean;
  }) => {
    const imgClass = opts.compactMobileImage
      ? 'bp-feature-img bp-feature-img-compact'
      : 'bp-feature-img';
    const imgTag = `<img class="${imgClass}" src="${opts.imageSrc}" alt="${escapeHtml(opts.imageAlt)}" width="210" style="display:block;width:210px;max-width:100%;height:auto;border:0;border-radius:3px;outline:none;text-decoration:none;" />`;
    const wrappedImg = opts.imageHref
      ? `<a href="${escapeHtml(opts.imageHref)}" style="text-decoration:none;border:0;display:block;">${imgTag}</a>`
      : imgTag;
    const borderStyle = opts.borderTop === false ? '' : 'border-top:1px solid #E5DCCB;';
    return `
          <tr>
            <td class="bp-feature-cell bp-dark-card bp-dark-border" style="padding:24px 36px;${borderStyle}background-color:#FAF7F2;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
                <tr>
                  <td class="bp-stack-col bp-stack-img-col" width="210" valign="top" style="width:210px;padding:0;vertical-align:top;">
                    ${wrappedImg}
                  </td>
                  <td class="bp-stack-spacer" width="22" style="width:22px;font-size:1px;line-height:1px;">&nbsp;</td>
                  <td class="bp-stack-col" valign="top" style="padding:0;vertical-align:top;text-align:left;">
                    ${
                      opts.eyebrowText
                        ? `<p class="bp-dark-gold" style="margin:0 0 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#9E7B42;">${escapeHtml(opts.eyebrowText)}</p>`
                        : ''
                    }
                    <h2 class="bp-dark-heading" style="margin:0 0 6px 0;font-family:Georgia,'Times New Roman',serif;font-size:19px;line-height:1.25;font-weight:400;color:#13233C;">
                      ${
                        opts.linkHref
                          ? `<a class="bp-dark-heading" href="${escapeHtml(opts.linkHref)}" style="color:#13233C;text-decoration:none;">${escapeHtml(opts.title)}</a>`
                          : escapeHtml(opts.title)
                      }
                    </h2>
                    ${
                      opts.subtitle
                        ? `<p class="bp-dark-gold" style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;letter-spacing:0.6px;color:#9E7B42;">${escapeHtml(opts.subtitle)}</p>`
                        : ''
                    }
                    ${opts.bodyHtml}
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
  };

  const recurringSectionsHtml = `
          <!-- Section Divider: At Bleu Provence -->
          <tr>
            <td class="bp-divider-cell bp-dark-divider bp-dark-border" align="center" style="padding:20px 36px 18px 36px;border-top:1px solid #E5DCCB;border-bottom:1px solid #E5DCCB;background-color:#F7F2E8;">
              <p class="bp-dark-gold" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:2.4px;text-transform:uppercase;color:#9E7B42;">
                Also at Bleu Provence
              </p>
              <table role="presentation" width="36" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:10px auto 0 auto;border-collapse:collapse;">
                <tr>
                  <td height="1" style="height:1px;font-size:1px;line-height:1px;background-color:#C6A46C;">&nbsp;</td>
                </tr>
              </table>
            </td>
          </tr>
          ${renderFeatureRow({
            imageSrc: resolveAssetUrl('roland', 'roland-richardson.jpg'),
            imageAlt: 'Sir Roland Richardson at Bleu Provence',
            eyebrowText: 'Crayton Room Exhibition',
            title: 'Sir Roland Richardson at Bleu Provence',
            bodyHtml: `<p class="bp-dark-text" style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:15px;line-height:1.6;color:#2E3540;">A selection of original works by <strong>Sir Roland Richardson</strong> remains exhibited in the Crayton Room. Take a quiet moment to discover them over dinner or a glass of wine.</p>`,
            borderTop: false,
          })}
          ${renderFeatureRow({
            imageSrc: resolveAssetUrl('happyHour', 'happy-hour.jpg'),
            imageAlt: 'Happy Hour at the Bar at Bleu',
            eyebrowText: 'The Bar at Bleu',
            title: 'Happy Hour at the Bar at Bleu',
            subtitle: 'Daily · 5–6 PM',
            linkHref: DEFAULT_MENU_URL,
            imageHref: DEFAULT_MENU_URL,
            bodyHtml: `<p class="bp-dark-text" style="margin:0 0 10px 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;line-height:1.6;color:#2E3540;">Join us from 5–6pm at the Bar at Bleu for <strong>$10 Featured Glasses of Wine</strong>, <strong>$12 Featured Cocktails</strong>, and <strong>$8–15 Small Bites</strong>.</p>
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;">
                <a class="bp-dark-link" href="${DEFAULT_MENU_URL}" style="color:#13233C;text-decoration:underline;">Happy hour details &rarr;</a>
              </p>`,
          })}
          ${renderFeatureRow({
            imageSrc: resolveAssetUrl('curbside', 'curbside-togo.jpg'),
            imageAlt: 'Curbside Pick-up and To-Go at Bleu Provence',
            eyebrowText: 'At Home',
            title: 'Curbside Pick-up / To-Go',
            linkHref: DEFAULT_MENU_URL,
            imageHref: DEFAULT_MENU_URL,
            bodyHtml: `<p class="bp-dark-text" style="margin:0 0 10px 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;line-height:1.6;color:#2E3540;">For To-Go Orders, call <a class="bp-dark-link" href="tel:2392618239" style="color:#13233C;font-weight:700;text-decoration:none;">239-261-8239</a> between 4–7pm for pick-up between 5–8pm.</p>
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;">
                <a class="bp-dark-link" href="${DEFAULT_MENU_URL}" style="color:#13233C;text-decoration:underline;">View our Dinner Menu &rarr;</a>
              </p>`,
          })}
          ${renderFeatureRow({
            imageSrc: resolveAssetUrl('perfectPairing', 'perfect-pairing.jpg'),
            imageAlt: 'Retail Wine and Artisanal Black Olive Provençal Tapenade',
            eyebrowText: 'Fine Wines & Pantry',
            title: 'The Perfect Pairing To-Go',
            linkHref: DEFAULT_WINES_URL,
            imageHref: DEFAULT_WINES_URL,
            bodyHtml: `<p class="bp-dark-text" style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:15px;line-height:1.6;color:#2E3540;">Pair a bottle from our <a class="bp-dark-link" href="${DEFAULT_WINES_URL}" style="color:#13233C;font-weight:700;text-decoration:underline;">retail wine shop</a> with our family-recipe <strong>Artisanal Black Olive Provençal Tapenade</strong> ($12.99) for an effortless taste of Provence at home.</p>`,
          })}
          ${renderFeatureRow({
            imageSrc: resolveAssetUrl('giftCard', 'gift-card.jpg'),
            imageAlt: 'Bleu Provence Gift Card',
            eyebrowText: 'Gift Cards',
            title: 'Give the Gift of Bleu',
            linkHref: DEFAULT_GIFT_CARD_URL,
            imageHref: DEFAULT_GIFT_CARD_URL,
            bodyHtml: `<p class="bp-dark-text" style="margin:0 0 8px 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;line-height:1.6;color:#2E3540;">Bleu Provence Gift Cards are the perfect gift for any occasion, all year round. Purchase your gift cards <a class="bp-dark-link" href="${DEFAULT_GIFT_CARD_URL}" style="color:#13233C;font-weight:700;text-decoration:underline;">online</a>, stop in, or call <a class="bp-dark-link" href="tel:2392618239" style="color:#13233C;font-weight:700;text-decoration:none;">(239) 261-8239</a>.</p>
              <p class="bp-dark-muted" style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:13px;font-style:italic;color:#666D77;">* We are happy to mail your gift cards to your recipients — just let us know.</p>`,
          })}
          ${renderFeatureRow({
            imageSrc: resolveAssetUrl('resy', 'resy-logo.png'),
            imageAlt: 'Resy Reservations',
            eyebrowText: 'Reservations',
            title: 'Manage your Reservations',
            linkHref: DEFAULT_RESY_URL,
            imageHref: DEFAULT_RESY_URL,
            compactMobileImage: true,
            bodyHtml: `<p class="bp-dark-text" style="margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;line-height:1.6;color:#2E3540;">Download the <a class="bp-dark-link" href="${DEFAULT_RESY_URL}" style="color:#13233C;font-weight:700;text-decoration:underline;">RESY App</a> to your phone or tablet, and manage your reservations anytime, anywhere.</p>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
                <tr>
                  <td align="center" style="background-color:#13233C;border:1px solid #C6A46C;border-radius:3px;padding:8px 13px;">
                    <a href="${DEFAULT_RESY_IOS_URL}" style="display:inline-block;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#FAF7F2;text-decoration:none;white-space:nowrap;">App Store</a>
                  </td>
                  <td width="8" style="width:8px;font-size:1px;line-height:1px;">&nbsp;</td>
                  <td align="center" style="background-color:#13233C;border:1px solid #C6A46C;border-radius:3px;padding:8px 13px;">
                    <a href="${DEFAULT_RESY_ANDROID_URL}" style="display:inline-block;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#FAF7F2;text-decoration:none;white-space:nowrap;">Google Play</a>
                  </td>
                </tr>
              </table>`,
          })}
          <!-- Wine Spectator Grand Award -->
          <tr>
            <td class="bp-ws-cell bp-dark-card bp-dark-border" align="center" style="padding:28px 36px 26px 36px;border-top:1px solid #E5DCCB;background-color:#FAF7F2;">
              <img class="bp-ws-img" src="${resolveAssetUrl('wineSpectator', 'wine-spectator-grand-award.png')}" alt="Wine Spectator Grand Award 2015-2026" width="380" style="display:block;width:100%;max-width:380px;height:auto;border:0;margin:0 auto 12px auto;" />
              <p class="bp-ws-caption bp-dark-heading" style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:15px;font-style:italic;letter-spacing:0.4px;color:#13233C;">
                One of only 99 in the world.
              </p>
            </td>
          </tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${headline}</title>
  <style type="text/css">
    :root {
      color-scheme: light dark;
      supported-color-schemes: light dark;
    }
    body, table, td, p, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      -ms-interpolation-mode: bicubic;
      border: 0;
      outline: none;
      text-decoration: none;
    }
    @media (prefers-color-scheme: dark) {
      .bp-header-cell {
        background-color: #F7F2E8 !important;
      }
      .bp-dark-bg {
        background-color: #0F1A2B !important;
      }
      .bp-dark-card {
        background-color: #17263D !important;
      }
      .bp-dark-divider {
        background-color: #1D2F4A !important;
      }
      .bp-dark-footer {
        background-color: #122034 !important;
      }
      .bp-dark-border {
        border-color: #2B3E5C !important;
      }
      .bp-dark-heading {
        color: #FAF7F2 !important;
      }
      .bp-dark-text {
        color: #E6E1D6 !important;
      }
      .bp-dark-muted {
        color: #B8C0CC !important;
      }
      .bp-dark-gold {
        color: #D8BE8F !important;
      }
      .bp-dark-link {
        color: #D8BE8F !important;
      }
      .bp-cta-td {
        background-color: #C6A46C !important;
      }
      .bp-cta-link {
        background-color: #C6A46C !important;
        border-color: #C6A46C !important;
        color: #13233C !important;
      }
    }
    @media only screen and (max-width: 520px) {
      .bp-outer-pad {
        padding: 16px 8px !important;
      }
      .bp-card-pad {
        padding: 28px 20px 22px 20px !important;
      }
      .bp-divider-cell {
        padding: 18px 20px 16px 20px !important;
      }
      .bp-feature-cell {
        padding: 22px 20px !important;
      }
      .bp-ws-cell {
        padding: 20px 0 22px 0 !important;
      }
      .bp-ws-img {
        width: 100% !important;
        max-width: 100% !important;
        height: auto !important;
      }
      .bp-ws-caption {
        padding: 0 20px !important;
      }
      .bp-stack-col {
        display: block !important;
        width: 100% !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
      }
      .bp-stack-spacer {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
        font-size: 0 !important;
        line-height: 0 !important;
      }
      .bp-stack-img-col {
        padding: 0 0 16px 0 !important;
      }
      .bp-feature-img {
        width: 100% !important;
        max-width: 100% !important;
        height: auto !important;
      }
      .bp-feature-img-compact {
        width: 140px !important;
        max-width: 140px !important;
        height: auto !important;
        margin: 0 auto !important;
      }
    }
  </style>
</head>
<body class="bp-dark-bg" style="margin:0;padding:0;background-color:#F4EFE6;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px;mso-hide:all;">
    ${preheader}${preheaderPadding}
  </div>
  <table class="bp-dark-bg" role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F4EFE6;border-collapse:collapse;">
    <tr>
      <td class="bp-outer-pad" align="center" style="padding:32px 16px;">
        <table class="bp-dark-card bp-dark-border" role="presentation" width="600" align="center" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background-color:#FAF7F2;border:1px solid #E5DCCB;border-radius:4px;border-collapse:separate;border-spacing:0;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td class="bp-header-cell" align="center" style="background-color:#F7F2E8;padding:26px 24px 22px 24px;border-bottom:2px solid #C6A46C;">
              <a href="${DEFAULT_SITE_URL}" style="text-decoration:none;border:0;display:inline-block;">
                <img src="${resolvedLogoUrl}" alt="Bleu Provence" width="240" style="display:block;width:240px;max-width:100%;height:auto;margin:0 auto;border:0;outline:none;text-decoration:none;font-family:Georgia,'Times New Roman',serif;font-size:24px;color:#13233C;" />
              </a>
              <p style="margin:10px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:2.2px;text-transform:uppercase;color:#9E7B42;">
                Crayton Cove &middot; Naples, Florida
              </p>
            </td>
          </tr>
          ${imageBlock}
          <!-- Body -->
          <tr>
            <td class="bp-card-pad bp-dark-card" style="padding:36px 36px 28px 36px;background-color:#FAF7F2;">
              <p class="bp-dark-gold" style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#9E7B42;">
                ${eyebrow}
              </p>
              <h1 class="bp-dark-heading" style="margin:0 0 16px 0;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.25;font-weight:400;color:#13233C;">
                ${headline}
              </h1>
              ${eventDateBlock}
              <table role="presentation" width="44" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px 0;border-collapse:collapse;">
                <tr>
                  <td height="1" style="height:1px;font-size:1px;line-height:1px;background-color:#C6A46C;">&nbsp;</td>
                </tr>
              </table>
              ${paragraphsHtml}
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:26px 0 8px 0;border-collapse:collapse;">
                <tr>
                  <td class="bp-cta-td" align="center" style="background-color:#13233C;border-radius:3px;">
                    <a class="bp-cta-link" href="${ctaUrl}" style="display:inline-block;background-color:#13233C;border-top:13px solid #13233C;border-bottom:13px solid #13233C;border-left:28px solid #13233C;border-right:28px solid #13233C;border-radius:3px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#FAF7F2;text-decoration:none;white-space:nowrap;">
                      ${ctaLabel}
                    </a>
                  </td>
                </tr>
              </table>
              ${
                showReserveShortcut
                  ? `<p class="bp-dark-muted" style="margin:12px 0 4px 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;line-height:1.5;color:#666D77;">
                or <a class="bp-dark-gold" href="${DEFAULT_RESY_URL}" style="color:#9E7B42;font-weight:700;text-decoration:underline;">Reserve a Table &rarr;</a>
              </p>`
                  : ''
              }
            </td>
          </tr>
          ${recurringSectionsHtml}
          <!-- Footer -->
          <tr>
            <td class="bp-dark-footer bp-dark-border" align="center" style="padding:22px 28px 26px 28px;background-color:#F0E9DC;border-top:1px solid #E2D7C3;">
              <p style="margin:0 0 10px 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.8;letter-spacing:1.2px;text-transform:uppercase;">
                <a class="bp-dark-heading" href="${DEFAULT_SITE_URL}" style="color:#13233C;text-decoration:none;font-weight:700;white-space:nowrap;">bleuprovencenaples.com</a>
                &nbsp;&middot;&nbsp;
                <a class="bp-dark-gold" href="${DEFAULT_RESY_URL}" style="color:#9E7B42;text-decoration:none;font-weight:700;white-space:nowrap;">Reserve on Resy</a>
              </p>
              <p class="bp-dark-muted" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;color:#666D77;">
                1234 8th St S, Naples, FL 34102 &middot; (239) 261-8239 &middot; Wine Spectator Grand Award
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
