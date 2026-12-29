import * as cheerio from 'cheerio';
import type {
  RobotsCheck,
  SeoRouteCheck,
  SeoTechReport,
  SitemapCheck,
  WebVitalMetricSet,
  WebVitalRouteResult,
} from './types.js';

export const SEO_TECH_CACHE_KEY = 'bp:seo-tech:latest';
const BASE_URL = 'https://www.bleuprovencenaples.com';
const ROUTES_TO_CHECK = ['/', '/menu', '/farm', '/spaces', '/wine'];
const WEB_VITALS_ROUTES = ['/', '/menu', '/wine'];

async function fetchWithTimeout(url: string, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'BleuProvenceCommandCenter/1.0 (+SSG-Guard)',
        Accept: 'text/html,application/xml,text/plain,*/*',
      },
      redirect: 'follow',
    });
  } finally {
    clearTimeout(timer);
  }
}

async function checkRoute(path: string): Promise<SeoRouteCheck> {
  const url = `${BASE_URL}${path}`;
  try {
    const res = await fetchWithTimeout(url, 12000);
    const html = await res.text();
    const $ = cheerio.load(html);

    const title = $('title').first().text().trim() || null;
    const h1 = $('h1').first().text().replace(/\s+/g, ' ').trim() || null;
    const canonical = $('link[rel="canonical"]').first().attr('href')?.trim() || null;
    const jsonLdCount = $('script[type="application/ld+json"]').length;

    const issues: string[] = [];
    const ok = res.status === 200;

    if (!ok) {
      issues.push(`Code HTTP ${res.status} (attendu 200)`);
    }

    const bodyTextLower = html.toLowerCase();
    const hasLoadingPlaceholder = html.includes('Loading...');
    const hasJsDisabled = bodyTextLower.includes('javascript is disabled');

    if (hasLoadingPlaceholder) {
      issues.push('Contient "Loading..." dans le HTML brut (régression CSR suspectée)');
    }
    if (hasJsDisabled) {
      issues.push('Contient "JavaScript is disabled" dans le HTML brut');
    }
    if (!h1) {
      issues.push('Aucune balise <h1> détectée dans le HTML brut');
    }

    const ssgOk = ok && !hasLoadingPlaceholder && !hasJsDisabled && Boolean(h1);

    return {
      path,
      url,
      status: res.status,
      ok,
      ssgOk,
      title,
      h1,
      canonical,
      jsonLdCount,
      issues,
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Erreur réseau';
    return {
      path,
      url,
      status: null,
      ok: false,
      ssgOk: false,
      title: null,
      h1: null,
      canonical: null,
      jsonLdCount: 0,
      issues: [`Échec de la récupération : ${error}`],
      error,
    };
  }
}

async function checkRobots(): Promise<RobotsCheck> {
  const url = `${BASE_URL}/robots.txt`;
  try {
    const res = await fetchWithTimeout(url, 8000);
    const contentType = res.headers.get('content-type');
    const ok = res.status === 200 && Boolean(contentType?.toLowerCase().includes('text/plain'));
    return { url, status: res.status, contentType, ok };
  } catch (err) {
    return {
      url,
      status: null,
      contentType: null,
      ok: false,
      error: err instanceof Error ? err.message : 'Erreur réseau',
    };
  }
}

async function checkSitemap(): Promise<SitemapCheck> {
  const url = `${BASE_URL}/sitemap.xml`;
  try {
    const res = await fetchWithTimeout(url, 8000);
    const contentType = res.headers.get('content-type');
    const body = await res.text();
    const locMatches = body.match(/<loc>/gi);
    const locCount = locMatches ? locMatches.length : 0;
    const isXml = Boolean(contentType?.toLowerCase().includes('xml'));
    const ok = res.status === 200 && isXml;
    return { url, status: res.status, contentType, ok, locCount };
  } catch (err) {
    return {
      url,
      status: null,
      contentType: null,
      ok: false,
      locCount: 0,
      error: err instanceof Error ? err.message : 'Erreur réseau',
    };
  }
}

interface PsiAudit {
  numericValue?: number;
}

interface PsiResponse {
  lighthouseResult?: {
    categories?: {
      performance?: { score?: number | null };
    };
    audits?: {
      'largest-contentful-paint'?: PsiAudit;
      'interaction-to-next-paint'?: PsiAudit;
      'total-blocking-time'?: PsiAudit;
      'cumulative-layout-shift'?: PsiAudit;
    };
  };
  loadingExperience?: {
    metrics?: {
      INTERACTION_TO_NEXT_PAINT?: { percentile?: number };
    };
  };
  error?: { message?: string };
}

async function fetchPageSpeed(
  url: string,
  strategy: 'mobile' | 'desktop',
  apiKey?: string
): Promise<WebVitalMetricSet> {
  const params = new URLSearchParams({
    url,
    strategy,
    category: 'performance',
  });
  if (apiKey) {
    params.set('key', apiKey);
  }

  try {
    const res = await fetchWithTimeout(
      `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`,
      25000
    );
    const data = (await res.json()) as PsiResponse;
    if (!res.ok || data.error) {
      return {
        performance: null,
        lcpMs: null,
        inpMs: null,
        cls: null,
        error: data.error?.message ?? `HTTP ${res.status}`,
      };
    }

    const perfScore = data.lighthouseResult?.categories?.performance?.score;
    const audits = data.lighthouseResult?.audits;
    const lcp = audits?.['largest-contentful-paint']?.numericValue ?? null;
    const inp =
      data.loadingExperience?.metrics?.INTERACTION_TO_NEXT_PAINT?.percentile ??
      audits?.['interaction-to-next-paint']?.numericValue ??
      audits?.['total-blocking-time']?.numericValue ??
      null;
    const cls = audits?.['cumulative-layout-shift']?.numericValue ?? null;

    return {
      performance: typeof perfScore === 'number' ? Math.round(perfScore * 100) : null,
      lcpMs: typeof lcp === 'number' ? Math.round(lcp) : null,
      inpMs: typeof inp === 'number' ? Math.round(inp) : null,
      cls: typeof cls === 'number' ? Number(cls.toFixed(3)) : null,
    };
  } catch (err) {
    return {
      performance: null,
      lcpMs: null,
      inpMs: null,
      cls: null,
      error: err instanceof Error ? err.message : 'Timeout PageSpeed',
    };
  }
}

async function collectWebVitals(): Promise<WebVitalRouteResult[]> {
  const apiKey = process.env.PAGESPEED_API_KEY;
  return Promise.all(
    WEB_VITALS_ROUTES.map(async (path) => {
      const url = `${BASE_URL}${path}`;
      const [mobile, desktop] = await Promise.all([
        fetchPageSpeed(url, 'mobile', apiKey),
        fetchPageSpeed(url, 'desktop', apiKey),
      ]);
      return { path, url, mobile, desktop };
    })
  );
}

export async function runSeoTechScan(options?: { includeWebVitals?: boolean }): Promise<SeoTechReport> {
  const includeWebVitals = options?.includeWebVitals ?? true;
  const [routes, robots, sitemap, webVitals] = await Promise.all([
    Promise.all(ROUTES_TO_CHECK.map((path) => checkRoute(path))),
    checkRobots(),
    checkSitemap(),
    includeWebVitals ? collectWebVitals() : Promise.resolve([]),
  ]);

  const criticalReasons: string[] = [];
  for (const r of routes) {
    if (!r.ssgOk) {
      criticalReasons.push(`SSG/CSR alerte sur ${r.path}`);
    }
  }
  if (!robots.ok) {
    criticalReasons.push(`/robots.txt invalide (HTTP ${robots.status ?? 'erreur'})`);
  }
  if (!sitemap.ok) {
    criticalReasons.push(`/sitemap.xml invalide (HTTP ${sitemap.status ?? 'erreur'})`);
  }

  return {
    scannedAt: new Date().toISOString(),
    source: 'live',
    baseUrl: BASE_URL,
    routes,
    robots,
    sitemap,
    webVitals,
    webVitalsConfigured: Boolean(process.env.PAGESPEED_API_KEY),
    hasCriticalIssue: criticalReasons.length > 0,
    criticalReasons,
  };
}
