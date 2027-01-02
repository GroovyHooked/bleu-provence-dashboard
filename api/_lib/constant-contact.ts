import crypto from 'node:crypto';
import type { VercelRequest } from '@vercel/node';
import { cacheGet, cacheSet } from './redis.js';
import type {
  ConstantContactCampaignSummary,
  ConstantContactConsentCounts,
  ConstantContactKpis,
  ConstantContactList,
  ConstantContactResponse,
  CreateCcDraftResponse,
  SendCcTestResponse,
} from './types.js';

const CC_API_BASE = 'https://api.cc.email/v3';
const CC_AUTH_BASE = 'https://authz.constantcontact.com/oauth2/default/v1';
const CC_APP_BASE = 'https://app.constantcontact.com';
const CC_SCOPES = 'contact_data campaign_data offline_access';

export const CC_TOKENS_CACHE_KEY = 'bp:cc:tokens:v1';
export const CC_SUMMARY_CACHE_KEY = 'bp:cc:summary:v1';
export const CC_TEST_SANDBOX_CACHE_KEY = 'bp:cc:test_sandbox:v1';
export const CC_OAUTH_STATE_PREFIX = 'bp:cc:oauth_state:';
const CC_TEST_SANDBOX_NAME = '[Bleu Provence Studio] Aperçu Test';
const CC_SUMMARY_TTL_SECONDS = 60 * 5; // 5 min
const CC_TOKEN_REFRESH_BUFFER_MS = 2 * 60 * 1000; // 2 min avant expiration

interface StoredCcTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  updatedAt: string;
}

interface CcTokenApiResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  error?: string;
  error_description?: string;
}

export interface ConstantContactEnvConfig {
  clientId: string | null;
  clientSecret: string | null;
  redirectUri: string | null;
  seedRefreshToken: string | null;
  fromEmail: string | null;
  fromName: string;
  replyToEmail: string | null;
  oauthAppConfigured: boolean;
}

export function getConstantContactConfig(req?: VercelRequest): ConstantContactEnvConfig {
  const clientId = process.env.CC_CLIENT_ID?.trim() || null;
  const clientSecret = process.env.CC_CLIENT_SECRET?.trim() || null;
  const seedRefreshToken = process.env.CC_REFRESH_TOKEN?.trim() || null;
  const fromEmail = process.env.CC_FROM_EMAIL?.trim() || null;
  const fromName = process.env.CC_FROM_NAME?.trim() || 'Bleu Provence';
  const replyToEmail = process.env.CC_REPLY_TO_EMAIL?.trim() || fromEmail;

  let redirectUri = process.env.CC_REDIRECT_URI?.trim() || null;
  if (!redirectUri && req) {
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader || 'https';
    const hostHeader = req.headers['x-forwarded-host'] ?? req.headers.host;
    const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
    if (host) {
      redirectUri = `${proto}://${host}/api/cc-auth`;
    }
  }

  return {
    clientId,
    clientSecret,
    redirectUri,
    seedRefreshToken,
    fromEmail,
    fromName,
    replyToEmail,
    oauthAppConfigured: Boolean(clientId && clientSecret),
  };
}

export function buildCcEditUrl(campaignId: string): string {
  return `${CC_APP_BASE}/pages/emails/v2/edit/${encodeURIComponent(campaignId)}`;
}

export async function createCcOAuthState(): Promise<string> {
  const state = crypto.randomBytes(24).toString('hex');
  await cacheSet(`${CC_OAUTH_STATE_PREFIX}${state}`, { createdAt: Date.now() }, 600);
  return state;
}

export async function consumeCcOAuthState(state: string): Promise<boolean> {
  if (!state || state.length < 16) return false;
  const key = `${CC_OAUTH_STATE_PREFIX}${state}`;
  const cached = await cacheGet<{ createdAt: number }>(key);
  if (!cached.data) return false;
  // Invalide l'état immédiatement (usage unique)
  await cacheSet(key, null, 1);
  return true;
}

