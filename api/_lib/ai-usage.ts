import crypto from 'node:crypto';
import { cacheGet, cacheSet, isRedisConfigured } from './redis.js';
import type {
  AiCallStatus,
  AiDailyHistoryPoint,
  AiFeatureSource,
  AiModelDailyUsage,
  AiModelQuotaCardData,
  AiModelQuotaLimits,
  AiQuotasResponse,
  AiTierId,
  AiUsageEvent,
} from './types.js';

export const DEFAULT_GEMINI_FALLBACK_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
];

const USAGE_DAY_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 jours
const CATALOG_CACHE_TTL_SECONDS = 60 * 60 * 6; // 6 heures
const LIMITS_CACHE_KEY = 'bp:ai:limits:v1';
const CATALOG_CACHE_KEY = 'bp:ai:catalog:v1';
const MAX_RECENT_EVENTS = 30;
const MINUTE_WINDOW_MS = 60_000;

interface ModelDefinition {
  id: string;
  provider: 'gemini' | 'perplexity';
  tierRequirement: 'free' | 'paid';
  label: string;
  shortLabel: string;
  role: string;
  hint: string;
  isAlias: boolean;
  thinkingEnabled: boolean;
  defaultLimits: AiModelQuotaLimits;
  fallbackInputLimit: number | null;
  fallbackOutputLimit: number | null;
}

