import type { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyCronAuth } from '../_lib/auth.js';
import { PRESS_CACHE_KEY, PRESS_SUMMARY_CACHE_KEY, runPressWatch } from '../_lib/press-fetcher.js';
import { cacheGet, cacheSet } from '../_lib/redis.js';
import type { PressArticle } from '../_lib/types.js';

interface CachedPressPayload {
  updatedAt: string;
  articles: PressArticle[];
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!verifyCronAuth(req)) {
    return res.status(401).json({ error: 'Accès cron non autorisé.' });
  }

  try {
    const existing = await cacheGet<CachedPressPayload>(PRESS_CACHE_KEY);
    const result = await runPressWatch(existing.data?.articles ?? []);
    const updatedAt = new Date().toISOString();
    const storedIn = await cacheSet<CachedPressPayload>(
      PRESS_CACHE_KEY,
      { updatedAt, articles: result.articles },
      60 * 60 * 24 * 14
    );
    if (result.aiSummary) {
      await cacheSet(PRESS_SUMMARY_CACHE_KEY, result.aiSummary, 60 * 60 * 24 * 14);
    }

    return res.status(200).json({
      ok: true,
      storedIn,
      updatedAt,
      count: result.articles.length,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Échec du cron veille presse.',
    });
  }
}
