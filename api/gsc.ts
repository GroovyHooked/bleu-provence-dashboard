import type { VercelRequest, VercelResponse } from '@vercel/node';
import { importPKCS8, SignJWT } from 'jose';
import { requireAuth } from './_lib/auth.js';
import type {
  GscCompareMode,
  GscDailyPoint,
  GscDecliningPage,
  GscQueryRow,
  GscResponse,
} from './_lib/types.js';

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

function toRelativePath(urlStr: string): string {
  try {
    const u = new URL(urlStr);
    return u.pathname || '/';
  } catch {
    return urlStr;
  }
}

function buildDemoData(
  siteUrl: string,
  compareMode: GscCompareMode,
  error?: string
): GscResponse {
  const isYoy = compareMode === 'yoy';
  const timeSeries: GscDailyPoint[] = [];
  const now = new Date();
  for (let i = 27; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const cmpDate = new Date(d);
    if (isYoy) {
      cmpDate.setFullYear(cmpDate.getFullYear() - 1);
    } else {
      cmpDate.setDate(cmpDate.getDate() - 28);
    }
    const wave = Math.sin(i * 0.45) * 18;
    const weekendBoost = d.getDay() === 5 || d.getDay() === 6 ? 26 : 0;
    const clicks = Math.round(92 + wave + weekendBoost);
    const impressions = Math.round(clicks * 16.5 + (i % 5) * 45);
    const cmpWave = Math.cos(i * 0.35) * (isYoy ? 14 : 11);
    const compareClicks = Math.max(
      10,
      Math.round((isYoy ? clicks * 0.84 : clicks * 0.91) + cmpWave)
    );
    const compareImpressions = Math.round(compareClicks * 16.2);
    timeSeries.push({
      date: formatDateIso(d),
      clicks,
      impressions,
      compareDate: formatDateIso(cmpDate),
      compareClicks,
      compareImpressions,
    });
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

  const quickWins: GscQueryRow[] = [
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
    {
      query: 'romantic dinner naples fl',
      clicks: 61,
      impressions: 2760,
      ctr: 2.21,
      position: 8.9,
      isPriority: false,
    },
    {
      query: 'fine dining crayton cove naples',
      clicks: 48,
      impressions: 1820,
      ctr: 2.64,
      position: 5.7,
      isPriority: false,
    },
  ];

  const decliningPages: GscDecliningPage[] = [
    {
      page: 'https://www.bleuprovencenaples.com/spaces',
      path: '/spaces',
      clicks: 142,
      previousClicks: 198,
      clicksDelta: -56,
      clicksDeltaPct: -28.3,
      impressions: 3420,
    },
    {
      page: 'https://www.bleuprovencenaples.com/farm',
      path: '/farm',
      clicks: 76,
      previousClicks: 101,
      clicksDelta: -25,
      clicksDeltaPct: -24.8,
      impressions: 1890,
    },
  ];

  return {
    configured: false,
    siteUrl,
    compareMode,
    periodLabel: '28 derniers jours (aperçu)',
    comparePeriodLabel: isYoy ? 'vs même période N-1' : 'vs 28 jours précédents',
    kpis: {
      clicks: 3140,
      clicksDeltaPct: isYoy ? 18.6 : 12.4,
      impressions: 54280,
      impressionsDeltaPct: isYoy ? 22.1 : 8.7,
      ctr: 5.78,
      ctrDeltaPct: isYoy ? -2.9 : 3.4,
      position: 6.9,
      positionDelta: isYoy ? -1.4 : -0.8,
    },
    timeSeries,
    queries,
    quickWins,
    decliningPages,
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
  const clientId = process.env.GSC_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GSC_OAUTH_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GSC_OAUTH_REFRESH_TOKEN?.trim();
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
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as { error_description?: string; error?: string };
      if (errJson.error_description || errJson.error) {
        detail = `${detail} — ${errJson.error_description ?? errJson.error}`;
      }
    } catch {
      // ignore parse failure
    }
    throw new Error(`OAuth Refresh Google échoué (${detail})`);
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

  const compareParam = Array.isArray(req.query.compare)
    ? req.query.compare[0]
    : req.query.compare;
  const compareMode: GscCompareMode = compareParam === 'yoy' ? 'yoy' : 'prev';

  const siteUrl = process.env.GSC_SITE_URL ?? 'https://www.bleuprovencenaples.com/';
  const rawSa = process.env.GSC_SERVICE_ACCOUNT_JSON;
  const hasOAuth = Boolean(
    process.env.GSC_OAUTH_CLIENT_ID &&
      process.env.GSC_OAUTH_CLIENT_SECRET &&
      process.env.GSC_OAUTH_REFRESH_TOKEN
  );

  if (!hasOAuth && !rawSa) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDemoData(siteUrl, compareMode));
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

    const compareStart = new Date(start);
    const compareEnd = new Date(end);
    if (compareMode === 'yoy') {
      compareStart.setFullYear(compareStart.getFullYear() - 1);
      compareEnd.setFullYear(compareEnd.getFullYear() - 1);
    } else {
      compareEnd.setTime(start.getTime());
      compareEnd.setDate(compareEnd.getDate() - 1);
      compareStart.setTime(compareEnd.getTime());
      compareStart.setDate(compareStart.getDate() - 27);
    }

    const [currentDaily, compareDaily, queryRows, currentPages, comparePages] =
      await Promise.all([
        queryGsc(siteUrl, accessToken, {
          startDate: formatDateIso(start),
          endDate: formatDateIso(end),
          dimensions: ['date'],
        }),
        queryGsc(siteUrl, accessToken, {
          startDate: formatDateIso(compareStart),
          endDate: formatDateIso(compareEnd),
          dimensions: ['date'],
        }),
        queryGsc(siteUrl, accessToken, {
          startDate: formatDateIso(start),
          endDate: formatDateIso(end),
          dimensions: ['query'],
          rowLimit: 250,
        }),
        queryGsc(siteUrl, accessToken, {
          startDate: formatDateIso(start),
          endDate: formatDateIso(end),
          dimensions: ['page'],
          rowLimit: 50,
        }),
        queryGsc(siteUrl, accessToken, {
          startDate: formatDateIso(compareStart),
          endDate: formatDateIso(compareEnd),
          dimensions: ['page'],
          rowLimit: 50,
        }),
      ]);

    const cur = sumTotals(currentDaily);
    const prev = sumTotals(compareDaily);

    const currentDailyMap = new Map<string, GscApiRow>();
    for (const r of currentDaily) {
      const d = r.keys?.[0];
      if (d) currentDailyMap.set(d, r);
    }

    const compareDailyMap = new Map<string, GscApiRow>();
    for (const r of compareDaily) {
      const d = r.keys?.[0];
      if (d) compareDailyMap.set(d, r);
    }

    const timeSeries: GscDailyPoint[] = [];
    for (let i = 0; i < 28; i++) {
      const curDate = new Date(start);
      curDate.setDate(curDate.getDate() + i);
      const curIso = formatDateIso(curDate);
      const curRow = currentDailyMap.get(curIso);

      const cmpDate = new Date(compareStart);
      cmpDate.setDate(cmpDate.getDate() + i);
      const cmpIso = formatDateIso(cmpDate);
      const cmpRow = compareDailyMap.get(cmpIso);

      timeSeries.push({
        date: curIso,
        clicks: Math.round(curRow?.clicks ?? 0),
        impressions: Math.round(curRow?.impressions ?? 0),
        compareDate: cmpIso,
        compareClicks: Math.round(cmpRow?.clicks ?? 0),
        compareImpressions: Math.round(cmpRow?.impressions ?? 0),
      });
    }

    const prioritySet = new Set(PRIORITY_QUERIES);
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

    // Quick Wins: position 4..15, meaningful impressions, CTR below 6%
    const quickWins: GscQueryRow[] = queryRows
      .filter((r) => {
        const pos = r.position ?? 0;
        const impr = r.impressions ?? 0;
        const ctrPct = (r.ctr ?? 0) * 100;
        return pos >= 4 && pos <= 15 && impr >= 50 && ctrPct < 6;
      })
      .sort((a, b) => (b.impressions ?? 0) - (a.impressions ?? 0))
      .slice(0, 8)
      .map((r) => {
        const q = (r.keys?.[0] ?? '').toLowerCase();
        return {
          query: r.keys?.[0] ?? '',
          clicks: Math.round(r.clicks ?? 0),
          impressions: Math.round(r.impressions ?? 0),
          ctr: Number(((r.ctr ?? 0) * 100).toFixed(2)),
          position: Number((r.position ?? 0).toFixed(1)),
          isPriority: prioritySet.has(q),
        };
      });

    // Declining pages: compare clicks vs comparison period
    const comparePageMap = new Map<string, number>();
    for (const row of comparePages) {
      const page = row.keys?.[0];
      if (page) comparePageMap.set(page, Math.round(row.clicks ?? 0));
    }

    const decliningPages: GscDecliningPage[] = currentPages
      .map((row) => {
        const page = row.keys?.[0] ?? '';
        const clicks = Math.round(row.clicks ?? 0);
        const previousClicks = comparePageMap.get(page) ?? 0;
        const clicksDelta = clicks - previousClicks;
        return {
          page,
          path: toRelativePath(page),
          clicks,
          previousClicks,
          clicksDelta,
          clicksDeltaPct: pctDelta(clicks, previousClicks),
          impressions: Math.round(row.impressions ?? 0),
        };
      })
      .filter((p) => p.clicksDelta < 0 && p.previousClicks >= 10)
      .sort((a, b) => a.clicksDelta - b.clicksDelta)
      .slice(0, 6);

    const payload: GscResponse = {
      configured: true,
      siteUrl,
      compareMode,
      periodLabel: `${formatDateIso(start)} → ${formatDateIso(end)}`,
      comparePeriodLabel:
        compareMode === 'yoy'
          ? `vs N-1 (${formatDateIso(compareStart)} → ${formatDateIso(compareEnd)})`
          : `vs 28 j préc. (${formatDateIso(compareStart)} → ${formatDateIso(compareEnd)})`,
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
      quickWins,
      decliningPages,
    };

    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur Google Search Console';
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDemoData(siteUrl, compareMode, message));
  }
}
