import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { cacheGet, cacheSet } from './_lib/redis.js';
import { runSeoTechScan, SEO_TECH_CACHE_KEY } from './_lib/seo-scanner.js';
import type { SeoTechReport } from './_lib/types.js';

const CACHE_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 jours

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;

  if (req.method === 'POST') {
    try {
      const report = await runSeoTechScan({ includeWebVitals: true });
      const storedIn = await cacheSet(SEO_TECH_CACHE_KEY, report, CACHE_TTL_SECONDS);
      return res.status(200).json({ ...report, source: storedIn });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors du scan SEO technique.',
      });
    }
  }

  if (req.method === 'GET') {
    try {
      const cached = await cacheGet<SeoTechReport>(SEO_TECH_CACHE_KEY);
      if (cached.data) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({
          ...cached.data,
          source: cached.source === 'redis' ? 'redis' : 'memory',
        });
      }

      // First visit before cron ran: execute a fast live scan (skip heavy PSI unless requested)
      const includeWebVitals = req.query.vitals === '1';
      const report = await runSeoTechScan({ includeWebVitals });
      await cacheSet(SEO_TECH_CACHE_KEY, report, CACHE_TTL_SECONDS);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ ...report, source: 'live' });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors du chargement SEO technique.',
      });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Méthode non autorisée' });
}