export function buildCcAuthorizeUrl(clientId: string, redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: CC_SCOPES,
    state,
  });
  return `${CC_AUTH_BASE}/authorize?${params.toString()}`;
}

function buildBasicAuthHeader(clientId: string, clientSecret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64')}`;
}

export async function saveCcTokens(tokens: StoredCcTokens): Promise<void> {
  // Persiste sans expiration courte pour conserver le refresh_token
  await cacheSet(CC_TOKENS_CACHE_KEY, tokens);
}

export async function clearCcTokens(): Promise<void> {
  await cacheSet(CC_TOKENS_CACHE_KEY, null, 1);
  await cacheSet(CC_SUMMARY_CACHE_KEY, null, 1);
}

async function getStoredCcTokens(): Promise<StoredCcTokens | null> {
  const cached = await cacheGet<StoredCcTokens | null>(CC_TOKENS_CACHE_KEY);
  if (cached.data && cached.data.refreshToken) {
    return cached.data;
  }
  const seedRefreshToken = process.env.CC_REFRESH_TOKEN?.trim() || null;
  if (seedRefreshToken) {
    return {
      accessToken: '',
      refreshToken: seedRefreshToken,
      expiresAt: 0,
      updatedAt: new Date(0).toISOString(),
    };
  }
  return null;
}

export async function exchangeCcCodeForTokens(
  code: string,
  redirectUri: string
): Promise<StoredCcTokens> {
  const config = getConstantContactConfig();
  if (!config.clientId || !config.clientSecret) {
    throw new Error('CC_CLIENT_ID et CC_CLIENT_SECRET requis.');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
  });

  const res = await fetch(`${CC_AUTH_BASE}/token`, {
    method: 'POST',
    headers: {
      Authorization: buildBasicAuthHeader(config.clientId, config.clientSecret),
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: body.toString(),
  });

  const data = (await res.json().catch(() => ({}))) as CcTokenApiResponse;
  if (!res.ok || !data.access_token || !data.refresh_token) {
    throw new Error(
      data.error_description || data.error || `Échec échange OAuth Constant Contact (HTTP ${res.status})`
    );
  }

  const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : 7200;
  const tokens: StoredCcTokens = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + expiresInSec * 1000,
    updatedAt: new Date().toISOString(),
  };

  await saveCcTokens(tokens);
  await cacheSet(CC_SUMMARY_CACHE_KEY, null, 1);
  return tokens;
}

async function refreshCcTokens(currentRefreshToken: string): Promise<StoredCcTokens> {
  const config = getConstantContactConfig();
  if (!config.clientId || !config.clientSecret) {
    throw new Error('CC_CLIENT_ID et CC_CLIENT_SECRET requis pour renouveler le token.');
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: currentRefreshToken,
  });

  const res = await fetch(`${CC_AUTH_BASE}/token`, {
    method: 'POST',
    headers: {
      Authorization: buildBasicAuthHeader(config.clientId, config.clientSecret),
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: body.toString(),
  });

  const data = (await res.json().catch(() => ({}))) as CcTokenApiResponse;
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ||
        data.error ||
        `Impossible de renouveler le token Constant Contact (HTTP ${res.status})`
    );
  }

  const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : 7200;
  const tokens: StoredCcTokens = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || currentRefreshToken,
    expiresAt: Date.now() + expiresInSec * 1000,
    updatedAt: new Date().toISOString(),
  };

  await saveCcTokens(tokens);
  return tokens;
}

async function getValidCcAccessToken(forceRefresh = false): Promise<string> {
  const stored = await getStoredCcTokens();
  if (!stored) {
    throw new Error('Compte Constant Contact non connecté (OAuth requis).');
  }

  if (
    !forceRefresh &&
    stored.accessToken &&
    stored.expiresAt > Date.now() + CC_TOKEN_REFRESH_BUFFER_MS
  ) {
    return stored.accessToken;
  }

  const refreshed = await refreshCcTokens(stored.refreshToken);
  return refreshed.accessToken;
}

