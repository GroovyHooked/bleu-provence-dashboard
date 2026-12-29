import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import type { HealthEndpoint, HealthResponse } from './_lib/types.js';

const TARGETS: Array<Pick<HealthEndpoint, 'id' | 'label' | 'url'>> = [
  { id: 'site', label: 'Site', url: 'https://www.bleuprovencenaples.com' },
  { id: 'shopify', label: 'Shopify', url: 'https://www.bleuprovencefinewines.com' },
  {
    id: 'resy',
    label: 'Resy',
    url: 'https://resy.com/cities/naples-fl/venues/bleu-provence',
  },
  { id: 'vins', label: 'Vins', url: 'https://siteinsider.com/wine-home' },
];

async function checkEndpoint(
  target: Pick<HealthEndpoint, 'id' | 'label' | 'url'>
): Promise<HealthEndpoint> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(target.url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'BleuProvenceCommandCenter/1.0 (+HealthCheck)',
      },
    });
    const latencyMs = Date.now() - startedAt;
    // Some bot-protected platforms (e.g. Resy/Cloudflare) may answer 403 while being live.
    const ok = response.status >= 200 && response.status < 400;
    return {
      ...target,
      ok,
      status: response.status,
      latencyMs,
      error: ok ? undefined : `HTTP ${response.status}`,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ...target,
      ok: false,
      status: null,
      latencyMs,
      error: isAbort ? 'Timeout (>5s)' : err instanceof Error ? err.message : 'Erreur réseau',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const endpoints = await Promise.all(TARGETS.map((target) => checkEndpoint(target)));
  const payload: HealthResponse = {
    checkedAt: new Date().toISOString(),
    endpoints,
  };

  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json(payload);
}
