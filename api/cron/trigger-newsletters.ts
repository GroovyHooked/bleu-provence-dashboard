import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateNewsletterCopy } from '../_lib/ai-events.js';
import { isAuthenticated, verifyCronAuth } from '../_lib/auth.js';
import { createCcHtmlDraftCampaign, sendCcTestEmail } from '../_lib/constant-contact.js';
import { renderBleuProvenceNewsletterHtml } from '../_lib/newsletter-template.js';
import { getEventsDueForNewsletter, markEventDraftReady } from '../_lib/notion.js';
import type {
  TriggerNewsletterItemSummary,
  TriggerNewslettersResponse,
} from '../_lib/types.js';

const DEFAULT_EVENT_CTA_URL = 'https://resy.com/cities/naples-fl/venues/bleu-provence';

const nyDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function getTodayIsoNewYork(now: Date = new Date()): string {
  return nyDateFormatter.format(now); // YYYY-MM-DD
}

async function isAuthorizedRequest(req: VercelRequest): Promise<boolean> {
  if (verifyCronAuth(req)) return true;
  try {
    return await isAuthenticated(req);
  } catch {
    return false;
  }
}

function parseDryRun(req: VercelRequest): boolean {
  const queryVal = Array.isArray(req.query.dryRun) ? req.query.dryRun[0] : req.query.dryRun;
  if (queryVal === 'true' || queryVal === '1') return true;
  if (req.method === 'POST' && req.body) {
    try {
      const parsed =
        typeof req.body === 'string'
          ? (JSON.parse(req.body || '{}') as { dryRun?: unknown })
          : (req.body as { dryRun?: unknown });
      if (parsed.dryRun === true || parsed.dryRun === 'true') return true;
    } catch {
      // Ignore invalid JSON body
    }
  }
  return false;
}

function getTestNewsletterRecipients(): string[] {
  const raw = process.env.TEST_NEWSLETTER_EMAIL?.trim() ?? '';
  return raw
    .split(/[,;\s]+/)
    .map((email) => email.trim())
    .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    .slice(0, 5);
}

function resolveLogoAndAssets(req: VercelRequest): {
  assetBaseUrl: string | null;
  logoUrl: string | null;
} {
  const assetBaseUrl = process.env.NEWSLETTER_ASSET_BASE_URL?.trim() || null;
  const rawHost =
    (Array.isArray(req.headers['x-forwarded-host'])
      ? req.headers['x-forwarded-host'][0]
      : req.headers['x-forwarded-host']) ||
    req.headers.host ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    '';
  const cleanHost = rawHost.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const proto =
    cleanHost.startsWith('localhost') || cleanHost.startsWith('127.0.0.1') ? 'http' : 'https';

  const logoUrl = assetBaseUrl
    ? `${assetBaseUrl.replace(/\/+$/, '')}/bleu-provence-logo.png`
    : cleanHost
      ? `${proto}://${cleanHost}/newsletter/bleu-provence-logo.png`
      : null;

  return { assetBaseUrl, logoUrl };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }

  if (!(await isAuthorizedRequest(req))) {
    return res.status(401).json({ error: 'Accès non autorisé.' });
  }

  const dryRun = parseDryRun(req);
  const todayIso = getTodayIsoNewYork();

  try {
    const dueEvents = await getEventsDueForNewsletter(todayIso);
    const testRecipients = getTestNewsletterRecipients();
    const { assetBaseUrl, logoUrl } = resolveLogoAndAssets(req);

    const processed: TriggerNewsletterItemSummary[] = [];
    const errors: string[] = [];

    for (const event of dueEvents) {
      try {
        const copy = await generateNewsletterCopy({
          title: event.title,
          eventDate: event.eventDate,
          pageContent: event.pageContent,
        });

        const ctaUrl = event.eventUrl || DEFAULT_EVENT_CTA_URL;
        const imageUrl = event.imageUrl || null;

        const html = renderBleuProvenceNewsletterHtml({
          contentType: copy.contentType,
          eyebrow: copy.eyebrow,
          headline: copy.headline,
          preheader: copy.preheader,
          bodyParagraphs: copy.bodyParagraphs,
          ctaLabel: copy.ctaLabel,
          ctaUrl,
          imageUrl,
          eventDate: copy.eventDateDisplay || event.eventDate,
          assetBaseUrl,
          logoUrl,
        });

        if (dryRun) {
          processed.push({
            pageId: event.pageId,
            title: event.title,
            eventDate: event.eventDate,
            contentType: copy.contentType,
            subject: copy.subject,
            preheader: copy.preheader,
            headline: copy.headline,
            ctaUrl,
            testEmailSent: false,
            notionUpdated: false,
            htmlPreviewLength: html.length,
          });
          continue;
        }

        // 1. Create Constant Contact draft ONLY (never auto-send to subscribers)
        const campaignName = `[Auto J-7] ${event.title} (${event.eventDate})`.slice(0, 80);
        const ccDraft = await createCcHtmlDraftCampaign({
          name: campaignName,
          subject: copy.subject,
          preheader: copy.preheader,
          htmlContent: html,
        });

        // 2. Mark Notion as "Brouillon prêt" immediately once draft exists to prevent duplicate CC drafts
        let notionUpdated = false;
        try {
          await markEventDraftReady(event.pageId, ccDraft.campaignId);
          notionUpdated = true;
        } catch (notionErr) {
          const msg = notionErr instanceof Error ? notionErr.message : 'Erreur mise à jour Notion';
          errors.push(`Notion (${event.title}) : ${msg}`);
        }

        // 3. Send test email (fail-soft so draft + Notion update remain preserved)
        let testEmailSent = false;
        let testEmailError: string | undefined;
        let sentRecipients: string[] | undefined;

        if (testRecipients.length === 0) {
          testEmailError =
            'TEST_NEWSLETTER_EMAIL non configuré : brouillon créé sans envoi de mail de test.';
        } else {
          try {
            const testResult = await sendCcTestEmail({
              campaignActivityId: ccDraft.campaignActivityId,
              recipients: testRecipients,
              personalMessage: `Brouillon automatique J-7 pour "${event.title}" (${event.eventDate}). Éditer dans Constant Contact : ${ccDraft.editUrl}`,
            });
            testEmailSent = true;
            sentRecipients = testResult.recipients;
          } catch (testErr) {
            testEmailError =
              testErr instanceof Error ? testErr.message : 'Échec de l’envoi du mail de test.';
            errors.push(`Email test (${event.title}) : ${testEmailError}`);
          }
        }

        processed.push({
          pageId: event.pageId,
          title: event.title,
          eventDate: event.eventDate,
          contentType: copy.contentType,
          subject: copy.subject,
          preheader: copy.preheader,
          headline: copy.headline,
          ctaUrl,
          ccCampaignId: ccDraft.campaignId,
          ccEditUrl: ccDraft.editUrl,
          testEmailSent,
          testEmailRecipients: sentRecipients,
          ...(testEmailError ? { testEmailError } : {}),
          notionUpdated,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur inconnue';
        errors.push(`Événement "${event.title}" (${event.pageId}) : ${message}`);
      }
    }

    const payload: TriggerNewslettersResponse = {
      dryRun,
      todayIso,
      dueCount: dueEvents.length,
      processed,
      errors,
    };

    return res.status(200).json(payload);
  } catch (err) {
    return res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'Échec de la vérification des newsletters J-7.',
    });
  }
}