async function ccFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${CC_API_BASE}${path}`;
  const runRequest = async (accessToken: string) =>
    fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });

  let token = await getValidCcAccessToken(false);
  let res = await runRequest(token);

  if (res.status === 401) {
    token = await getValidCcAccessToken(true);
    res = await runRequest(token);
  }

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    const errPayload = json as
      | Array<{ error_message?: string; error_key?: string }>
      | { error_message?: string; message?: string; error?: string }
      | null;
    let detail = `Constant Contact API HTTP ${res.status}`;
    if (Array.isArray(errPayload) && errPayload[0]?.error_message) {
      detail = errPayload[0].error_message;
    } else if (errPayload && !Array.isArray(errPayload)) {
      detail = errPayload.error_message || errPayload.message || errPayload.error || detail;
    }
    throw new Error(detail);
  }

  return json as T;
}

function safeRate(numerator: number, denominator: number): number {
  if (!denominator || denominator <= 0) return 0;
  return Number(((numerator / denominator) * 100).toFixed(1));
}

function normalizeCampaignStatus(rawStatus: string): 'sent' | 'draft' | 'scheduled' | 'other' {
  const s = rawStatus.toUpperCase();
  if (s === 'DONE' || s === 'SENT') return 'sent';
  if (s === 'DRAFT') return 'draft';
  if (s === 'SCHEDULED') return 'scheduled';
  return 'other';
}

function emptyKpis(): ConstantContactKpis {
  return {
    activeContacts: 0,
    unsubscribedContacts: 0,
    sentCampaignsCount: 0,
    draftCampaignsCount: 0,
    avgOpenRate: 0,
    avgClickRate: 0,
    avgBounceRate: 0,
    avgUnsubscribeRate: 0,
  };
}

interface CcSummariesApiResponse {
  bulk_email_campaign_summaries?: Array<{
    campaign_id?: string;
    campaign_type?: string;
    last_sent_date?: string;
    unique_counts?: {
      sends?: number;
      opens?: number;
      clicks?: number;
      did_not_open?: number;
      bounces?: number;
      optouts?: number;
      abuse?: number;
    };
  }>;
}

interface CcCampaignsApiResponse {
  campaigns?: Array<{
    campaign_id: string;
    name: string;
    current_status?: string;
    created_at?: string;
    updated_at?: string;
    type_code?: number;
    campaign_activities?: Array<{
      campaign_activity_id?: string;
      role?: string;
    }>;
  }>;
}

interface CcContactCountsResponse {
  total?: number;
  explicit?: number;
  implicit?: number;
  pending?: number;
  unsubscribed?: number;
  temp_hold?: number;
  not_set?: number;
}

interface CcListsResponse {
  lists?: Array<{
    list_id: string;
    name: string;
    membership_count?: number;
    favorite?: boolean;
  }>;
}

interface CcAccountEmailsResponse {
  email_address?: string;
  confirm_status?: string;
}

async function resolveDefaultFromEmail(): Promise<string | null> {
  const config = getConstantContactConfig();
  if (config.fromEmail) return config.fromEmail;
  try {
    const emails = await ccFetch<CcAccountEmailsResponse[]>(
      '/account/emails?confirm_status=CONFIRMED'
    );
    if (Array.isArray(emails) && emails.length > 0 && emails[0]?.email_address) {
      return emails[0].email_address;
    }
  } catch {
    // Ignore if scope/account emails endpoint is unavailable
  }
  return null;
}

export async function fetchConstantContactSummary(
  forceRefresh = false
): Promise<ConstantContactResponse> {
  const config = getConstantContactConfig();
  const checkedAt = new Date().toISOString();

  if (!config.oauthAppConfigured) {
    return {
      configured: false,
      oauthAppConfigured: false,
      connected: false,
      source: 'unconfigured',
      checkedAt,
      kpis: emptyKpis(),
      consentCounts: null,
      lists: [],
      campaigns: [],
      drafts: [],
      fromEmail: config.fromEmail,
    };
  }

  const stored = await getStoredCcTokens();
  if (!stored) {
    return {
      configured: false,
      oauthAppConfigured: true,
      connected: false,
      source: 'unconfigured',
      checkedAt,
      kpis: emptyKpis(),
      consentCounts: null,
      lists: [],
      campaigns: [],
      drafts: [],
      fromEmail: config.fromEmail,
    };
  }

  if (!forceRefresh) {
    const cached = await cacheGet<ConstantContactResponse>(CC_SUMMARY_CACHE_KEY);
    if (cached.data) {
      return { ...cached.data, source: cached.source === 'redis' ? 'redis' : 'memory' };
    }
  }

  try {
    const [summariesRes, campaignsRes, countsRes, listsRes, fromEmail] = await Promise.all([
      ccFetch<CcSummariesApiResponse>(
        '/reports/summary_reports/email_campaign_summaries?limit=15'
      ),
      ccFetch<CcCampaignsApiResponse>('/emails?limit=25'),
      ccFetch<CcContactCountsResponse>('/contacts/counts').catch(() => null),
      ccFetch<CcListsResponse>('/contact_lists?include_count=true&limit=20').catch(() => null),
      resolveDefaultFromEmail(),
    ]);

    const campaignMetaById = new Map<
      string,
      {
        name: string;
        rawStatus: string;
        updatedAt: string | null;
        primaryActivityId?: string;
        typeCode?: number;
      }
    >();

    for (const c of campaignsRes.campaigns ?? []) {
      const primaryActivity = (c.campaign_activities ?? []).find(
        (a) => a.role === 'primary_email'
      );
      campaignMetaById.set(c.campaign_id, {
        name: c.name,
        rawStatus: c.current_status ?? 'UNKNOWN',
        updatedAt: c.updated_at ?? c.created_at ?? null,
        primaryActivityId: primaryActivity?.campaign_activity_id,
        typeCode: c.type_code,
      });
    }

    const campaigns: ConstantContactCampaignSummary[] = (
      summariesRes.bulk_email_campaign_summaries ?? []
    )
      .filter((s) => Boolean(s.campaign_id))
      .map((s) => {
        const campaignId = s.campaign_id!;
        const meta = campaignMetaById.get(campaignId);
        const sends = s.unique_counts?.sends ?? 0;
        const opens = s.unique_counts?.opens ?? 0;
        const clicks = s.unique_counts?.clicks ?? 0;
        const didNotOpen = s.unique_counts?.did_not_open ?? 0;
        const bounces = s.unique_counts?.bounces ?? 0;
        const unsubscribes = s.unique_counts?.optouts ?? 0;
        const spamReports = s.unique_counts?.abuse ?? 0;

        return {
          campaignId,
          campaignActivityId: meta?.primaryActivityId,
          name: meta?.name ?? `Campagne ${campaignId.slice(0, 8)}`,
          status: 'sent',
          rawStatus: meta?.rawStatus ?? 'DONE',
          lastSentDate: s.last_sent_date ?? null,
          updatedAt: meta?.updatedAt ?? s.last_sent_date ?? null,
          formatType: meta?.typeCode,
          sends,
          opens,
          clicks,
          didNotOpen,
          bounces,
          unsubscribes,
          spamReports,
          openRate: safeRate(opens, sends),
          clickRate: safeRate(clicks, sends),
          bounceRate: safeRate(bounces, sends),
          unsubscribeRate: safeRate(unsubscribes, sends),
          editUrl: buildCcEditUrl(campaignId),
        };
      });

    const drafts: ConstantContactCampaignSummary[] = (campaignsRes.campaigns ?? [])
      .map((c) => {
        if (c.name === CC_TEST_SANDBOX_NAME) return null;
        const status = normalizeCampaignStatus(c.current_status ?? '');
        if (status !== 'draft' && status !== 'scheduled') return null;
        const primaryActivity = (c.campaign_activities ?? []).find(
          (a) => a.role === 'primary_email'
        );
        return {
          campaignId: c.campaign_id,
          campaignActivityId: primaryActivity?.campaign_activity_id,
          name: c.name,
          status,
          rawStatus: c.current_status ?? 'DRAFT',
          lastSentDate: null,
          updatedAt: c.updated_at ?? c.created_at ?? null,
          formatType: c.type_code,
          sends: 0,
          opens: 0,
          clicks: 0,
          didNotOpen: 0,
          bounces: 0,
          unsubscribes: 0,
          spamReports: 0,
          openRate: 0,
          clickRate: 0,
          bounceRate: 0,
          unsubscribeRate: 0,
          editUrl: buildCcEditUrl(c.campaign_id),
        } satisfies ConstantContactCampaignSummary;
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .slice(0, 8);

    const consentCounts: ConstantContactConsentCounts | null = countsRes
      ? {
          explicit: countsRes.explicit ?? 0,
          implicit: countsRes.implicit ?? 0,
          pending: countsRes.pending ?? 0,
          unsubscribed: countsRes.unsubscribed ?? 0,
          activeTotal: (countsRes.explicit ?? 0) + (countsRes.implicit ?? 0),
          total: countsRes.total ?? 0,
        }
      : null;

    const lists: ConstantContactList[] = (listsRes?.lists ?? [])
      .map((l) => ({
        id: l.list_id,
        name: l.name,
        membershipCount: l.membership_count ?? 0,
        favorite: Boolean(l.favorite),
      }))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.membershipCount - a.membershipCount);

    const campaignsWithSends = campaigns.filter((c) => c.sends > 0);
    const totalSends = campaignsWithSends.reduce((acc, c) => acc + c.sends, 0);
    const totalOpens = campaignsWithSends.reduce((acc, c) => acc + c.opens, 0);
    const totalClicks = campaignsWithSends.reduce((acc, c) => acc + c.clicks, 0);
    const totalBounces = campaignsWithSends.reduce((acc, c) => acc + c.bounces, 0);
    const totalUnsubs = campaignsWithSends.reduce((acc, c) => acc + c.unsubscribes, 0);

    const kpis: ConstantContactKpis = {
      activeContacts:
        consentCounts?.activeTotal ?? lists.reduce((max, l) => Math.max(max, l.membershipCount), 0),
      unsubscribedContacts: consentCounts?.unsubscribed ?? 0,
      sentCampaignsCount: campaigns.length,
      draftCampaignsCount: drafts.length,
      avgOpenRate: safeRate(totalOpens, totalSends),
      avgClickRate: safeRate(totalClicks, totalSends),
      avgBounceRate: safeRate(totalBounces, totalSends),
      avgUnsubscribeRate: safeRate(totalUnsubs, totalSends),
    };

    const payload: ConstantContactResponse = {
      configured: true,
      oauthAppConfigured: true,
      connected: true,
      source: 'live',
      checkedAt,
      kpis,
      consentCounts,
      lists,
      campaigns,
      drafts,
      fromEmail,
    };

    await cacheSet(CC_SUMMARY_CACHE_KEY, payload, CC_SUMMARY_TTL_SECONDS);
    return payload;
  } catch (err) {
    return {
      configured: false,
      oauthAppConfigured: true,
      connected: false,
      source: 'unconfigured',
      checkedAt,
      kpis: emptyKpis(),
      consentCounts: null,
      lists: [],
      campaigns: [],
      drafts: [],
      fromEmail: config.fromEmail,
      error: err instanceof Error ? err.message : 'Erreur API Constant Contact.',
    };
  }
}

function prepareCcHtmlContent(htmlContent: string): string {
  const trimmed = htmlContent.trim();
  if (trimmed.includes('[[trackingImage]]')) return trimmed;
  if (/<body\b[^>]*>/i.test(trimmed)) {
    return trimmed.replace(/<body\b[^>]*>/i, (match) => `${match}\n  [[trackingImage]]`);
  }
  return `[[trackingImage]]\n${trimmed}`;
}

async function resolveSenderDetails(params: {
  fromName?: string;
  fromEmail?: string;
  replyToEmail?: string;
}): Promise<{ fromName: string; fromEmail: string; replyToEmail: string }> {
  const config = getConstantContactConfig();
  const fromEmail = params.fromEmail?.trim() || (await resolveDefaultFromEmail());
  if (!fromEmail) {
    throw new Error(
      'Aucune adresse expéditrice vérifiée trouvée. Définissez CC_FROM_EMAIL dans Vercel.'
    );
  }
  const fromName = params.fromName?.trim() || config.fromName || 'Bleu Provence';
  const replyToEmail = params.replyToEmail?.trim() || config.replyToEmail || fromEmail;
  return { fromName, fromEmail, replyToEmail };
}

export async function updateCcHtmlDraftActivity(params: {
  campaignActivityId: string;
  subject: string;
  preheader?: string;
  htmlContent: string;
  fromName?: string;
  fromEmail?: string;
  replyToEmail?: string;
}): Promise<void> {
  const sender = await resolveSenderDetails(params);

  await ccFetch<unknown>(
    `/emails/activities/${encodeURIComponent(params.campaignActivityId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        format_type: 5,
        from_name: sender.fromName,
        from_email: sender.fromEmail,
        reply_to_email: sender.replyToEmail,
        subject: params.subject.slice(0, 200),
        ...(params.preheader ? { preheader: params.preheader.slice(0, 200) } : {}),
        html_content: prepareCcHtmlContent(params.htmlContent),
      }),
    }
  );
}