export const AI_MODEL_CATALOG: readonly ModelDefinition[] = [
  {
    id: 'gemini-helium',
    provider: 'gemini',
    tierRequirement: 'free',
    label: 'Gemini Helium — Qualité max',
    shortLabel: 'Gemini Helium',
    role: 'Qualité max',
    hint: 'Meilleur style éditorial et nuances pour avis sensibles (Free Tier serré)',
    isAlias: false,
    thinkingEnabled: true,
    defaultLimits: { rpm: 5, tpm: 250_000, rpd: 20 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemini-4-hydrogen',
    provider: 'gemini',
    tierRequirement: 'free',
    label: 'Gemini 4 Hydrogen — Équilibré',
    shortLabel: 'Gemini 4 Hydrogen',
    role: 'Équilibré',
    hint: 'Nuancé et fiable pour avis délicats et posts réseaux sociaux',
    isAlias: false,
    thinkingEnabled: true,
    defaultLimits: { rpm: 10, tpm: 250_000, rpd: 50 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemini-3.8-flash',
    provider: 'gemini',
    tierRequirement: 'free',
    label: 'Gemini 3.8 Flash — Structuré',
    shortLabel: 'Gemini 3.8 Flash',
    role: 'Structuré',
    hint: 'Rapide et rigoureux sur les formats marketing JSON (Instagram, FB, Newsletter)',
    isAlias: false,
    thinkingEnabled: true,
    defaultLimits: { rpm: 10, tpm: 250_000, rpd: 100 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemini-3.6-flash',
    provider: 'gemini',
    tierRequirement: 'free',
    label: 'Gemini 3.6 Flash — Polyvalent',
    shortLabel: 'Gemini 3.6 Flash',
    role: 'Polyvalent',
    hint: 'Flash stable avec quota séparé de 3.8 Flash · bon équilibre vitesse/style',
    isAlias: false,
    thinkingEnabled: true,
    defaultLimits: { rpm: 10, tpm: 250_000, rpd: 100 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemini-3.5-flash-lite',
    provider: 'gemini',
    tierRequirement: 'free',
    label: 'Gemini 3.5 Flash-Lite — Rapide',
    shortLabel: 'Gemini 3.5 Flash-Lite',
    role: 'Haut volume',
    hint: 'Ultra-rapide · quotas Free Tier journaliers les plus généreux',
    isAlias: false,
    thinkingEnabled: false,
    defaultLimits: { rpm: 15, tpm: 250_000, rpd: 500 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemini-3.1-flash-lite',
    provider: 'gemini',
    tierRequirement: 'free',
    label: 'Gemini 3.1 Flash-Lite — Haut volume',
    shortLabel: 'Gemini 3.1 Flash-Lite',
    role: 'Haut volume',
    hint: 'Second bucket Flash-Lite très généreux pour répartir vos générations quotidiennes',
    isAlias: false,
    thinkingEnabled: false,
    defaultLimits: { rpm: 15, tpm: 250_000, rpd: 500 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemini-3-flash-preview',
    provider: 'gemini',
    tierRequirement: 'free',
    label: 'Gemini 3 Flash Preview — Secours Flash',
    shortLabel: 'Gemini 3 Flash Preview',
    role: 'Preview',
    hint: 'Modèle Flash Preview gratuit avec quota dédié en secours de 3.8 / 3.6 Flash',
    isAlias: false,
    thinkingEnabled: true,
    defaultLimits: { rpm: 10, tpm: 250_000, rpd: 100 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemma-4-31b-it',
    provider: 'gemini',
    tierRequirement: 'free',
    label: 'Gemma 4 31B IT — Open Model (Rédaction)',
    shortLabel: 'Gemma 4 31B',
    role: 'Open Model',
    hint: 'Modèle ouvert Google 31B · quota Free Tier indépendant de la gamme Gemini',
    isAlias: false,
    thinkingEnabled: false,
    defaultLimits: { rpm: 30, tpm: 15_000, rpd: 1_500 },
    fallbackInputLimit: 262_144,
    fallbackOutputLimit: 8_192,
  },
  {
    id: 'gemma-4-26b-a4b-it',
    provider: 'gemini',
    tierRequirement: 'free',
    label: 'Gemma 4 26B MoE — Open Model (Rapide)',
    shortLabel: 'Gemma 4 26B MoE',
    role: 'Open Rapide',
    hint: 'Architecture MoE très véloce · quota Free Tier indépendant très large',
    isAlias: false,
    thinkingEnabled: false,
    defaultLimits: { rpm: 30, tpm: 15_000, rpd: 1_500 },
    fallbackInputLimit: 262_144,
    fallbackOutputLimit: 8_192,
  },
  {
    id: 'gemini-flash-latest',
    provider: 'gemini',
    tierRequirement: 'free',
    label: 'Flash Latest (alias Google)',
    shortLabel: 'Flash Latest',
    role: 'Alias Auto',
    hint: 'Alias automatique vers le dernier Flash gratuit (partage son quota Google)',
    isAlias: true,
    thinkingEnabled: false,
    defaultLimits: { rpm: 10, tpm: 250_000, rpd: 100 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemini-flash-lite-latest',
    provider: 'gemini',
    tierRequirement: 'free',
    label: 'Flash-Lite Latest (alias Google)',
    shortLabel: 'Flash-Lite Latest',
    role: 'Défaut serveur',
    hint: 'Alias automatique Flash-Lite utilisé par défaut en mode Auto & veille presse',
    isAlias: true,
    thinkingEnabled: false,
    defaultLimits: { rpm: 15, tpm: 250_000, rpd: 500 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemini-4-carbon',
    provider: 'gemini',
    tierRequirement: 'paid',
    label: 'Gemini 4 Carbon — Flagship (Paid Tier)',
    shortLabel: 'Gemini 4 Carbon',
    role: 'Flagship Paid',
    hint: 'Modèle le plus puissant de Google · nécessite facturation AI Studio (Tier 1+)',
    isAlias: false,
    thinkingEnabled: true,
    defaultLimits: { rpm: 150, tpm: 2_000_000, rpd: 10_000 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemini-4-neon',
    provider: 'gemini',
    tierRequirement: 'paid',
    label: 'Gemini 4 Neon — Frontière rapide (Paid Tier)',
    shortLabel: 'Gemini 4 Neon',
    role: 'Frontière Paid',
    hint: 'Intelligence frontière rapide · nécessite facturation AI Studio (Tier 1+)',
    isAlias: false,
    thinkingEnabled: true,
    defaultLimits: { rpm: 150, tpm: 2_000_000, rpd: 10_000 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemini-4-argon',
    provider: 'gemini',
    tierRequirement: 'paid',
    label: 'Gemini 4 Argon — Frontière efficient (Paid Tier)',
    shortLabel: 'Gemini 4 Argon',
    role: 'Efficient Paid',
    hint: 'Raisonnement frontière plus rapide que Carbon · nécessite facturation (Tier 1+)',
    isAlias: false,
    thinkingEnabled: true,
    defaultLimits: { rpm: 150, tpm: 2_000_000, rpd: 10_000 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'gemini-3.1-pro-preview',
    provider: 'gemini',
    tierRequirement: 'paid',
    label: 'Gemini 3.1 Pro Preview (Paid Tier)',
    shortLabel: 'Gemini 3.1 Pro',
    role: 'Pro Paid',
    hint: 'Modèle Pro 3.1 haute rédaction · nécessite facturation AI Studio (Tier 1+)',
    isAlias: false,
    thinkingEnabled: true,
    defaultLimits: { rpm: 150, tpm: 2_000_000, rpd: 10_000 },
    fallbackInputLimit: 1_048_576,
    fallbackOutputLimit: 65_536,
  },
  {
    id: 'perplexity/sonar',
    provider: 'perplexity',
    tierRequirement: 'paid',
    label: 'Perplexity Sonar (secours)',
    shortLabel: 'Perplexity Sonar',
    role: 'Fallback',
    hint: 'Moteur de secours utilisé pour la presse si Gemini est absent ou échoue',
    isAlias: false,
    thinkingEnabled: false,
    defaultLimits: { rpm: 50, tpm: 0, rpd: 0 },
    fallbackInputLimit: 128_000,
    fallbackOutputLimit: 4_096,
  },
];

interface StoredModelUsage {
  requests: number;
  errors: number;
  rateLimited: number;
  promptTokens: number;
  candidatesTokens: number;
  thoughtsTokens: number;
  totalTokens: number;
  totalLatencyMs: number;
  latencyCount: number;
  lastUsedAt: string | null;
  lastStatus: AiCallStatus | null;
  lastError: string | null;
  lastRateLimitedAt: string | null;
  byFeature: {
    reviews: number;
    pressDraft: number;
    pressWatch: number;
  };
}

interface StoredDayBucket {
  datePt: string;
  updatedAt: string;
  models: Record<string, StoredModelUsage>;
  recentEvents: AiUsageEvent[];
}

interface StoredQuotaConfig {
  tier: AiTierId;
  limits: Record<string, AiModelQuotaLimits>;
  updatedAt: string;
}

interface LiveGeminiModelInfo {
  id: string;
  displayName?: string;
  description?: string;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  thinking?: boolean;
}

interface CachedGeminiCatalog {
  checkedAt: string;
  models: Record<string, LiveGeminiModelInfo>;
  error?: string;
}

const ptDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const ptHourFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  hour: '2-digit',
  hourCycle: 'h23',
});

const frDayLabelFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  timeZone: 'UTC',
});

export function getPacificDateKey(date: Date = new Date()): string {
  return ptDateFormatter.format(date); // YYYY-MM-DD
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getNextPacificMidnightIso(now: Date = new Date()): string {
  const nextDatePt = shiftDateKey(getPacificDateKey(now), 1);
  const [y, m, d] = nextDatePt.split('-').map(Number);
  // Start with UTC-8 guess (PST = 08:00 UTC)
  let ts = Date.UTC(y, m - 1, d, 8, 0, 0);
  const hourAtGuess = Number(ptHourFormatter.format(new Date(ts)));
  if (hourAtGuess === 1) {
    // PDT (UTC-7): 08:00 UTC is 01:00 PT -> subtract 1h
    ts -= 3_600_000;
  } else if (hourAtGuess === 23) {
    ts += 3_600_000;
  }
  return new Date(ts).toISOString();
}

function formatDateKeyLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return frDayLabelFormatter.format(new Date(Date.UTC(y, m - 1, d)));
}

function usageDayKey(datePt: string): string {
  return `bp:ai:usage:day:${datePt}`;
}

function createEmptyStoredModelUsage(): StoredModelUsage {
  return {
    requests: 0,
    errors: 0,
    rateLimited: 0,
    promptTokens: 0,
    candidatesTokens: 0,
    thoughtsTokens: 0,
    totalTokens: 0,
    totalLatencyMs: 0,
    latencyCount: 0,
    lastUsedAt: null,
    lastStatus: null,
    lastError: null,
    lastRateLimitedAt: null,
    byFeature: {
      reviews: 0,
      pressDraft: 0,
      pressWatch: 0,
    },
  };
}

function createEmptyDayBucket(datePt: string): StoredDayBucket {
  return {
    datePt,
    updatedAt: new Date().toISOString(),
    models: {},
    recentEvents: [],
  };
}

export interface RecordAiUsageInput {
  model: string;
  requestedModel?: string;
  feature: AiFeatureSource;
  status: AiCallStatus;
  promptTokens?: number;
  candidatesTokens?: number;
  thoughtsTokens?: number;
  totalTokens?: number;
  latencyMs: number;
  error?: string;
}

export async function recordAiUsage(input: RecordAiUsageInput): Promise<void> {
  try {
    const now = new Date();
    const datePt = getPacificDateKey(now);
    const key = usageDayKey(datePt);
    const existing = await cacheGet<StoredDayBucket>(key);
    const bucket = existing.data ?? createEmptyDayBucket(datePt);

    const modelId = input.model || 'unknown';
    const current = bucket.models[modelId] ?? createEmptyStoredModelUsage();

    const promptTokens = Math.max(0, Math.round(input.promptTokens ?? 0));
    const candidatesTokens = Math.max(0, Math.round(input.candidatesTokens ?? 0));
    const thoughtsTokens = Math.max(0, Math.round(input.thoughtsTokens ?? 0));
    const totalTokens = Math.max(
      0,
      Math.round(input.totalTokens ?? promptTokens + candidatesTokens + thoughtsTokens)
    );
    const latencyMs = Math.max(0, Math.round(input.latencyMs));
    const isoNow = now.toISOString();

    if (input.status === 'ok') {
      current.requests += 1;
      current.totalLatencyMs += latencyMs;
      current.latencyCount += 1;
      if (input.feature === 'reviews') current.byFeature.reviews += 1;
      else if (input.feature === 'press-draft') current.byFeature.pressDraft += 1;
      else current.byFeature.pressWatch += 1;
    } else if (input.status === 'rate_limited') {
      current.rateLimited += 1;
      current.errors += 1;
      current.lastRateLimitedAt = isoNow;
      current.lastError = input.error?.slice(0, 220) ?? 'HTTP 429 — Quota atteint';
    } else {
      current.errors += 1;
      current.lastError = input.error?.slice(0, 220) ?? 'Erreur API';
    }

    current.promptTokens += promptTokens;
    current.candidatesTokens += candidatesTokens;
    current.thoughtsTokens += thoughtsTokens;
    current.totalTokens += totalTokens;
    current.lastUsedAt = isoNow;
    current.lastStatus = input.status;

    bucket.models[modelId] = current;
    bucket.updatedAt = isoNow;

    const event: AiUsageEvent = {
      id: crypto.randomBytes(6).toString('hex'),
      timestamp: isoNow,
      model: modelId,
      requestedModel: input.requestedModel ?? modelId,
      feature: input.feature,
      status: input.status,
      promptTokens,
      candidatesTokens,
      thoughtsTokens,
      totalTokens,
      latencyMs,
      ...(input.error ? { error: input.error.slice(0, 180) } : {}),
    };

    bucket.recentEvents = [event, ...(bucket.recentEvents ?? [])].slice(0, MAX_RECENT_EVENTS);

    await cacheSet(key, bucket, USAGE_DAY_TTL_SECONDS);
  } catch {
    // Telemetry must never break primary AI generation flows
  }
}

async function fetchLiveGeminiCatalog(forceRefresh = false): Promise<CachedGeminiCatalog | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  if (!forceRefresh) {
    const cached = await cacheGet<CachedGeminiCatalog>(CATALOG_CACHE_KEY);
    if (cached.data) return cached.data;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',
      {
        signal: controller.signal,
        headers: {
          'x-goog-api-key': apiKey,
        },
      }
    );

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      return {
        checkedAt: new Date().toISOString(),
        models: {},
        error: errBody.error?.message
          ? `HTTP ${res.status} — ${errBody.error.message}`
          : `HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        displayName?: string;
        description?: string;
        inputTokenLimit?: number;
        outputTokenLimit?: number;
        thinking?: boolean;
      }>;
    };

    const map: Record<string, LiveGeminiModelInfo> = {};
    for (const item of data.models ?? []) {
      const rawName = item.name ?? '';
      const id = rawName.startsWith('models/') ? rawName.slice('models/'.length) : rawName;
      if (!id) continue;
      map[id] = {
        id,
        displayName: item.displayName,
        description: item.description,
        inputTokenLimit: item.inputTokenLimit,
        outputTokenLimit: item.outputTokenLimit,
        thinking: item.thinking,
      };
    }

    const payload: CachedGeminiCatalog = {
      checkedAt: new Date().toISOString(),
      models: map,
    };
    await cacheSet(CATALOG_CACHE_KEY, payload, CATALOG_CACHE_TTL_SECONDS);
    return payload;
  } catch (err) {
    return {
      checkedAt: new Date().toISOString(),
      models: {},
      error: err instanceof Error ? err.message : 'Impossible de joindre l’API Gemini.',
    };
  } finally {
    clearTimeout(timer);
  }
}

function calcPct(used: number, limit: number): number | null {
  if (!limit || limit <= 0) return null;
  return Math.min(100, Math.round((used / limit) * 1000) / 10);
}

function sanitizeLimitValue(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.min(100_000_000, Math.round(value));
}

export async function saveAiQuotaConfig(payload: {
  tier?: AiTierId;
  limits?: Record<string, Partial<AiModelQuotaLimits>>;
  resetToDefaults?: boolean;
}): Promise<void> {
  const validTiers: AiTierId[] = ['free', 'tier1', 'tier2', 'tier3'];
  const existing = (await cacheGet<StoredQuotaConfig>(LIMITS_CACHE_KEY)).data;

  const tier: AiTierId =
    payload.tier && validTiers.includes(payload.tier)
      ? payload.tier
      : existing?.tier ?? 'free';

  if (payload.resetToDefaults) {
    await cacheSet<StoredQuotaConfig>(LIMITS_CACHE_KEY, {
      tier,
      limits: {},
      updatedAt: new Date().toISOString(),
    });
    return;
  }

  const nextLimits: Record<string, AiModelQuotaLimits> = { ...(existing?.limits ?? {}) };
  if (payload.limits) {
    for (const def of AI_MODEL_CATALOG) {
      const incoming = payload.limits[def.id];
      if (!incoming) continue;
      const base = nextLimits[def.id] ?? def.defaultLimits;
      const merged: AiModelQuotaLimits = {
        rpm: sanitizeLimitValue(incoming.rpm, base.rpm),
        tpm: sanitizeLimitValue(incoming.tpm, base.tpm),
        rpd: sanitizeLimitValue(incoming.rpd, base.rpd),
      };
      if (
        merged.rpm === def.defaultLimits.rpm &&
        merged.tpm === def.defaultLimits.tpm &&
        merged.rpd === def.defaultLimits.rpd
      ) {
        delete nextLimits[def.id];
      } else {
        nextLimits[def.id] = merged;
      }
    }
  }

  await cacheSet<StoredQuotaConfig>(LIMITS_CACHE_KEY, {
    tier,
    limits: nextLimits,
    updatedAt: new Date().toISOString(),
  });
}

export async function resetTodayAiUsage(): Promise<void> {
  const todayPt = getPacificDateKey();
  await cacheSet(usageDayKey(todayPt), createEmptyDayBucket(todayPt), USAGE_DAY_TTL_SECONDS);
}

export async function getAiQuotasSnapshot(forceRefreshCatalog = false): Promise<AiQuotasResponse> {
  const now = new Date();
  const todayPt = getPacificDateKey(now);
  const nextResetAt = getNextPacificMidnightIso(now);

  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const perplexityConfigured = Boolean(process.env.PERPLEXITY_API_KEY?.trim());
  const redisConfigured = isRedisConfigured();
  const configuredServerModel = process.env.GEMINI_MODEL?.trim() || null;

  const defaultFallbackOrder = configuredServerModel
    ? [
        configuredServerModel,
        ...DEFAULT_GEMINI_FALLBACK_MODELS.filter((m) => m !== configuredServerModel),
      ]
    : [...DEFAULT_GEMINI_FALLBACK_MODELS];

  // Fetch 7 days of buckets, saved limits, and live model catalog in parallel
  const dateKeys = Array.from({ length: 7 }, (_, idx) => shiftDateKey(todayPt, -(6 - idx)));

  const [dayResults, configResult, catalog] = await Promise.all([
    Promise.all(dateKeys.map((dk) => cacheGet<StoredDayBucket>(usageDayKey(dk)))),
    cacheGet<StoredQuotaConfig>(LIMITS_CACHE_KEY),
    fetchLiveGeminiCatalog(forceRefreshCatalog),
  ]);

  const savedConfig = configResult.data;
  const tier: AiTierId = savedConfig?.tier ?? 'free';
  const customLimitsMap = savedConfig?.limits ?? {};

  const todayBucket = dayResults[dayResults.length - 1]?.data ?? createEmptyDayBucket(todayPt);
  const recentEvents = todayBucket.recentEvents ?? [];

  // Rolling 60-second window (live RPM & TPM)
  const minuteCutoffMs = now.getTime() - MINUTE_WINDOW_MS;
  const liveWindowByModel: Record<string, { rpm: number; tpm: number }> = {};
  let totalLiveRpm = 0;
  let totalLiveTpm = 0;

  for (const ev of recentEvents) {
    const ts = new Date(ev.timestamp).getTime();
    if (Number.isNaN(ts) || ts < minuteCutoffMs) continue;
    const entry = liveWindowByModel[ev.model] ?? { rpm: 0, tpm: 0 };
    entry.rpm += 1;
    entry.tpm += ev.promptTokens;
    liveWindowByModel[ev.model] = entry;
    totalLiveRpm += 1;
    totalLiveTpm += ev.promptTokens;
  }

  // Build model cards: all Gemini models + Perplexity only if configured or used today
  const visibleCatalog = AI_MODEL_CATALOG.filter((def) => {
    if (def.provider === 'perplexity') {
      const used = todayBucket.models[def.id];
      return perplexityConfigured || Boolean(used && (used.requests > 0 || used.errors > 0));
    }
    return true;
  });

  // Also surface custom GEMINI_MODEL if configured to something outside the standard list
  const extraModelIds = new Set<string>();
  if (
    configuredServerModel &&
    !visibleCatalog.some((m) => m.id === configuredServerModel)
  ) {
    extraModelIds.add(configuredServerModel);
  }
  for (const modelId of Object.keys(todayBucket.models)) {
    if (!visibleCatalog.some((m) => m.id === modelId)) {
      extraModelIds.add(modelId);
    }
  }

  const allDefs: ModelDefinition[] = [
    ...visibleCatalog,
    ...Array.from(extraModelIds).map((id): ModelDefinition => ({
      id,
      provider: id.startsWith('perplexity/') ? 'perplexity' : 'gemini',
      tierRequirement: 'free',
      label: id,
      shortLabel: id,
      role: 'Personnalisé',
      hint: 'Modèle configuré via variable serveur ou historique récent',
      isAlias: id.endsWith('-latest'),
      thinkingEnabled: false,
      defaultLimits: { rpm: 10, tpm: 250_000, rpd: 100 },
      fallbackInputLimit: 1_048_576,
      fallbackOutputLimit: 65_536,
    })),
  ];

  const catalogReady = Boolean(catalog && !catalog.error && Object.keys(catalog.models).length > 0);

  const models: AiModelQuotaCardData[] = allDefs.map((def) => {
    const stored = todayBucket.models[def.id];
    const custom = customLimitsMap[def.id];
    const limits = custom ?? def.defaultLimits;
    const liveMeta = def.provider === 'gemini' ? catalog?.models[def.id] : undefined;

    const liveAvailable =
      def.provider === 'perplexity'
        ? perplexityConfigured
        : !geminiConfigured
          ? false
          : catalogReady
            ? Boolean(liveMeta)
            : null;

    const usedToday: AiModelDailyUsage = {
      requests: stored?.requests ?? 0,
      errors: stored?.errors ?? 0,
      rateLimited: stored?.rateLimited ?? 0,
      promptTokens: stored?.promptTokens ?? 0,
      candidatesTokens: stored?.candidatesTokens ?? 0,
      thoughtsTokens: stored?.thoughtsTokens ?? 0,
      totalTokens: stored?.totalTokens ?? 0,
      avgLatencyMs:
        stored && stored.latencyCount > 0
          ? Math.round(stored.totalLatencyMs / stored.latencyCount)
          : null,
      lastUsedAt: stored?.lastUsedAt ?? null,
      lastStatus: stored?.lastStatus ?? null,
      lastError: stored?.lastError ?? null,
      lastRateLimitedAt: stored?.lastRateLimitedAt ?? null,
      byFeature: {
        reviews: stored?.byFeature?.reviews ?? 0,
        pressDraft: stored?.byFeature?.pressDraft ?? 0,
        pressWatch: stored?.byFeature?.pressWatch ?? 0,
      },
    };

    const liveWindow = liveWindowByModel[def.id] ?? { rpm: 0, tpm: 0 };
    const rpdPct = calcPct(usedToday.requests, limits.rpd);
    const rpmPct = calcPct(liveWindow.rpm, limits.rpm);
    const tpmPct = calcPct(liveWindow.tpm, limits.tpm);

    // Recent 429 within last 15 min or >= 90% RPD => critical
    const recentRateLimit =
      usedToday.lastRateLimitedAt !== null &&
      now.getTime() - new Date(usedToday.lastRateLimitedAt).getTime() < 15 * 60_000;

    let status: AiModelQuotaCardData['status'] = 'ok';
    if (liveAvailable === false) {
      status = 'unavailable';
    } else if (
      recentRateLimit ||
      (rpdPct !== null && rpdPct >= 90) ||
      (rpmPct !== null && rpmPct >= 90)
    ) {
      status = 'critical';
    } else if (
      usedToday.rateLimited > 0 ||
      (rpdPct !== null && rpdPct >= 70) ||
      (rpmPct !== null && rpmPct >= 70) ||
      (tpmPct !== null && tpmPct >= 70)
    ) {
      status = 'warning';
    }

    return {
      id: def.id,
      provider: def.provider,
      tierRequirement: def.tierRequirement,
      label: def.label,
      shortLabel: def.shortLabel,
      role: def.role,
      hint: def.hint,
      isAlias: def.isAlias,
      thinkingEnabled: liveMeta?.thinking ?? def.thinkingEnabled,
      isDefaultFallback: defaultFallbackOrder[0] === def.id,
      liveAvailable,
      liveDisplayName: liveMeta?.displayName,
      liveDescription: liveMeta?.description,
      inputTokenLimit: liveMeta?.inputTokenLimit ?? def.fallbackInputLimit,
      outputTokenLimit: liveMeta?.outputTokenLimit ?? def.fallbackOutputLimit,
      limits,
      defaultLimits: def.defaultLimits,
      isCustomLimits: Boolean(custom),
      usedToday,
      liveWindow,
      status,
      rpdPct,
      rpmPct,
      tpmPct,
    };
  });

  // Totals today
  const totalsToday = models.reduce(
    (acc, m) => {
      acc.requests += m.usedToday.requests;
      acc.errors += m.usedToday.errors;
      acc.rateLimited += m.usedToday.rateLimited;
      acc.promptTokens += m.usedToday.promptTokens;
      acc.candidatesTokens += m.usedToday.candidatesTokens;
      acc.thoughtsTokens += m.usedToday.thoughtsTokens;
      acc.totalTokens += m.usedToday.totalTokens;
      acc.byFeature.reviews += m.usedToday.byFeature.reviews;
      acc.byFeature.pressDraft += m.usedToday.byFeature.pressDraft;
      acc.byFeature.pressWatch += m.usedToday.byFeature.pressWatch;
      return acc;
    },
    {
      requests: 0,
      errors: 0,
      rateLimited: 0,
      promptTokens: 0,
      candidatesTokens: 0,
      thoughtsTokens: 0,
      totalTokens: 0,
      liveRpm: totalLiveRpm,
      liveTpm: totalLiveTpm,
      byFeature: {
        reviews: 0,
        pressDraft: 0,
        pressWatch: 0,
      },
    }
  );

  // 7-day history
  const history7d: AiDailyHistoryPoint[] = dateKeys.map((datePt, idx) => {
    const bucket = dayResults[idx]?.data;
    const byModel: Record<string, number> = {};
    let requests = 0;
    let errors = 0;
    let rateLimited = 0;
    let totalTokens = 0;

    if (bucket?.models) {
      for (const [modelId, usage] of Object.entries(bucket.models)) {
        requests += usage.requests ?? 0;
        errors += usage.errors ?? 0;
        rateLimited += usage.rateLimited ?? 0;
        totalTokens += usage.totalTokens ?? 0;
        if (usage.requests > 0) {
          byModel[modelId] = usage.requests;
        }
      }
    }

    return {
      datePt,
      label: formatDateKeyLabel(datePt),
      requests,
      errors,
      rateLimited,
      totalTokens,
      byModel,
    };
  });

  return {
    checkedAt: now.toISOString(),
    quotaDatePt: todayPt,
    nextResetAt,
    geminiConfigured,
    perplexityConfigured,
    redisConfigured,
    configuredServerModel,
    defaultFallbackOrder,
    tier,
    catalogCheckedAt: catalog?.checkedAt ?? null,
    catalogError: catalog?.error,
    totalsToday,
    models,
    history7d,
    recentEvents: recentEvents.slice(0, 15),
  };
}
