import type { VercelRequest, VercelResponse } from '@vercel/node';
import { importPKCS8, SignJWT } from 'jose';
import { requireAuth } from './_lib/auth.js';
import type {
  GscBrandSplit,
  GscCompareMode,
  GscCountryRow,
  GscDailyPoint,
  GscDeviceRow,
  GscPageRow,
  GscPeriodDays,
  GscQueryRow,
  GscResponse,
  GscSitemapInfo,
} from './_lib/types.js';

const PRIORITY_QUERIES = [
  'french restaurant naples fl',
  'best french restaurant naples',
  'wine tasting naples fl',
  'wine cellar naples fl',
  'private dining naples fl',
];

const BRAND_QUERY_REGEX = /\b(bleu|blue)\s*provence\b|bleuprovence/i;

const DEVICE_LABELS: Record<string, string> = {
  MOBILE: 'Mobile',
  DESKTOP: 'Ordinateur',
  TABLET: 'Tablette',
};

const ALPHA3_TO_ALPHA2: Record<string, string> = {
  usa: 'US',
  can: 'CA',
  fra: 'FR',
  gbr: 'GB',
  deu: 'DE',
  che: 'CH',
  bel: 'BE',
  ita: 'IT',
  esp: 'ES',
  mex: 'MX',
  bra: 'BR',
  nld: 'NL',
  aus: 'AU',
  ind: 'IN',
  jpn: 'JP',
  prt: 'PT',
  irl: 'IE',
  swe: 'SE',
  nor: 'NO',
  dnk: 'DK',
  aut: 'AT',
  pol: 'PL',
  arg: 'AR',
  col: 'CO',
  kor: 'KR',
  chn: 'CN',
  nzl: 'NZ',
  zaf: 'ZA',
  are: 'AE',
  sgp: 'SG',
  isr: 'IL',
  tur: 'TR',
  grc: 'GR',
  lux: 'LU',
  mco: 'MC',
  fin: 'FI',
  cze: 'CZ',
  rou: 'RO',
  hun: 'HU',
  chl: 'CL',
  per: 'PE',
  phl: 'PH',
  tha: 'TH',
  vnm: 'VN',
  idn: 'ID',
  mys: 'MY',
  twn: 'TW',
  hkg: 'HK',
};

const countryDisplayNames = (() => {
  try {
    return new Intl.DisplayNames(['fr'], { type: 'region' });
  } catch {
    return null;
  }
})();

function formatCountryLabel(alpha3: string): string {
  const key = alpha3.toLowerCase();
  const alpha2 = ALPHA3_TO_ALPHA2[key];
  if (alpha2 && countryDisplayNames) {
    const label = countryDisplayNames.of(alpha2);
    if (label) return label;
  }
  return alpha3.toUpperCase();
}

function isBrandQuery(query: string): boolean {
  return BRAND_QUERY_REGEX.test(query);
}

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

function parsePeriodDays(raw: string | string[] | undefined): GscPeriodDays {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (val === '7') return 7;
  if (val === '90') return 90;
  return 28;
}

