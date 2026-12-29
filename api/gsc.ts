import type { VercelRequest, VercelResponse } from '@vercel/node';
import { importPKCS8, SignJWT } from 'jose';
import { requireAuth } from './_lib/auth.js';
import type { GscDailyPoint, GscQueryRow, GscResponse } from './_lib/types.js';

const PRIORITY_QUERIES = [
  'french restaurant naples fl',
  'best french restaurant naples',
  'wine tasting naples fl',
  'wine cellar naples fl',
  'private dining naples fl',
];

function formatDateIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildDemoData(siteUrl: string, error?: string): GscResponse {
  const timeSeries: GscDailyPoint[] = [];
  const now = new Date();
  for (let i = 27; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const wave = Math.sin(i * 0.45) * 18;
    const weekendBoost = d.getDay() === 5 || d.getDay() === 6 ? 26 : 0;
    const clicks = Math.round(92 + wave + weekendBoost);
    const impressions = Math.round(clicks * 16.5 + (i % 5) * 45);
    timeSeries.push({ date: formatDateIso(d), clicks, impressions });
  }

  const queries: GscQueryRow[] = [
    {
      query: 'french restaurant naples fl',
      clicks: 642,
      impressions: 6840,
      ctr: 9.39,
      position: 1.8,
      isPriority: true,
    },
    {
      query: 'best french restaurant naples',
      clicks: 418,
      impressions: 5120,
      ctr: 8.16,
      position: 2.3,
      isPriority: true,
    },
    {
      query: 'wine cellar naples fl',
      clicks: 184,
      impressions: 3290,
      ctr: 5.59,
      position: 3.1,
      isPriority: true,
    },
    {
      query: 'wine tasting naples fl',
      clicks: 129,
      impressions: 4180,
      ctr: 3.09,
      position: 6.4,
      isPriority: true,
    },
    {
      query: 'private dining naples fl',
      clicks: 94,
      impressions: 2940,
      ctr: 3.2,
      position: 7.2,
      isPriority: true,
    },
  ];

  return {
    configured: false,
    siteUrl,
    periodLabel: '28 derniers jours (aperçu)',
    kpis: {
      clicks: 3140,
      clicksDeltaPct: 12.4,
      impressions: 54280,
      impressionsDeltaPct: 8.7,
      ctr: 5.78,
      ctrDeltaPct: 3.4,
      position: 6.9,
      positionDelta: -0.8,
    },
    timeSeries,
    queries,
    error,
  };
}

interface ServiceAccountJson {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

async function getGoogleAccessToken(sa: ServiceAccountJson): Promise<string> {
  const tokenUri = sa.token_uri ?? 'https://oauth2.googleapis.com/token';
  const privateKey = await importPKCS8(sa.private_key, 'RS256');
  const nowSec = Math.floor(Date.now() / 1000);

  const assertion = await new SignJWT({
    scope: 'https://www.googleapis.com/auth/webmasters.readonly',
  })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(sa.client_email)
    .setSubject(sa.client_email)
    .setAudience(tokenUri)
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + 3600)
    .sign(privateKey);

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  if (!res.ok) {
    throw new Error(`OAuth Google échoué (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

interface GscApiRow {
  keys?: string[];
  clicks?: number;
  impressions?: number;
  ctr?: number;
  position?: number;
}

async function queryGsc(
  siteUrl: string,
  accessToken: string,
  body: Record<string, unknown>
): Promise<GscApiRow[]> {
  const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(
    siteUrl
  )}/searchAnalytics/query`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson.error?.message) {
        detail = `HTTP ${res.status} — ${errJson.error.message}`;
      }
    } catch {
      // ignore parse failure
    }
    throw new Error(`API GSC : ${detail}`);
  }
  const data = (await res.json()) as { rows?: GscApiRow[] };
  return data.rows ?? [];
}

