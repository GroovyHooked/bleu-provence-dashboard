import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import {
  buildCcEditUrl,
  createCcHtmlDraftCampaign,
  fetchConstantContactSummary,
  sendCcTestEmail,
  updateCcHtmlDraftActivity,
} from './_lib/constant-contact.js';

interface CreateDraftBody {
  campaignId?: string;
  campaignActivityId?: string;
  name?: string;
  subject?: string;
  preheader?: string;
  htmlContent?: string;
  fromName?: string;
  fromEmail?: string;
  replyToEmail?: string;
}

interface TestSendBody {
  campaignActivityId?: string;
  subject?: string;
  preheader?: string;
  htmlContent?: string;
  recipients?: string[];
  personalMessage?: string;
}

function parseBody<T>(req: VercelRequest): T {
  return typeof req.body === 'string'
    ? (JSON.parse(req.body || '{}') as T)
    : ((req.body ?? {}) as T);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;

  if (req.method === 'GET') {
    try {
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const data = await fetchConstantContactSummary(forceRefresh);
      return res.status(200).json(data);
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la récupération des données Constant Contact.',
      });
    }
  }

  if (req.method === 'POST') {
    try {
      const body = parseBody<CreateDraftBody>(req);
      if (!body.subject?.trim() || !body.htmlContent?.trim()) {
        return res.status(400).json({
          error: 'Objet et contenu HTML requis pour créer un brouillon.',
        });
      }
      if (body.campaignActivityId?.trim() && body.campaignId?.trim()) {
        await updateCcHtmlDraftActivity({
          campaignActivityId: body.campaignActivityId.trim(),
          subject: body.subject.trim(),
          preheader: body.preheader?.trim(),
          htmlContent: body.htmlContent,
          fromName: body.fromName,
          fromEmail: body.fromEmail,
          replyToEmail: body.replyToEmail,
        });
        return res.status(200).json({
          ok: true,
          campaignId: body.campaignId.trim(),
          campaignActivityId: body.campaignActivityId.trim(),
          name: body.name?.trim() || body.subject.trim(),
          editUrl: buildCcEditUrl(body.campaignId.trim()),
        });
      }
      const draft = await createCcHtmlDraftCampaign({
        name: body.name?.trim() || body.subject.trim(),
        subject: body.subject.trim(),
        preheader: body.preheader?.trim(),
        htmlContent: body.htmlContent,
        fromName: body.fromName,
        fromEmail: body.fromEmail,
        replyToEmail: body.replyToEmail,
      });
      return res.status(201).json(draft);
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la création du brouillon Constant Contact.',
      });
    }
  }

  if (req.method === 'PUT') {
    try {
      const body = parseBody<TestSendBody>(req);
      const hasActivity = Boolean(body.campaignActivityId?.trim());
      const hasRawContent = Boolean(body.subject?.trim() && body.htmlContent?.trim());
      if (!Array.isArray(body.recipients) || (!hasActivity && !hasRawContent)) {
        return res.status(400).json({
          error:
            'Destinataire(s) et brouillon (ou objet + contenu HTML) requis pour l’envoi test.',
        });
      }
      const result = await sendCcTestEmail({
        campaignActivityId: body.campaignActivityId?.trim() || undefined,
        subject: body.subject?.trim() || undefined,
        preheader: body.preheader?.trim() || undefined,
        htmlContent: body.htmlContent,
        recipients: body.recipients,
        personalMessage: body.personalMessage,
      });
      return res.status(200).json(result);
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de l’envoi de l’email de test.',
      });
    }
  }

  res.setHeader('Allow', 'GET, POST, PUT');
  return res.status(405).json({ error: 'Méthode non autorisée' });
}
