import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { generateGeminiResult, parseGeminiModel } from './_lib/gemini.js';
import {
  isSafePublicUrl,
  renderBleuProvenceNewsletterHtml,
  scrapeSiteContent,
} from './_lib/newsletter-template.js';
import type {
  GeminiModelId,
  NewsletterContentType,
  NewsletterDraftResponse,
  ScrapedSiteContent,
} from './_lib/types.js';

interface NewsletterDraftBody {
  url?: string;
  contentType?: NewsletterContentType;
  title?: string;
  summary?: string;
  imageUrl?: string;
  eventDate?: string;
  model?: GeminiModelId;
}

const CONTENT_TYPE_LABELS: Record<NewsletterContentType, { eyebrow: string; desc: string }> = {
  article: {
    eyebrow: 'Journal & Stories',
    desc: 'an editorial article posted on Bleu Provence’s website',
  },
  event: {
    eyebrow: 'Upcoming Event',
    desc: 'a special dinner, tasting, or event at Bleu Provence',
  },
  recipe: {
    eyebrow: 'From Chef’s Kitchen',
    desc: 'a Provençal recipe shared on Bleu Provence’s website',
  },
  press: {
    eyebrow: 'In the Press',
    desc: 'a press feature mentioning Bleu Provence',
  },
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  try {
    const body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body || '{}') as NewsletterDraftBody)
        : ((req.body ?? {}) as NewsletterDraftBody);

    const contentType: NewsletterContentType =
      body.contentType && body.contentType in CONTENT_TYPE_LABELS ? body.contentType : 'article';
    const typeMeta = CONTENT_TYPE_LABELS[contentType];

    let scraped: ScrapedSiteContent | undefined;
    const rawUrl = body.url?.trim() || '';
    if (rawUrl) {
      isSafePublicUrl(rawUrl);
      try {
        scraped = await scrapeSiteContent(rawUrl);
      } catch {
        // Si le site bloque le fetch, on continue avec les champs manuels éventuels
        if (!body.title?.trim() && !body.summary?.trim()) {
          throw new Error(
            'Impossible de lire cette URL automatiquement. Renseignez un titre ou un résumé.'
          );
        }
      }
    }

    const resolvedTitle = body.title?.trim() || scraped?.title || '';
    const resolvedSummary =
      body.summary?.trim() || scraped?.excerpt || scraped?.description || '';
    const resolvedImage = body.imageUrl?.trim() || scraped?.imageUrl || null;
    const resolvedEventDate = body.eventDate?.trim() || scraped?.eventDate || null;
    const resolvedUrl = scraped?.url || rawUrl || 'https://www.bleuprovencenaples.com';

    if (!resolvedTitle && !resolvedSummary) {
      return res.status(400).json({
        error: 'Collez une URL valide ou indiquez au moins un titre / résumé.',
      });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      return res.status(400).json({
        error: 'Ajoutez GEMINI_API_KEY dans Vercel pour générer la newsletter.',
      });
    }

    const selectedModel = parseGeminiModel(body.model);
    const prompt = [
      'You are the Marketing Director of Bleu Provence, an acclaimed French fine-dining restaurant and Wine Spectator Grand Award wine cellar in Naples, Florida (Crayton Cove).',
      `Write refined, warm, understated luxury email newsletter copy in English (never cheesy, no emojis, no exclamation marks overload) to promote ${typeMeta.desc}:`,
      resolvedTitle ? `- Title: ${resolvedTitle}` : '',
      resolvedEventDate ? `- Date: ${resolvedEventDate}` : '',
      resolvedSummary ? `- Source excerpt: ${resolvedSummary}` : '',
      `- Destination URL: ${resolvedUrl}`,
      '',
      'Return STRICT JSON ONLY with these exact keys:',
      '- "subject": Compelling Constant Contact email subject line (max 60 characters).',
      '- "preheader": Short inbox preview text (max 95 characters).',
      `- "eyebrow": Short uppercase category label (e.g. "${typeMeta.eyebrow}").`,
      '- "headline": Elegant editorial headline for the email (max 70 characters).',
      '- "bodyParagraphs": Array of 2 or 3 crisp, inviting paragraphs (2-3 sentences each) that make subscribers want to click through (and subtly invite them to visit or reserve).',
      '- "ctaLabel": Short button label (e.g. "Read the Article", "View Event & Reserve", "Get the Recipe").',
    ]
      .filter(Boolean)
      .join('\n');

    const aiResult = await generateGeminiResult({
      prompt,
      model: selectedModel,
      jsonMode: true,
      maxOutputTokens: 2048,
      feature: 'press-draft',
    });

    const jsonMatch = aiResult.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Réponse IA invalide (JSON introuvable).');
    }

    const parsed = JSON.parse(jsonMatch[0]) as {
      subject?: string;
      preheader?: string;
      eyebrow?: string;
      headline?: string;
      bodyParagraphs?: string[];
      ctaLabel?: string;
    };

    const eyebrow = parsed.eyebrow?.trim() || typeMeta.eyebrow;
    const headline = parsed.headline?.trim() || resolvedTitle || 'News from Bleu Provence';
    const subject = parsed.subject?.trim() || headline.slice(0, 60);
    const preheader = parsed.preheader?.trim() || resolvedSummary.slice(0, 95) || headline;
    const bodyParagraphs =
      Array.isArray(parsed.bodyParagraphs) && parsed.bodyParagraphs.length > 0
        ? parsed.bodyParagraphs.filter((p) => typeof p === 'string' && p.trim().length > 0)
        : [resolvedSummary || 'Discover the latest from Bleu Provence in Naples, Florida.'];
    const ctaLabel =
      parsed.ctaLabel?.trim() ||
      (contentType === 'event'
        ? 'View Event Details'
        : contentType === 'recipe'
          ? 'Get the Recipe'
          : 'Read the Story');

    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader || 'https';
    const hostHeader = req.headers['x-forwarded-host'] ?? req.headers.host;
    const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
    const assetBaseUrl =
      process.env.NEWSLETTER_ASSET_BASE_URL?.trim() ||
      (host ? `${proto}://${host}/newsletter` : null);

    const html = renderBleuProvenceNewsletterHtml({
      contentType,
      eyebrow,
      headline,
      preheader,
      bodyParagraphs,
      ctaLabel,
      ctaUrl: resolvedUrl,
      imageUrl: resolvedImage,
      eventDate: resolvedEventDate,
      assetBaseUrl,
    });

    const payload: NewsletterDraftResponse = {
      contentType,
      subject,
      preheader,
      eyebrow,
      headline,
      bodyParagraphs,
      ctaLabel,
      ctaUrl: resolvedUrl,
      imageUrl: resolvedImage,
      eventDate: resolvedEventDate,
      html,
      model: aiResult.model,
      generatedAt: new Date().toISOString(),
      scraped,
    };

    return res.status(200).json(payload);
  } catch (err) {
    return res.status(500).json({
      error:
        err instanceof Error ? err.message : 'Erreur lors de la génération de la newsletter.',
    });
  }
}