function pctDelta(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function sumTotals(rows: GscApiRow[]) {
  const clicks = rows.reduce((s, r) => s + (r.clicks ?? 0), 0);
  const impressions = rows.reduce((s, r) => s + (r.impressions ?? 0), 0);
  const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
  const position =
    rows.length > 0
      ? rows.reduce((s, r) => s + (r.position ?? 0), 0) / rows.length
      : 0;
  return { clicks, impressions, ctr, position };
}

async function getOAuthRefreshAccessToken(): Promise<string | null> {
  const clientId = process.env.GSC_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GSC_OAUTH_CLIENT_SECRET;
  const refreshToken = process.env.GSC_OAUTH_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) return null;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
  });

  if (!res.ok) {
    throw new Error(`OAuth Refresh Google échoué (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const siteUrl = process.env.GSC_SITE_URL ?? 'https://www.bleuprovencenaples.com/';
  const rawSa = process.env.GSC_SERVICE_ACCOUNT_JSON;
  const hasOAuth = Boolean(
    process.env.GSC_OAUTH_CLIENT_ID &&
      process.env.GSC_OAUTH_CLIENT_SECRET &&
      process.env.GSC_OAUTH_REFRESH_TOKEN
  );

  if (!hasOAuth && !rawSa) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDemoData(siteUrl));
  }

  try {
    let accessToken: string;
    if (hasOAuth) {
      accessToken = (await getOAuthRefreshAccessToken())!;
    } else {
      const sa = JSON.parse(rawSa!) as ServiceAccountJson;
      accessToken = await getGoogleAccessToken(sa);
    }

    const end = new Date();
    end.setDate(end.getDate() - 2); // GSC data lag ~2 days
    const start = new Date(end);
    start.setDate(start.getDate() - 27);

    const prevEnd = new Date(start);
    prevEnd.setDate(prevEnd.getDate() - 1);
    const prevStart = new Date(prevEnd);
    prevStart.setDate(prevStart.getDate() - 27);

    const [currentDaily, prevDaily, queryRows] = await Promise.all([
      queryGsc(siteUrl, accessToken, {
        startDate: formatDateIso(start),
        endDate: formatDateIso(end),
        dimensions: ['date'],
      }),
      queryGsc(siteUrl, accessToken, {
        startDate: formatDateIso(prevStart),
        endDate: formatDateIso(prevEnd),
        dimensions: ['date'],
      }),
      queryGsc(siteUrl, accessToken, {
        startDate: formatDateIso(start),
        endDate: formatDateIso(end),
        dimensions: ['query'],
        rowLimit: 250,
      }),
    ]);

    const cur = sumTotals(currentDaily);
    const prev = sumTotals(prevDaily);

    const timeSeries: GscDailyPoint[] = currentDaily.map((r) => ({
      date: r.keys?.[0] ?? '',
      clicks: Math.round(r.clicks ?? 0),
      impressions: Math.round(r.impressions ?? 0),
    }));

    const queryMap = new Map<string, GscApiRow>();
    for (const r of queryRows) {
      const q = (r.keys?.[0] ?? '').toLowerCase();
      if (q) queryMap.set(q, r);
    }

    const queries: GscQueryRow[] = PRIORITY_QUERIES.map((q) => {
      const row = queryMap.get(q);
      return {
        query: q,
        clicks: Math.round(row?.clicks ?? 0),
        impressions: Math.round(row?.impressions ?? 0),
        ctr: Number(((row?.ctr ?? 0) * 100).toFixed(2)),
        position: Number((row?.position ?? 0).toFixed(1)),
        isPriority: true,
      };
    });

    const payload: GscResponse = {
      configured: true,
      siteUrl,
      periodLabel: `${formatDateIso(start)} → ${formatDateIso(end)}`,
      kpis: {
        clicks: Math.round(cur.clicks),
        clicksDeltaPct: pctDelta(cur.clicks, prev.clicks),
        impressions: Math.round(cur.impressions),
        impressionsDeltaPct: pctDelta(cur.impressions, prev.impressions),
        ctr: Number(cur.ctr.toFixed(2)),
        ctrDeltaPct: pctDelta(cur.ctr, prev.ctr),
        position: Number(cur.position.toFixed(1)),
        positionDelta: Number((cur.position - prev.position).toFixed(1)),
      },
      timeSeries,
      queries,
    };

    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur Google Search Console';
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDemoData(siteUrl, message));
  }
}