function pctDelta(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function round1(value: number): number {
  return Number(value.toFixed(1));
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function buildDemoData(
  siteUrl: string,
  compareMode: GscCompareMode,
  periodDays: GscPeriodDays,
  error?: string
): GscResponse {
  const isYoy = compareMode === 'yoy';
  const scale = periodDays === 7 ? 0.25 : periodDays === 90 ? 3.1 : 1;
  const s = (n: number) => Math.max(1, Math.round(n * scale));

  const timeSeries: GscDailyPoint[] = [];
  const now = new Date();
  for (let i = periodDays - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i - 2);
    const cmpDate = new Date(d);
    if (isYoy) {
      cmpDate.setFullYear(cmpDate.getFullYear() - 1);
    } else {
      cmpDate.setDate(cmpDate.getDate() - periodDays);
    }
    const wave = Math.sin(i * 0.45) * 18;
    const weekendBoost = d.getDay() === 5 || d.getDay() === 6 ? 26 : 0;
    const clicks = Math.round(96 + wave + weekendBoost);
    const impressions = Math.round(clicks * 16.4 + (i % 5) * 45);
    const ctr = impressions > 0 ? round2((clicks / impressions) * 100) : 0;
    const position = round1(6.6 + Math.cos(i * 0.3) * 0.8);

    const cmpWave = Math.cos(i * 0.35) * (isYoy ? 14 : 11);
    const compareClicks = Math.max(
      10,
      Math.round((isYoy ? clicks * 0.84 : clicks * 0.91) + cmpWave)
    );
    const compareImpressions = Math.round(compareClicks * 16.8);
    const compareCtr =
      compareImpressions > 0 ? round2((compareClicks / compareImpressions) * 100) : 0;
    const comparePosition = round1(position + (isYoy ? 1.3 : 0.7));

    timeSeries.push({
      date: formatDateIso(d),
      clicks,
      impressions,
      ctr,
      position,
      compareDate: formatDateIso(cmpDate),
      compareClicks,
      compareImpressions,
      compareCtr,
      comparePosition,
    });
  }

  const totalClicks = timeSeries.reduce((acc, p) => acc + p.clicks, 0);
  const prevClicks = timeSeries.reduce((acc, p) => acc + (p.compareClicks ?? 0), 0);
  const totalImpressions = timeSeries.reduce((acc, p) => acc + p.impressions, 0);
  const prevImpressions = timeSeries.reduce((acc, p) => acc + (p.compareImpressions ?? 0), 0);
  const avgCtr = totalImpressions > 0 ? round2((totalClicks / totalImpressions) * 100) : 0;
  const prevCtr = prevImpressions > 0 ? round2((prevClicks / prevImpressions) * 100) : 0;
  const avgPos = 6.9;
  const prevPos = isYoy ? 8.3 : 7.7;

  const queries: GscQueryRow[] = [
    {
      query: 'french restaurant naples fl',
      clicks: s(642),
      previousClicks: s(571),
      clicksDelta: s(642) - s(571),
      clicksDeltaPct: 12.4,
      impressions: s(6840),
      ctr: 9.39,
      position: 1.8,
      previousPosition: 2.2,
      positionDelta: -0.4,
      isPriority: true,
      isBrand: false,
    },
    {
      query: 'best french restaurant naples',
      clicks: s(418),
      previousClicks: s(362),
      clicksDelta: s(418) - s(362),
      clicksDeltaPct: 15.5,
      impressions: s(5120),
      ctr: 8.16,
      position: 2.3,
      previousPosition: 2.9,
      positionDelta: -0.6,
      isPriority: true,
      isBrand: false,
    },
    {
      query: 'wine cellar naples fl',
      clicks: s(184),
      previousClicks: s(151),
      clicksDelta: s(184) - s(151),
      clicksDeltaPct: 21.9,
      impressions: s(3290),
      ctr: 5.59,
      position: 3.1,
      previousPosition: 4.0,
      positionDelta: -0.9,
      isPriority: true,
      isBrand: false,
    },
    {
      query: 'wine tasting naples fl',
      clicks: s(129),
      previousClicks: s(112),
      clicksDelta: s(129) - s(112),
      clicksDeltaPct: 15.2,
      impressions: s(4180),
      ctr: 3.09,
      position: 6.4,
      previousPosition: 7.3,
      positionDelta: -0.9,
      isPriority: true,
      isBrand: false,
    },
    {
      query: 'private dining naples fl',
      clicks: s(94),
      previousClicks: s(106),
      clicksDelta: s(94) - s(106),
      clicksDeltaPct: -11.3,
      impressions: s(2940),
      ctr: 3.2,
      position: 7.2,
      previousPosition: 6.5,
      positionDelta: 0.7,
      isPriority: true,
      isBrand: false,
    },
  ];

  const topQueries: GscQueryRow[] = [
    {
      query: 'bleu provence naples',
      clicks: s(1120),
      previousClicks: s(985),
      clicksDelta: s(1120) - s(985),
      clicksDeltaPct: 13.7,
      impressions: s(3890),
      ctr: 28.79,
      position: 1.1,
      previousPosition: 1.1,
      positionDelta: 0,
      isPriority: false,
      isBrand: true,
    },
    ...queries.slice(0, 3),
    {
      query: 'bleu provence menu',
      clicks: s(312),
      previousClicks: s(264),
      clicksDelta: s(312) - s(264),
      clicksDeltaPct: 18.2,
      impressions: s(1420),
      ctr: 21.97,
      position: 1.2,
      previousPosition: 1.3,
      positionDelta: -0.1,
      isPriority: false,
      isBrand: true,
    },
    {
      query: 'bleu provence wine list',
      clicks: s(168),
      previousClicks: s(118),
      clicksDelta: s(168) - s(118),
      clicksDeltaPct: 42.4,
      impressions: s(940),
      ctr: 17.87,
      position: 1.4,
      previousPosition: 1.9,
      positionDelta: -0.5,
      isPriority: false,
      isBrand: true,
    },
    ...queries.slice(3),
  ];

  const risingQueries: GscQueryRow[] = [
    {
      query: 'bleu provence naples',
      clicks: s(1120),
      previousClicks: s(985),
      clicksDelta: s(1120) - s(985),
      clicksDeltaPct: 13.7,
      impressions: s(3890),
      ctr: 28.79,
      position: 1.1,
      previousPosition: 1.1,
      positionDelta: 0,
      isPriority: false,
      isBrand: true,
    },
    {
      query: 'french restaurant naples fl',
      clicks: s(642),
      previousClicks: s(571),
      clicksDelta: s(642) - s(571),
      clicksDeltaPct: 12.4,
      impressions: s(6840),
      ctr: 9.39,
      position: 1.8,
      previousPosition: 2.2,
      positionDelta: -0.4,
      isPriority: true,
      isBrand: false,
    },
    {
      query: 'bleu provence wine list',
      clicks: s(168),
      previousClicks: s(118),
      clicksDelta: s(168) - s(118),
      clicksDeltaPct: 42.4,
      impressions: s(940),
      ctr: 17.87,
      position: 1.4,
      previousPosition: 1.9,
      positionDelta: -0.5,
      isPriority: false,
      isBrand: true,
    },
    {
      query: 'wine spectator grand award naples',
      clicks: s(74),
      previousClicks: s(32),
      clicksDelta: s(74) - s(32),
      clicksDeltaPct: 131.3,
      impressions: s(890),
      ctr: 8.31,
      position: 2.6,
      previousPosition: 5.1,
      positionDelta: -2.5,
      isPriority: false,
      isBrand: false,
    },
    {
      query: 'sunday brunch french naples fl',
      clicks: s(42),
      previousClicks: 0,
      clicksDelta: s(42),
      clicksDeltaPct: 100,
      impressions: s(760),
      ctr: 5.53,
      position: 4.8,
      isPriority: false,
      isBrand: false,
      isNew: true,
    },
  ];

  const quickWins: GscQueryRow[] = [
    queries[3],
    queries[4],
    {
      query: 'romantic dinner naples fl',
      clicks: s(61),
      previousClicks: s(52),
      clicksDelta: s(61) - s(52),
      clicksDeltaPct: 17.3,
      impressions: s(2760),
      ctr: 2.21,
      position: 8.9,
      previousPosition: 9.8,
      positionDelta: -0.9,
      isPriority: false,
      isBrand: false,
    },
    {
      query: 'fine dining crayton cove naples',
      clicks: s(48),
      previousClicks: s(39),
      clicksDelta: s(48) - s(39),
      clicksDeltaPct: 23.1,
      impressions: s(1820),
      ctr: 2.64,
      position: 5.7,
      previousPosition: 6.4,
      positionDelta: -0.7,
      isPriority: false,
      isBrand: false,
    },
  ];

  const baseUrl = siteUrl.replace(/\/$/, '');

  const risingPages: GscPageRow[] = [
    {
      page: `${baseUrl}/`,
      path: '/',
      clicks: s(1420),
      previousClicks: s(1235),
      clicksDelta: s(1420) - s(1235),
      clicksDeltaPct: 15.0,
      impressions: s(18400),
      previousImpressions: s(16200),
      impressionsDeltaPct: 13.6,
      ctr: 7.72,
      position: 2.4,
      previousPosition: 2.9,
      positionDelta: -0.5,
      sharePct: 45.2,
    },
    {
      page: `${baseUrl}/menus`,
      path: '/menus',
      clicks: s(615),
      previousClicks: s(498),
      clicksDelta: s(615) - s(498),
      clicksDeltaPct: 23.5,
      impressions: s(9240),
      previousImpressions: s(7810),
      impressionsDeltaPct: 18.3,
      ctr: 6.66,
      position: 3.1,
      previousPosition: 3.8,
      positionDelta: -0.7,
      sharePct: 19.6,
    },
    {
      page: `${baseUrl}/wine-cellar`,
      path: '/wine-cellar',
      clicks: s(348),
      previousClicks: s(252),
      clicksDelta: s(348) - s(252),
      clicksDeltaPct: 38.1,
      impressions: s(6890),
      previousImpressions: s(5120),
      impressionsDeltaPct: 34.6,
      ctr: 5.05,
      position: 4.2,
      previousPosition: 5.9,
      positionDelta: -1.7,
      sharePct: 11.1,
    },
    {
      page: `${baseUrl}/reservations`,
      path: '/reservations',
      clicks: s(284),
      previousClicks: s(229),
      clicksDelta: s(284) - s(229),
      clicksDeltaPct: 24.0,
      impressions: s(3910),
      previousImpressions: s(3480),
      impressionsDeltaPct: 12.4,
      ctr: 7.26,
      position: 2.8,
      previousPosition: 3.2,
      positionDelta: -0.4,
      sharePct: 9.0,
    },
    {
      page: `${baseUrl}/events`,
      path: '/events',
      clicks: s(64),
      previousClicks: 0,
      clicksDelta: s(64),
      clicksDeltaPct: 100,
      impressions: s(1420),
      previousImpressions: 0,
      impressionsDeltaPct: 100,
      ctr: 4.51,
      position: 5.6,
      sharePct: 2.0,
      isNew: true,
    },
  ];

  const decliningPages: GscPageRow[] = [
    {
      page: `${baseUrl}/spaces`,
      path: '/spaces',
      clicks: s(142),
      previousClicks: s(198),
      clicksDelta: s(142) - s(198),
      clicksDeltaPct: -28.3,
      impressions: s(3420),
      previousImpressions: s(4150),
      impressionsDeltaPct: -17.6,
      ctr: 4.15,
      position: 7.4,
      previousPosition: 5.8,
      positionDelta: 1.6,
      sharePct: 4.5,
    },
    {
      page: `${baseUrl}/farm`,
      path: '/farm',
      clicks: s(76),
      previousClicks: s(101),
      clicksDelta: s(76) - s(101),
      clicksDeltaPct: -24.8,
      impressions: s(1890),
      previousImpressions: s(2240),
      impressionsDeltaPct: -15.6,
      ctr: 4.02,
      position: 8.1,
      previousPosition: 6.9,
      positionDelta: 1.2,
      sharePct: 2.4,
    },
  ];

  const topPages: GscPageRow[] = [
    ...risingPages.slice(0, 4),
    decliningPages[0],
    decliningPages[1],
    risingPages[4],
  ];

  const devices: GscDeviceRow[] = [
    {
      device: 'MOBILE',
      label: 'Mobile',
      clicks: Math.round(totalClicks * 0.71),
      previousClicks: Math.round(prevClicks * 0.69),
      clicksDeltaPct: pctDelta(Math.round(totalClicks * 0.71), Math.round(prevClicks * 0.69)),
      sharePct: 71.0,
      impressions: Math.round(totalImpressions * 0.68),
      ctr: round2(((totalClicks * 0.71) / (totalImpressions * 0.68)) * 100),
      position: 6.2,
    },
    {
      device: 'DESKTOP',
      label: 'Ordinateur',
      clicks: Math.round(totalClicks * 0.25),
      previousClicks: Math.round(prevClicks * 0.27),
      clicksDeltaPct: pctDelta(Math.round(totalClicks * 0.25), Math.round(prevClicks * 0.27)),
      sharePct: 25.0,
      impressions: Math.round(totalImpressions * 0.28),
      ctr: round2(((totalClicks * 0.25) / (totalImpressions * 0.28)) * 100),
      position: 7.9,
    },
    {
      device: 'TABLET',
      label: 'Tablette',
      clicks: Math.max(1, totalClicks - Math.round(totalClicks * 0.71) - Math.round(totalClicks * 0.25)),
      previousClicks: Math.max(1, prevClicks - Math.round(prevClicks * 0.69) - Math.round(prevClicks * 0.27)),
      clicksDeltaPct: 6.4,
      sharePct: 4.0,
      impressions: Math.round(totalImpressions * 0.04),
      ctr: 5.7,
      position: 6.8,
    },
  ];

  const countries: GscCountryRow[] = [
    {
      code: 'usa',
      label: 'États-Unis',
      clicks: Math.round(totalClicks * 0.87),
      sharePct: 87.0,
      impressions: Math.round(totalImpressions * 0.84),
      ctr: 6.02,
      position: 6.4,
    },
    {
      code: 'can',
      label: 'Canada',
      clicks: Math.round(totalClicks * 0.065),
      sharePct: 6.5,
      impressions: Math.round(totalImpressions * 0.072),
      ctr: 5.25,
      position: 7.1,
    },
    {
      code: 'fra',
      label: 'France',
      clicks: Math.round(totalClicks * 0.032),
      sharePct: 3.2,
      impressions: Math.round(totalImpressions * 0.041),
      ctr: 4.52,
      position: 8.3,
    },
    {
      code: 'gbr',
      label: 'Royaume-Uni',
      clicks: Math.round(totalClicks * 0.018),
      sharePct: 1.8,
      impressions: Math.round(totalImpressions * 0.025),
      ctr: 4.18,
      position: 9.2,
    },
  ];

  const brandClicks = Math.round(totalClicks * 0.54);
  const nonBrandClicks = Math.max(0, totalClicks - brandClicks);
  const brandSplit: GscBrandSplit = {
    brandClicks,
    brandImpressions: Math.round(totalImpressions * 0.22),
    brandSharePct: 54.0,
    brandClicksDeltaPct: isYoy ? 14.2 : 9.8,
    nonBrandClicks,
    nonBrandImpressions: Math.round(totalImpressions * 0.78),
    nonBrandSharePct: 46.0,
    nonBrandClicksDeltaPct: isYoy ? 23.4 : 15.6,
  };

  const sitemaps: GscSitemapInfo[] = [
    {
      path: `${baseUrl}/sitemap.xml`,
      lastSubmitted: new Date(Date.now() - 86400_000 * 3).toISOString(),
      lastDownloaded: new Date(Date.now() - 3600_000 * 14).toISOString(),
      isPending: false,
      warnings: 0,
      errors: 0,
      submitted: 28,
      indexed: 27,
    },
  ];

  return {
    configured: false,
    siteUrl,
    compareMode,
    periodDays,
    periodLabel: `${periodDays} derniers jours (aperçu)`,
    comparePeriodLabel: isYoy ? 'vs même période N-1' : `vs ${periodDays} jours précédents`,
    kpis: {
      clicks: totalClicks,
      previousClicks: prevClicks,
      clicksDeltaPct: pctDelta(totalClicks, prevClicks),
      impressions: totalImpressions,
      previousImpressions: prevImpressions,
      impressionsDeltaPct: pctDelta(totalImpressions, prevImpressions),
      ctr: avgCtr,
      previousCtr: prevCtr,
      ctrDeltaPct: pctDelta(avgCtr, prevCtr),
      position: avgPos,
      previousPosition: prevPos,
      positionDelta: round1(avgPos - prevPos),
    },
    timeSeries,
    queries,
    topQueries,
    risingQueries,
    quickWins,
    risingPages,
    decliningPages,
    topPages,
    devices,
    countries,
    brandSplit,
    sitemaps,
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

interface GscRawSitemap {
  path?: string;
  lastSubmitted?: string;
  lastDownloaded?: string;
  isPending?: boolean;
  warnings?: string | number;
  errors?: string | number;
  contents?: Array<{
    type?: string;
    submitted?: string | number;
    indexed?: string | number;
  }>;
}

async function fetchSitemaps(
  siteUrl: string,
  accessToken: string
): Promise<GscSitemapInfo[]> {
  const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(
    siteUrl
  )}/sitemaps`;

  const res = await fetch(endpoint, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) return [];
  const data = (await res.json()) as { sitemap?: GscRawSitemap[] };
  return (data.sitemap ?? []).map((sm) => {
    const contents = sm.contents ?? [];
    const submitted = contents.reduce((sum, c) => sum + (Number(c.submitted ?? 0) || 0), 0);
    const indexed = contents.reduce((sum, c) => sum + (Number(c.indexed ?? 0) || 0), 0);
    return {
      path: sm.path ?? '',
      lastSubmitted: sm.lastSubmitted ?? null,
      lastDownloaded: sm.lastDownloaded ?? null,
      isPending: Boolean(sm.isPending),
      warnings: Number(sm.warnings ?? 0) || 0,
      errors: Number(sm.errors ?? 0) || 0,
      submitted,
      indexed,
    };
  });
}

function sumTotals(rows: GscApiRow[]) {
  const clicks = rows.reduce((s, r) => s + (r.clicks ?? 0), 0);
  const impressions = rows.reduce((s, r) => s + (r.impressions ?? 0), 0);
  const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
  const weightedPosition =
    impressions > 0
      ? rows.reduce((s, r) => s + (r.position ?? 0) * (r.impressions ?? 0), 0) / impressions
      : rows.length > 0
        ? rows.reduce((s, r) => s + (r.position ?? 0), 0) / rows.length
        : 0;
  return { clicks, impressions, ctr, position: weightedPosition };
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
  const periodDays = parsePeriodDays(req.query.days);

  const siteUrl = process.env.GSC_SITE_URL ?? 'https://www.bleuprovencenaples.com/';
  const rawSa = process.env.GSC_SERVICE_ACCOUNT_JSON;
  const hasOAuth = Boolean(
    process.env.GSC_OAUTH_CLIENT_ID &&
      process.env.GSC_OAUTH_CLIENT_SECRET &&
      process.env.GSC_OAUTH_REFRESH_TOKEN
  );

  if (!hasOAuth && !rawSa) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDemoData(siteUrl, compareMode, periodDays));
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
    start.setDate(start.getDate() - (periodDays - 1));

    const compareStart = new Date(start);
    const compareEnd = new Date(end);
    if (compareMode === 'yoy') {
      compareStart.setFullYear(compareStart.getFullYear() - 1);
      compareEnd.setFullYear(compareEnd.getFullYear() - 1);
    } else {
      compareEnd.setTime(start.getTime());
      compareEnd.setDate(compareEnd.getDate() - 1);
      compareStart.setTime(compareEnd.getTime());
      compareStart.setDate(compareStart.getDate() - (periodDays - 1));
    }

    const startIso = formatDateIso(start);
    const endIso = formatDateIso(end);
    const compareStartIso = formatDateIso(compareStart);
    const compareEndIso = formatDateIso(compareEnd);

    const [
      currentDaily,
      compareDaily,
      queryRows,
      compareQueryRows,
      currentPages,
      comparePages,
      currentDevices,
      compareDevices,
      currentCountries,
      sitemaps,
    ] = await Promise.all([
      queryGsc(siteUrl, accessToken, {
        startDate: startIso,
        endDate: endIso,
        dimensions: ['date'],
      }),
      queryGsc(siteUrl, accessToken, {
        startDate: compareStartIso,
        endDate: compareEndIso,
        dimensions: ['date'],
      }),
      queryGsc(siteUrl, accessToken, {
        startDate: startIso,
        endDate: endIso,
        dimensions: ['query'],
        rowLimit: 500,
      }),
      queryGsc(siteUrl, accessToken, {
        startDate: compareStartIso,
        endDate: compareEndIso,
        dimensions: ['query'],
        rowLimit: 500,
      }).catch(() => [] as GscApiRow[]),
      queryGsc(siteUrl, accessToken, {
        startDate: startIso,
        endDate: endIso,
        dimensions: ['page'],
        rowLimit: 100,
      }),
      queryGsc(siteUrl, accessToken, {
        startDate: compareStartIso,
        endDate: compareEndIso,
        dimensions: ['page'],
        rowLimit: 100,
      }),
      queryGsc(siteUrl, accessToken, {
        startDate: startIso,
        endDate: endIso,
        dimensions: ['device'],
      }).catch(() => [] as GscApiRow[]),
      queryGsc(siteUrl, accessToken, {
        startDate: compareStartIso,
        endDate: compareEndIso,
        dimensions: ['device'],
      }).catch(() => [] as GscApiRow[]),
      queryGsc(siteUrl, accessToken, {
        startDate: startIso,
        endDate: endIso,
        dimensions: ['country'],
        rowLimit: 10,
      }).catch(() => [] as GscApiRow[]),
      fetchSitemaps(siteUrl, accessToken).catch(() => [] as GscSitemapInfo[]),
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
    for (let i = 0; i < periodDays; i++) {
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
        ctr: round2((curRow?.ctr ?? 0) * 100),
        position: round1(curRow?.position ?? 0),
        compareDate: cmpIso,
        compareClicks: Math.round(cmpRow?.clicks ?? 0),
        compareImpressions: Math.round(cmpRow?.impressions ?? 0),
        compareCtr: round2((cmpRow?.ctr ?? 0) * 100),
        comparePosition: round1(cmpRow?.position ?? 0),
      });
    }

    // Queries mapping & comparison
    const prioritySet = new Set(PRIORITY_QUERIES);
    const queryMap = new Map<string, GscApiRow>();
    for (const r of queryRows) {
      const q = (r.keys?.[0] ?? '').toLowerCase();
      if (q) queryMap.set(q, r);
    }

    const compareQueryMap = new Map<string, GscApiRow>();
    for (const r of compareQueryRows) {
      const q = (r.keys?.[0] ?? '').toLowerCase();
      if (q) compareQueryMap.set(q, r);
    }

    const buildQueryRow = (
      queryLabel: string,
      curRow?: GscApiRow,
      prevRow?: GscApiRow
    ): GscQueryRow => {
      const lower = queryLabel.toLowerCase();
      const clicks = Math.round(curRow?.clicks ?? 0);
      const previousClicks = Math.round(prevRow?.clicks ?? 0);
      const clicksDelta = clicks - previousClicks;
      const curPos = round1(curRow?.position ?? 0);
      const prevPos = prevRow?.position ? round1(prevRow.position) : undefined;
      return {
        query: queryLabel,
        clicks,
        previousClicks,
        clicksDelta,
        clicksDeltaPct: pctDelta(clicks, previousClicks),
        impressions: Math.round(curRow?.impressions ?? 0),
        previousImpressions: Math.round(prevRow?.impressions ?? 0),
        ctr: round2((curRow?.ctr ?? 0) * 100),
        position: curPos,
        previousPosition: prevPos,
        positionDelta:
          curPos > 0 && prevPos !== undefined ? round1(curPos - prevPos) : undefined,
        isPriority: prioritySet.has(lower),
        isBrand: isBrandQuery(lower),
        isNew: previousClicks === 0 && clicks > 0,
      };
    };

    const queries: GscQueryRow[] = PRIORITY_QUERIES.map((q) =>
      buildQueryRow(q, queryMap.get(q), compareQueryMap.get(q))
    );

    const enrichedQueries: GscQueryRow[] = queryRows.map((r) => {
      const label = r.keys?.[0] ?? '';
      return buildQueryRow(label, r, compareQueryMap.get(label.toLowerCase()));
    });

    const topQueries: GscQueryRow[] = [...enrichedQueries]
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
      .slice(0, 12);

    const minRisingQueryClicks = periodDays === 7 ? 2 : 5;
    const risingQueries: GscQueryRow[] = enrichedQueries
      .filter((q) => (q.clicksDelta ?? 0) > 0 && q.clicks >= minRisingQueryClicks)
      .sort((a, b) => (b.clicksDelta ?? 0) - (a.clicksDelta ?? 0) || b.clicks - a.clicks)
      .slice(0, 10);

    // Quick Wins: position 4..15, meaningful impressions, CTR below 6%
    const minQuickWinImpressions = periodDays === 7 ? 20 : 50;
    const quickWins: GscQueryRow[] = enrichedQueries
      .filter(
        (q) =>
          q.position >= 4 &&
          q.position <= 15 &&
          q.impressions >= minQuickWinImpressions &&
          q.ctr < 6
      )
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 10);

    // Brand vs Non-Brand split (computed from query-attributed traffic)
    let brandClicks = 0;
    let brandImpressions = 0;
    let nonBrandClicks = 0;
    let nonBrandImpressions = 0;
    for (const r of queryRows) {
      const q = (r.keys?.[0] ?? '').toLowerCase();
      const c = r.clicks ?? 0;
      const im = r.impressions ?? 0;
      if (isBrandQuery(q)) {
        brandClicks += c;
        brandImpressions += im;
      } else {
        nonBrandClicks += c;
        nonBrandImpressions += im;
      }
    }

    let prevBrandClicks = 0;
    let prevNonBrandClicks = 0;
    for (const r of compareQueryRows) {
      const q = (r.keys?.[0] ?? '').toLowerCase();
      const c = r.clicks ?? 0;
      if (isBrandQuery(q)) {
        prevBrandClicks += c;
      } else {
        prevNonBrandClicks += c;
      }
    }

    const totalQueryClicks = brandClicks + nonBrandClicks;
    const brandSharePct =
      totalQueryClicks > 0 ? round1((brandClicks / totalQueryClicks) * 100) : 0;
    const nonBrandSharePct =
      totalQueryClicks > 0 ? round1(100 - brandSharePct) : 0;

    const brandSplit: GscBrandSplit = {
      brandClicks: Math.round(brandClicks),
      brandImpressions: Math.round(brandImpressions),
      brandSharePct,
      brandClicksDeltaPct:
        compareQueryRows.length > 0
          ? pctDelta(Math.round(brandClicks), Math.round(prevBrandClicks))
          : undefined,
      nonBrandClicks: Math.round(nonBrandClicks),
      nonBrandImpressions: Math.round(nonBrandImpressions),
      nonBrandSharePct,
      nonBrandClicksDeltaPct:
        compareQueryRows.length > 0
          ? pctDelta(Math.round(nonBrandClicks), Math.round(prevNonBrandClicks))
          : undefined,
    };

    // Pages: union of current and comparison pages for accurate rising/declining/top views
    const currentPageMap = new Map<string, GscApiRow>();
    for (const row of currentPages) {
      const page = row.keys?.[0];
      if (page) currentPageMap.set(page, row);
    }

    const comparePageMap = new Map<string, GscApiRow>();
    for (const row of comparePages) {
      const page = row.keys?.[0];
      if (page) comparePageMap.set(page, row);
    }

    const allPageUrls = new Set<string>([
      ...currentPageMap.keys(),
      ...comparePageMap.keys(),
    ]);

    const allPages: GscPageRow[] = [];
    for (const page of allPageUrls) {
      const curRow = currentPageMap.get(page);
      const prevRow = comparePageMap.get(page);
      const clicks = Math.round(curRow?.clicks ?? 0);
      const previousClicks = Math.round(prevRow?.clicks ?? 0);
      const clicksDelta = clicks - previousClicks;
      const impressions = Math.round(curRow?.impressions ?? 0);
      const previousImpressions = Math.round(prevRow?.impressions ?? 0);
      const curPos = curRow?.position ? round1(curRow.position) : 0;
      const prevPos = prevRow?.position ? round1(prevRow.position) : undefined;

      allPages.push({
        page,
        path: toRelativePath(page),
        clicks,
        previousClicks,
        clicksDelta,
        clicksDeltaPct: pctDelta(clicks, previousClicks),
        impressions,
        previousImpressions,
        impressionsDeltaPct: pctDelta(impressions, previousImpressions),
        ctr: round2((curRow?.ctr ?? 0) * 100),
        position: curPos,
        previousPosition: prevPos,
        positionDelta:
          curPos > 0 && prevPos !== undefined ? round1(curPos - prevPos) : undefined,
        sharePct: cur.clicks > 0 ? round1((clicks / cur.clicks) * 100) : 0,
        isNew: previousClicks === 0 && clicks > 0,
      });
    }

    const minRisingPageClicks = periodDays === 7 ? 2 : 5;
    const risingPages: GscPageRow[] = allPages
      .filter((p) => p.clicksDelta > 0 && p.clicks >= minRisingPageClicks)
      .sort((a, b) => b.clicksDelta - a.clicksDelta || b.clicks - a.clicks)
      .slice(0, 10);

    const minDecliningPrevClicks = periodDays === 7 ? 3 : 8;
    const decliningPages: GscPageRow[] = allPages
      .filter((p) => p.clicksDelta < 0 && p.previousClicks >= minDecliningPrevClicks)
      .sort((a, b) => a.clicksDelta - b.clicksDelta || b.previousClicks - a.previousClicks)
      .slice(0, 10);

    const topPages: GscPageRow[] = allPages
      .filter((p) => p.clicks > 0 || p.impressions > 0)
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
      .slice(0, 10);

    // Devices
    const compareDeviceMap = new Map<string, number>();
    for (const row of compareDevices) {
      const dev = row.keys?.[0];
      if (dev) compareDeviceMap.set(dev, Math.round(row.clicks ?? 0));
    }
    const totalDeviceClicks = currentDevices.reduce((sum, r) => sum + (r.clicks ?? 0), 0);
    const devices: GscDeviceRow[] = currentDevices
      .map((row) => {
        const key = (row.keys?.[0] ?? 'OTHER').toUpperCase();
        const clicks = Math.round(row.clicks ?? 0);
        const previousClicks = compareDeviceMap.get(key);
        return {
          device: key,
          label: DEVICE_LABELS[key] ?? key,
          clicks,
          previousClicks,
          clicksDeltaPct:
            previousClicks !== undefined ? pctDelta(clicks, previousClicks) : undefined,
          sharePct:
            totalDeviceClicks > 0 ? round1((clicks / totalDeviceClicks) * 100) : 0,
          impressions: Math.round(row.impressions ?? 0),
          ctr: round2((row.ctr ?? 0) * 100),
          position: round1(row.position ?? 0),
        };
      })
      .sort((a, b) => b.clicks - a.clicks);

    // Countries
    const totalCountryClicks =
      cur.clicks > 0
        ? cur.clicks
        : currentCountries.reduce((sum, r) => sum + (r.clicks ?? 0), 0);
    const countries: GscCountryRow[] = currentCountries
      .map((row) => {
        const code = (row.keys?.[0] ?? '').toLowerCase();
        const clicks = Math.round(row.clicks ?? 0);
        return {
          code,
          label: formatCountryLabel(code),
          clicks,
          sharePct:
            totalCountryClicks > 0 ? round1((clicks / totalCountryClicks) * 100) : 0,
          impressions: Math.round(row.impressions ?? 0),
          ctr: round2((row.ctr ?? 0) * 100),
          position: round1(row.position ?? 0),
        };
      })
      .filter((c) => c.clicks > 0 || c.impressions > 0)
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
      .slice(0, 6);

    const payload: GscResponse = {
      configured: true,
      siteUrl,
      compareMode,
      periodDays,
      periodLabel: `${startIso} → ${endIso}`,
      comparePeriodLabel:
        compareMode === 'yoy'
          ? `vs N-1 (${compareStartIso} → ${compareEndIso})`
          : `vs ${periodDays} j préc. (${compareStartIso} → ${compareEndIso})`,
      kpis: {
        clicks: Math.round(cur.clicks),
        previousClicks: Math.round(prev.clicks),
        clicksDeltaPct: pctDelta(cur.clicks, prev.clicks),
        impressions: Math.round(cur.impressions),
        previousImpressions: Math.round(prev.impressions),
        impressionsDeltaPct: pctDelta(cur.impressions, prev.impressions),
        ctr: round2(cur.ctr),
        previousCtr: round2(prev.ctr),
        ctrDeltaPct: pctDelta(cur.ctr, prev.ctr),
        position: round1(cur.position),
        previousPosition: round1(prev.position),
        positionDelta: round1(cur.position - prev.position),
      },
      timeSeries,
      queries,
      topQueries,
      risingQueries,
      quickWins,
      risingPages,
      decliningPages,
      topPages,
      devices,
      countries,
      brandSplit,
      sitemaps,
    };

    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur Google Search Console';
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDemoData(siteUrl, compareMode, periodDays, message));
  }
}
