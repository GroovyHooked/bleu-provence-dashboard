import type { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyCronAuth } from '../_lib/auth.js';
import { cacheSet } from '../_lib/redis.js';
import { runSeoTechScan, SEO_TECH_CACHE_KEY } from '../_lib/seo-scanner.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!verifyCronAuth(req)) {
    return res.status(401).json({ error: 'Accès cron non autorisé.' });
  }

  try {
    const report = await runSeoTechScan({ includeWebVitals: true });
    const storedIn = await cacheSet(SEO_TECH_CACHE_KEY, report, 60 * 60 * 24 * 7);
    return res.status(200).json({
      ok: true,
      storedIn,
      scannedAt: report.scannedAt,
      hasCriticalIssue: report.hasCriticalIssue,
      criticalReasons: report.criticalReasons,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Échec du cron SEO tech.',
    });
  }
}
