import type { VercelRequest, VercelResponse } from '@vercel/node';
import { extractEventFromEmail } from '../_lib/ai-events.js';
import { isAuthenticated, verifyCronAuth } from '../_lib/auth.js';
import {
  applyLabelToMessage,
  DEFAULT_PROCESSED_LABEL,
  ensureLabel,
  fetchUnprocessedEventEmails,
} from '../_lib/gmail.js';
import { createEventPage, eventExistsByGmailId } from '../_lib/notion.js';
import type { IngestEventItemSummary, IngestEventsResponse } from '../_lib/types.js';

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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }

  if (!(await isAuthorizedRequest(req))) {
    return res.status(401).json({ error: 'Accès non autorisé.' });
  }

  const dryRun = parseDryRun(req);

  try {
    const emails = await fetchUnprocessedEventEmails();
    const labelId = !dryRun && emails.length > 0 ? await ensureLabel(DEFAULT_PROCESSED_LABEL) : null;

    let created = 0;
    let ignored = 0;
    const errors: string[] = [];
    const items: IngestEventItemSummary[] = [];

    for (const email of emails) {
      try {
        const alreadyInNotion = await eventExistsByGmailId(email.id);
        if (alreadyInNotion) {
          if (!dryRun && labelId) {
            await applyLabelToMessage(email.id, labelId);
          }
          ignored += 1;
          items.push({
            emailId: email.id,
            subject: email.subject,
            from: email.from,
            action: 'duplicate',
          });
          continue;
        }

        const extracted = await extractEventFromEmail({
          from: email.from,
          subject: email.subject,
          date: email.date,
          body: email.body,
        });

        let notionPageId: string | null = null;
        let notionPageUrl: string | null = null;

        if (extracted.is_event) {
          if (!dryRun) {
            const page = await createEventPage(extracted, {
              id: email.id,
              from: email.from,
              subject: email.subject,
              body: email.body,
              attachmentNames: email.attachmentNames,
            });
            notionPageId = page.pageId;
            notionPageUrl = page.url;
          }
          created += 1;
          items.push({
            emailId: email.id,
            subject: email.subject,
            from: email.from,
            action: 'created',
            isEvent: true,
            title: extracted.title,
            eventDate: extracted.event_date,
            needsClarification: extracted.needs_clarification,
            notionPageId,
            notionPageUrl,
          });
        } else {
          ignored += 1;
          items.push({
            emailId: email.id,
            subject: email.subject,
            from: email.from,
            action: 'ignored',
            isEvent: false,
            title: extracted.title || undefined,
            eventDate: extracted.event_date,
          });
        }

        // Apply Gmail label for both created events and ignored non-events (unless dryRun)
        if (!dryRun && labelId) {
          await applyLabelToMessage(email.id, labelId);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur inconnue';
        errors.push(`Email "${email.subject}" (${email.id}) : ${message}`);
        items.push({
          emailId: email.id,
          subject: email.subject,
          from: email.from,
          action: 'error',
          error: message,
        });
      }
    }

    const payload: IngestEventsResponse = {
      dryRun,
      scanned: emails.length,
      created,
      ignored,
      errors,
      items,
    };

    return res.status(200).json(payload);
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Échec du scan Gmail vers Notion.',
    });
  }
}
