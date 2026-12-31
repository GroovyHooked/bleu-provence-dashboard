import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getAiQuotasSnapshot,
  resetTodayAiUsage,
  saveAiQuotaConfig,
} from './_lib/ai-usage.js';
import { requireAuth } from './_lib/auth.js';
import type { AiModelQuotaLimits, AiTierId } from './_lib/types.js';

interface UpdateQuotaConfigBody {
  tier?: AiTierId;
  limits?: Record<string, Partial<AiModelQuotaLimits>>;
  resetToDefaults?: boolean;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;

  if (req.method === 'GET') {
    try {
      const refreshParam = Array.isArray(req.query.refresh)
        ? req.query.refresh[0]
        : req.query.refresh;
      const forceRefresh = refreshParam === '1' || refreshParam === 'true';
      const snapshot = await getAiQuotasSnapshot(forceRefresh);
      return res.status(200).json(snapshot);
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors du chargement des quotas IA.',
      });
    }
  }

  if (req.method === 'PUT') {
    try {
      const body =
        typeof req.body === 'string'
          ? (JSON.parse(req.body || '{}') as UpdateQuotaConfigBody)
          : ((req.body ?? {}) as UpdateQuotaConfigBody);

      await saveAiQuotaConfig({
        tier: body.tier,
        limits: body.limits,
        resetToDefaults: Boolean(body.resetToDefaults),
      });

      const snapshot = await getAiQuotasSnapshot(false);
      return res.status(200).json(snapshot);
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de sauvegarder les plafonds de quotas.',
      });
    }
  }

  if (req.method === 'DELETE') {
    try {
      await resetTodayAiUsage();
      const snapshot = await getAiQuotasSnapshot(false);
      return res.status(200).json(snapshot);
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Impossible de réinitialiser les compteurs du jour.',
      });
    }
  }

  res.setHeader('Allow', 'GET, PUT, DELETE');
  return res.status(405).json({ error: 'Méthode non autorisée' });
}