export async function createCcHtmlDraftCampaign(params: {
  name: string;
  subject: string;
  preheader?: string;
  htmlContent: string;
  fromName?: string;
  fromEmail?: string;
  replyToEmail?: string;
  invalidateCache?: boolean;
}): Promise<CreateCcDraftResponse> {
  const sender = await resolveSenderDetails(params);

  const created = await ccFetch<{
    campaign_id: string;
    name: string;
    campaign_activities?: Array<{
      campaign_activity_id: string;
      role: string;
    }>;
  }>('/emails', {
    method: 'POST',
    body: JSON.stringify({
      name: params.name.slice(0, 80),
      email_campaign_activities: [
        {
          format_type: 5,
          from_name: sender.fromName,
          from_email: sender.fromEmail,
          reply_to_email: sender.replyToEmail,
          subject: params.subject.slice(0, 200),
          ...(params.preheader ? { preheader: params.preheader.slice(0, 200) } : {}),
          html_content: prepareCcHtmlContent(params.htmlContent),
        },
      ],
    }),
  });

  const primaryActivity = (created.campaign_activities ?? []).find(
    (a) => a.role === 'primary_email'
  );
  if (!primaryActivity?.campaign_activity_id) {
    throw new Error('Brouillon créé, mais identifiant d’activité principal introuvable.');
  }

  if (params.invalidateCache !== false) {
    // Invalide le cache pour que le nouveau brouillon apparaisse immédiatement
    await cacheSet(CC_SUMMARY_CACHE_KEY, null, 1);
  }

  return {
    ok: true,
    campaignId: created.campaign_id,
    campaignActivityId: primaryActivity.campaign_activity_id,
    name: created.name,
    editUrl: buildCcEditUrl(created.campaign_id),
  };
}

