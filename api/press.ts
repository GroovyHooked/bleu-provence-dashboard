import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { PRESS_CACHE_KEY, PRESS_SUMMARY_CACHE_KEY, runPressWatch } from './_lib/press-fetcher.js';
import { cacheGet, cacheSet } from './_lib/redis.js';
import type { PressArticle, PressResponse } from './_lib/types.js';

const PRESS_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 jours

interface CachedPressPayload {
  updatedAt: string;
  articles: PressArticle[];
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;

  if (req.method === 'PATCH') {
    try {
      const body =
        typeof req.body === 'string'
          ? (JSON.parse(req.body || '{}') as { id?: string; bookmarked?: boolean })
          : ((req.body ?? {}) as { id?: string; bookmarked?: boolean });

      if (!body.id || typeof body.bookmarked !== 'boolean') {
        return res.status(400).json({ error: 'Paramètres id et bookmarked requis.' });
      }

      const cached = await cacheGet<CachedPressPayload>(PRESS_CACHE_KEY);
      if (!cached.data) {
        return res.status(404).json({ error: 'Aucun flux presse en cache.' });
      }

      const updatedArticles = cached.data.articles.map((item) =>
        item.id === body.id ? { ...item, bookmarked: body.bookmarked! } : item
      );

      const updatedPayload: CachedPressPayload = {
        updatedAt: cached.data.updatedAt,
        articles: updatedArticles,
      };
      await cacheSet(PRESS_CACHE_KEY, updatedPayload, PRESS_TTL_SECONDS);

      const summary = await cacheGet<string>(PRESS_SUMMARY_CACHE_KEY);
      const response: PressResponse = {
        updatedAt: updatedPayload.updatedAt,
        source: cached.source === 'redis' ? 'redis' : 'memory',
        perplexityEnabled: Boolean(process.env.GEMINI_API_KEY || process.env.PERPLEXITY_API_KEY),
        aiSummary: summary.data ?? undefined,
        articles: updatedArticles,
      };
      return res.status(200).json(response);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors de la mise à jour.',
      });
    }
  }

  if (req.method === 'POST') {
    try {
      const cached = await cacheGet<CachedPressPayload>(PRESS_CACHE_KEY);
      const result = await runPressWatch(cached.data?.articles ?? []);
      const updatedAt = new Date().toISOString();
      const storedIn = await cacheSet<CachedPressPayload>(
        PRESS_CACHE_KEY,
        { updatedAt, articles: result.articles },
        PRESS_TTL_SECONDS
      );
      if (result.aiSummary) {
        await cacheSet(PRESS_SUMMARY_CACHE_KEY, result.aiSummary, PRESS_TTL_SECONDS);
      }

      const response: PressResponse = {
        updatedAt,
        source: storedIn,
        perplexityEnabled: Boolean(process.env.GEMINI_API_KEY || process.env.PERPLEXITY_API_KEY),
        aiSummary: result.aiSummary,
        articles: result.articles,
      };
      return res.status(200).json(response);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors du rafraîchissement presse.',
      });
    }
  }

  if (req.method === 'GET') {
    try {
      const cached = await cacheGet<CachedPressPayload>(PRESS_CACHE_KEY);
      const summary = await cacheGet<string>(PRESS_SUMMARY_CACHE_KEY);

      if (cached.data && cached.data.articles.length > 0) {
        const response: PressResponse = {
          updatedAt: cached.data.updatedAt,
          source: cached.source === 'redis' ? 'redis' : 'memory',
          perplexityEnabled: Boolean(process.env.GEMINI_API_KEY || process.env.PERPLEXITY_API_KEY),
          aiSummary: summary.data ?? undefined,
          articles: cached.data.articles,
        };
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json(response);
      }

      const result = await runPressWatch([]);
      const updatedAt = new Date().toISOString();
      await cacheSet<CachedPressPayload>(
        PRESS_CACHE_KEY,
        { updatedAt, articles: result.articles },
        PRESS_TTL_SECONDS
      );
      if (result.aiSummary) {
        await cacheSet(PRESS_SUMMARY_CACHE_KEY, result.aiSummary, PRESS_TTL_SECONDS);
      }

      const response: PressResponse = {
        updatedAt,
        source: 'live',
        perplexityEnabled: Boolean(process.env.GEMINI_API_KEY || process.env.PERPLEXITY_API_KEY),
        aiSummary: result.aiSummary,
        articles: result.articles,
      };
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json(response);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors de la veille presse.',
      });
    }
  }

  res.setHeader('Allow', 'GET, POST, PATCH');
  return res.status(405).json({ error: 'Méthode non autorisée' });
}