interface StoredTestSandbox {
  campaignId: string;
  campaignActivityId: string;
}

async function getOrCreateTestSandboxActivity(params: {
  subject: string;
  preheader?: string;
  htmlContent: string;
}): Promise<string> {
  const cached = await cacheGet<StoredTestSandbox>(CC_TEST_SANDBOX_CACHE_KEY);
  if (cached.data?.campaignActivityId) {
    try {
      await updateCcHtmlDraftActivity({
        campaignActivityId: cached.data.campaignActivityId,
        subject: params.subject,
        preheader: params.preheader,
        htmlContent: params.htmlContent,
      });
      return cached.data.campaignActivityId;
    } catch {
      // Sandbox supprimée côté Constant Contact : on la recrée ci-dessous
    }
  }

  // Recherche une éventuelle sandbox existante pour éviter de créer des doublons
  try {
    const existing = await ccFetch<CcCampaignsApiResponse>('/emails?limit=50');
    const found = (existing.campaigns ?? []).find(
      (c) =>
        c.name === CC_TEST_SANDBOX_NAME &&
        normalizeCampaignStatus(c.current_status ?? '') === 'draft'
    );
    const activityId = found?.campaign_activities?.find(
      (a) => a.role === 'primary_email'
    )?.campaign_activity_id;
    if (found && activityId) {
      await updateCcHtmlDraftActivity({
        campaignActivityId: activityId,
        subject: params.subject,
        preheader: params.preheader,
        htmlContent: params.htmlContent,
      });
      await cacheSet(CC_TEST_SANDBOX_CACHE_KEY, {
        campaignId: found.campaign_id,
        campaignActivityId: activityId,
      });
      return activityId;
    }
  } catch {
    // Fallback : création directe
  }

  const created = await createCcHtmlDraftCampaign({
    name: CC_TEST_SANDBOX_NAME,
    subject: params.subject,
    preheader: params.preheader,
    htmlContent: params.htmlContent,
    invalidateCache: false,
  });

  await cacheSet(CC_TEST_SANDBOX_CACHE_KEY, {
    campaignId: created.campaignId,
    campaignActivityId: created.campaignActivityId,
  });

  return created.campaignActivityId;
}

export async function sendCcTestEmail(params: {
  campaignActivityId?: string;
  subject?: string;
  preheader?: string;
  htmlContent?: string;
  recipients: string[];
  personalMessage?: string;
}): Promise<SendCcTestResponse> {
  const cleanRecipients = params.recipients
    .map((email) => email.trim())
    .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    .slice(0, 5);

  if (cleanRecipients.length === 0) {
    throw new Error('Veuillez indiquer au moins une adresse email valide.');
  }

  let targetActivityId = params.campaignActivityId?.trim() || '';

  if (targetActivityId) {
    // Si un contenu à jour est fourni, synchronise le brouillon avant l'envoi test
    if (params.subject?.trim() && params.htmlContent?.trim()) {
      await updateCcHtmlDraftActivity({
        campaignActivityId: targetActivityId,
        subject: params.subject.trim(),
        preheader: params.preheader?.trim(),
        htmlContent: params.htmlContent,
      });
    }
  } else {
    if (!params.subject?.trim() || !params.htmlContent?.trim()) {
      throw new Error(
        'Objet et contenu HTML requis pour envoyer un email de test sans brouillon enregistré.'
      );
    }
    targetActivityId = await getOrCreateTestSandboxActivity({
      subject: params.subject.trim(),
      preheader: params.preheader?.trim(),
      htmlContent: params.htmlContent,
    });
  }

  await ccFetch<unknown>(
    `/emails/activities/${encodeURIComponent(targetActivityId)}/tests`,
    {
      method: 'POST',
      body: JSON.stringify({
        email_addresses: cleanRecipients,
        ...(params.personalMessage
          ? { personal_message: params.personalMessage.slice(0, 500) }
          : {}),
      }),
    }
  );

  return {
    ok: true,
    campaignActivityId: targetActivityId,
    recipients: cleanRecipients,
  };
}
