import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  Brain,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  ExternalLink,
  Gauge,
  HelpCircle,
  LayoutGrid,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { AiModelSelect } from '../ui/AiModelSelect';
import { getGeminiModelLabel, useCardAiModel } from '../../lib/aiModels';
import { formatNumber, formatRelativeDate, formatShortTime } from '../../lib/format';
import type {
  AiFeatureSource,
  AiModelQuotaCardData,
  AiModelQuotaLimits,
  AiQuotasResponse,
  AiTierId,
} from '../../lib/types';

interface AiQuotasTabProps {
  data?: AiQuotasResponse;
  isLoading: boolean;
  isRefreshingCatalog: boolean;
  onRefreshCatalog: () => void;
  onSaveConfig: (payload: {
    tier?: AiTierId;
    limits?: Record<string, Partial<AiModelQuotaLimits>>;
    resetToDefaults?: boolean;
  }) => Promise<void>;
  isSavingConfig: boolean;
  onResetToday: () => Promise<void>;
  isResettingToday: boolean;
  theme: 'light' | 'dark';
}

const AI_STUDIO_RATE_LIMITS_URL =
  'https://aistudio.google.com/rate-limit?timeRange=last-28-days';

const TIER_LABELS: Record<AiTierId, string> = {
  free: 'Free Tier (Gratuit)',
  tier1: 'Tier 1 (Facturation activée)',
  tier2: 'Tier 2',
  tier3: 'Tier 3',
};

const FEATURE_LABELS: Record<AiFeatureSource, string> = {
  reviews: 'Avis Google',
  'press-draft': 'Posts Presse',
  'press-watch': 'Veille Presse',
};

function formatCompactTokens(tokens: number | null): string {
  if (tokens === null || tokens === undefined) return '—';
  if (tokens >= 1_000_000) {
    const val = tokens / 1_000_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace('.', ',')} M`;
  }
  if (tokens >= 1_000) {
    const val = tokens / 1_000;
    return `${val >= 100 || val % 1 === 0 ? Math.round(val) : val.toFixed(1).replace('.', ',')} k`;
  }
  return formatNumber(tokens);
}

function formatLatency(ms: number | null): string {
  if (ms === null) return '—';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
}

function formatResetCountdown(nextResetIso: string, nowMs: number): string {
  const targetMs = new Date(nextResetIso).getTime();
  if (Number.isNaN(targetMs)) return '—';
  const diffMs = Math.max(0, targetMs - nowMs);
  const totalMin = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours <= 0) return `Dans ${mins} min`;
  return `Dans ${hours}h ${String(mins).padStart(2, '0')}m`;
}

function formatResetTimeInZone(nextResetIso: string, timeZone: string): string {
  const date = new Date(nextResetIso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(date);
}

function getFillColor(pct: number | null, forceCritical = false): string {
  if (forceCritical || (pct !== null && pct >= 90)) return '#e11d48'; // rose-600
  if (pct !== null && pct >= 70) return '#d97706'; // amber-600
  return '#10b981'; // emerald-500
}

function QuotaMeter({
  label,
  used,
  limit,
  unit,
  pct,
  forceCritical = false,
  compactNumbers = false,
}: {
  label: string;
  used: number;
  limit: number;
  unit: string;
  pct: number | null;
  forceCritical?: boolean;
  compactNumbers?: boolean;
}) {
  const meterId = useId();
  const unlimited = limit <= 0;
  const fill = getFillColor(pct, forceCritical);
  const remaining = Math.max(0, limit - used);
  const formattedUsed = compactNumbers ? formatCompactTokens(used) : formatNumber(used);
  const formattedLimit = compactNumbers ? formatCompactTokens(limit) : formatNumber(limit);
  const formattedRemaining = compactNumbers
    ? formatCompactTokens(remaining)
    : formatNumber(remaining);

  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <label
          htmlFor={meterId}
          className="font-semibold text-slate-700 dark:text-slate-200"
        >
          {label}
        </label>
        {unlimited ? (
          <span className="tabular-nums font-medium text-slate-500 dark:text-slate-400">
            {formattedUsed} {unit} · Non plafonné
          </span>
        ) : (
          <span className="tabular-nums font-semibold text-navy dark:text-slate-100">
            {formattedUsed} / {formattedLimit} {unit}
            <span className="ml-1.5 font-medium text-slate-500 dark:text-slate-400">
              ({pct ?? 0}%)
            </span>
          </span>
        )}
      </div>

      {!unlimited && (
        <>
          <progress
            id={meterId}
            value={Math.min(used, limit)}
            max={limit}
            className="bp-quota-progress"
            style={{ '--quota-fill': fill } as CSSProperties}
          />
          <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              {remaining > 0 ? `Reste ${formattedRemaining} ${unit}` : 'Plafond atteint'}
            </span>
            {forceCritical && (
              <span className="font-semibold text-rose-600 dark:text-rose-400">
                429 détecté
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function StatusBadge({ model }: { model: AiModelQuotaCardData }) {
  if (model.status === 'unavailable') {
    return <Badge variant="neutral">Indisponible</Badge>;
  }
  if (model.status === 'critical') {
    return <Badge variant="rose">Quota saturé</Badge>;
  }
  if (model.status === 'warning') {
    return <Badge variant="amber">À surveiller</Badge>;
  }
  return <Badge variant="emerald">Disponible</Badge>;
}

export function AiQuotasTab({
  data,
  isLoading,
  isRefreshingCatalog,
  onRefreshCatalog,
  onSaveConfig,
  isSavingConfig,
  onResetToday,
  isResettingToday,
  theme,
}: AiQuotasTabProps) {
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [tierFilter, setTierFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [editing, setEditing] = useState(false);
  const [draftTier, setDraftTier] = useState<AiTierId>('free');
  const [draftLimits, setDraftLimits] = useState<Record<string, AiModelQuotaLimits>>({});
  const [confirmReset, setConfirmReset] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const tableCaptionId = useId();

  // Synchronized model selectors for the two interactive cards
  const { model: reviewsModel, setModel: setReviewsModel } = useCardAiModel(
    'bp_ai_model_reviews'
  );
  const { model: pressModel, setModel: setPressModel } = useCardAiModel('bp_ai_model_press');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!saveNotice) return;
    const id = window.setTimeout(() => setSaveNotice(null), 3500);
    return () => window.clearTimeout(id);
  }, [saveNotice]);

  const startEditing = () => {
    if (!data) return;
    setDraftTier(data.tier);
    const next: Record<string, AiModelQuotaLimits> = {};
    for (const m of data.models) {
      next[m.id] = { ...m.limits };
    }
    setDraftLimits(next);
    setEditing(true);
  };

  const handleLimitChange = (
    modelId: string,
    field: keyof AiModelQuotaLimits,
    raw: string
  ) => {
    const parsed = raw === '' ? 0 : Math.max(0, Math.floor(Number(raw) || 0));
    setDraftLimits((prev) => ({
      ...prev,
      [modelId]: {
        ...(prev[modelId] ?? { rpm: 10, tpm: 250_000, rpd: 100 }),
        [field]: parsed,
      },
    }));
  };

  const handleSaveCalibration = async () => {
    await onSaveConfig({
      tier: draftTier,
      limits: draftLimits,
    });
    setEditing(false);
    setSaveNotice('Plafonds sauvegardés.');
  };

  const handleRestoreDefaults = async () => {
    await onSaveConfig({
      tier: 'free',
      resetToDefaults: true,
    });
    setEditing(false);
    setSaveNotice('Valeurs Free Tier par défaut rétablies.');
  };

  const handleConfirmResetToday = async () => {
    await onResetToday();
    setConfirmReset(false);
    setSaveNotice('Compteurs locaux du jour remis à zéro.');
  };

  const isDark = theme === 'dark';
  const gridColor = isDark ? '#253652' : '#E2DACB';
  const tickColor = isDark ? '#CBD5E1' : '#475569';
  const barOkColor = isDark ? '#DEC58C' : '#162E52';
  const barErrColor = '#E11D48';

  const hasCustomLimits = useMemo(
    () => Boolean(data?.models.some((m) => m.isCustomLimits)),
    [data]
  );

  const freeCount = useMemo(
    () => data?.models.filter((m) => m.tierRequirement === 'free').length ?? 0,
    [data]
  );

  const paidCount = useMemo(
    () => data?.models.filter((m) => m.tierRequirement === 'paid').length ?? 0,
    [data]
  );

  const filteredModels = useMemo(() => {
    if (!data) return [];
    if (tierFilter === 'all') return data.models;
    return data.models.filter((m) => m.tierRequirement === tierFilter);
  }, [data, tierFilter]);

  const recommendedModel = useMemo(() => {
    if (!data) return null;
    const candidates = data.models.filter(
      (m) =>
        m.provider === 'gemini' &&
        m.status !== 'unavailable' &&
        m.status !== 'critical' &&
        (data.tier !== 'free' || m.tierRequirement === 'free')
    );
    if (candidates.length === 0) return null;
    // Prefer highest remaining RPD headroom
    return [...candidates].sort((a, b) => {
      const remA = a.limits.rpd > 0 ? a.limits.rpd - a.usedToday.requests : 0;
      const remB = b.limits.rpd > 0 ? b.limits.rpd - b.usedToday.requests : 0;
      return remB - remA;
    })[0];
  }, [data]);

  if (isLoading || !data) {
    return (
      <div className="space-y-5">
        <Card title="Quotas & Utilisation des Modèles IA" icon={<Gauge className="h-4 w-4" />}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        </Card>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-64 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const resetCountdown = formatResetCountdown(data.nextResetAt, nowMs);
  const resetTimeCannes = formatResetTimeInZone(data.nextResetAt, 'Europe/Paris');
  const resetTimeNaples = formatResetTimeInZone(data.nextResetAt, 'America/New_York');

  return (
    <div className="space-y-5">
      {/* 1. Executive Summary Card */}
      <Card
        title="Quotas & Utilisation des Modèles IA"
        subtitle={`Cycle quotidien Google AI Studio : ${data.quotaDatePt} (Pacific Time) · ${TIER_LABELS[data.tier]}`}
        icon={<Gauge className="h-4 w-4" />}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefreshCatalog}
              disabled={isRefreshingCatalog}
              title="Re-vérifier les modèles accessibles via l'API Google Gemini"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-3 py-1.5 text-xs font-semibold text-navy transition hover:border-champagne hover:bg-ivory-surface disabled:opacity-60 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:hover:border-champagne/60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshingCatalog ? 'animate-spin' : ''}`}
              />
              <span>Vérifier l&apos;API</span>
            </button>

            <button
              type="button"
              onClick={() => (editing ? setEditing(false) : startEditing())}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                editing
                  ? 'border-navy bg-navy text-white dark:border-champagne dark:bg-champagne dark:text-midnight-canvas'
                  : 'border-sand bg-white text-navy hover:border-champagne hover:bg-ivory-surface dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:hover:border-champagne/60'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{editing ? 'Fermer calibrage' : 'Calibrer les plafonds'}</span>
            </button>

            <a
              href={AI_STUDIO_RATE_LIMITS_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-navy-light dark:bg-champagne dark:text-midnight-canvas dark:hover:bg-champagne-light"
            >
              <span>AI Studio (officiel)</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Status bar */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant={data.geminiConfigured ? 'emerald' : 'rose'}>
              {data.geminiConfigured ? 'Clé GEMINI_API_KEY active' : 'GEMINI_API_KEY manquante'}
            </Badge>
            <Badge variant={data.redisConfigured ? 'emerald' : 'amber'}>
              <Database className="h-3 w-3" />
              {data.redisConfigured
                ? 'Suivi persistant (Upstash Redis)'
                : 'Suivi mémoire volatile (sans Redis)'}
            </Badge>
            <Badge variant={hasCustomLimits ? 'champagne' : 'neutral'}>
              {hasCustomLimits ? 'Plafonds calibrés' : 'Plafonds de référence Free Tier'}
            </Badge>
            {data.perplexityConfigured && (
              <Badge variant="navy">Secours Perplexity actif</Badge>
            )}
            {saveNotice && (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                <CheckCircle2 className="h-3 w-3" />
                {saveNotice}
              </span>
            )}
          </div>

          {!data.geminiConfigured && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-700/70 dark:bg-rose-950/60 dark:text-rose-200">
              <strong>Clé API manquante :</strong> ajoutez{' '}
              <code className="font-mono font-semibold">GEMINI_API_KEY</code> dans les
              variables d&apos;environnement Vercel pour activer la génération IA et vérifier le
              catalogue Google en direct.
            </div>
          )}

          {data.catalogError && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200">
              <strong>Vérification catalogue Google :</strong> {data.catalogError}
            </div>
          )}

          {/* 4 KPI Tiles */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-sand bg-ivory-surface/75 p-3.5 dark:border-midnight-border dark:bg-midnight-elevated/70">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <span>Requêtes aujourd&apos;hui (RPD)</span>
                <Sparkles className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="tabular-nums text-2xl font-bold text-navy dark:text-white">
                  {formatNumber(data.totalsToday.requests)}
                </span>
                {data.totalsToday.rateLimited > 0 && (
                  <Badge variant="rose">{data.totalsToday.rateLimited} × 429</Badge>
                )}
              </div>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                {data.totalsToday.byFeature.reviews} avis ·{' '}
                {data.totalsToday.byFeature.pressDraft} posts ·{' '}
                {data.totalsToday.byFeature.pressWatch} veille
              </p>
            </div>

            <div className="rounded-xl border border-sand bg-ivory-surface/75 p-3.5 dark:border-midnight-border dark:bg-midnight-elevated/70">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <span>Tokens consommés (jour)</span>
                <Cpu className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="tabular-nums text-2xl font-bold text-navy dark:text-white">
                  {formatCompactTokens(data.totalsToday.totalTokens)}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">tokens</span>
              </div>
              <p className="mt-1 tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                Entrée {formatCompactTokens(data.totalsToday.promptTokens)} · Sortie{' '}
                {formatCompactTokens(data.totalsToday.candidatesTokens)}
                {data.totalsToday.thoughtsTokens > 0
                  ? ` · Réfl. ${formatCompactTokens(data.totalsToday.thoughtsTokens)}`
                  : ''}
              </p>
            </div>

            <div className="rounded-xl border border-sand bg-ivory-surface/75 p-3.5 dark:border-midnight-border dark:bg-midnight-elevated/70">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <span>Débit temps réel (60 s)</span>
                <Zap className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="tabular-nums text-2xl font-bold text-navy dark:text-white">
                  {formatNumber(data.totalsToday.liveRpm)}
                </span>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  req/min
                </span>
              </div>
              <p className="mt-1 tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                TPM entrée : {formatCompactTokens(data.totalsToday.liveTpm)} tok/min
              </p>
            </div>

            <div className="rounded-xl border border-sand bg-ivory-surface/75 p-3.5 dark:border-midnight-border dark:bg-midnight-elevated/70">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <span>Reset quotas RPD (00h00 PT)</span>
                <Clock className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" />
              </div>
              <div className="mt-1.5">
                <span className="tabular-nums text-xl font-bold text-navy dark:text-white">
                  {resetCountdown}
                </span>
              </div>
              <p className="mt-1 tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                Cannes {resetTimeCannes} · Naples {resetTimeNaples}
              </p>
            </div>
          </div>

          {/* Quick model assignment strip */}
          <div className="rounded-xl border border-sand bg-ivory/65 p-3.5 dark:border-midnight-border dark:bg-midnight-canvas/60">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-navy dark:text-white">
                Modèles actuellement assignés dans le Command Center
              </span>
              {recommendedModel && (
                <span className="text-[11px] text-slate-600 dark:text-slate-300">
                  Plus grande marge restante :{' '}
                  <strong className="text-navy dark:text-champagne-light">
                    {recommendedModel.shortLabel}
                  </strong>
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="flex flex-col gap-1.5 rounded-xl border border-sand bg-white p-3 dark:border-midnight-border dark:bg-midnight-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Avis Google (GBP)
                  </span>
                  <span className="tabular-nums text-[11px] font-semibold text-navy dark:text-champagne-light">
                    {data.totalsToday.byFeature.reviews} auj.
                  </span>
                </div>
                <AiModelSelect
                  value={reviewsModel}
                  onChange={setReviewsModel}
                  name="quota-tab-reviews-model"
                  label="Avis"
                  compact
                />
              </div>

              <div className="flex flex-col gap-1.5 rounded-xl border border-sand bg-white p-3 dark:border-midnight-border dark:bg-midnight-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Posts &amp; Newsletter Presse
                  </span>
                  <span className="tabular-nums text-[11px] font-semibold text-navy dark:text-champagne-light">
                    {data.totalsToday.byFeature.pressDraft} auj.
                  </span>
                </div>
                <AiModelSelect
                  value={pressModel}
                  onChange={setPressModel}
                  name="quota-tab-press-model"
                  label="Posts"
                  compact
                />
              </div>

              <div className="flex flex-col justify-between gap-1.5 rounded-xl border border-sand bg-white p-3 dark:border-midnight-border dark:bg-midnight-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Veille Presse (Cron 08:45)
                  </span>
                  <span className="tabular-nums text-[11px] font-semibold text-navy dark:text-champagne-light">
                    {data.totalsToday.byFeature.pressWatch} auj.
                  </span>
                </div>
                <p className="text-xs font-semibold text-navy dark:text-slate-100">
                  {data.configuredServerModel
                    ? getGeminiModelLabel(data.configuredServerModel)
                    : `Auto (${getGeminiModelLabel(data.defaultFallbackOrder[0])})`}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Défini côté serveur (<code className="font-mono">GEMINI_MODEL</code>)
                </p>
              </div>
            </div>
          </div>

          {/* Inline Calibration Banner when editing */}
          {editing && (
            <div className="rounded-xl border border-champagne bg-champagne-soft/65 p-3.5 dark:border-champagne/50 dark:bg-midnight-elevated">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-navy dark:text-white">
                    Mode calibrage des plafonds (selon votre console Google AI Studio)
                  </p>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300">
                    Google personnalise les limites RPD / RPM / TPM par projet. Copiez vos
                    plafonds exacts depuis AI Studio ci-dessous (0 = non plafonné).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy dark:text-slate-200">
                    <span>Palier :</span>
                    <select
                      value={draftTier}
                      onChange={(e) => setDraftTier(e.target.value as AiTierId)}
                      className="rounded-lg border border-sand bg-white px-2 py-1 text-xs font-semibold text-navy dark:border-midnight-border-strong dark:bg-midnight-card dark:text-white"
                    >
                      <option value="free">Free Tier</option>
                      <option value="tier1">Tier 1</option>
                      <option value="tier2">Tier 2</option>
                      <option value="tier3">Tier 3</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleRestoreDefaults()}
                    disabled={isSavingConfig}
                    className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-ivory-surface disabled:opacity-50 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Défauts Free Tier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    disabled={isSavingConfig}
                    className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-ivory-surface dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Annuler</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveCalibration()}
                    disabled={isSavingConfig}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-navy-light disabled:opacity-50 dark:bg-champagne dark:text-midnight-canvas dark:hover:bg-champagne-light"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{isSavingConfig ? 'Enregistrement…' : 'Enregistrer'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* 2. Per-Model Quota Cards or Comparative Table */}
      <Card
        title="Détail des quotas par modèle"
        subtitle={
          data.catalogCheckedAt
            ? `Catalogue API vérifié ${formatRelativeDate(data.catalogCheckedAt)} · ${data.models.length} modèles suivis`
            : `${data.models.length} modèles configurés dans le tableau de bord`
        }
        icon={<Brain className="h-4 w-4" />}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-sand bg-ivory p-0.5 text-[11px] dark:border-midnight-border-strong dark:bg-midnight-elevated">
              {(
                [
                  { id: 'all', label: `Tous (${data.models.length})` },
                  { id: 'free', label: `Free Tier (${freeCount})` },
                  { id: 'paid', label: `Paid Tier (${paidCount})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTierFilter(opt.id)}
                  className={`rounded-md px-2.5 py-1 font-semibold transition ${
                    tierFilter === opt.id
                      ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                      : 'text-slate-700 hover:text-navy dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg border border-sand bg-ivory p-0.5 text-[11px] dark:border-midnight-border-strong dark:bg-midnight-elevated">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold transition ${
                  viewMode === 'cards'
                    ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                    : 'text-slate-700 hover:text-navy dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="h-3 w-3" />
                Cartes
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold transition ${
                  viewMode === 'table'
                    ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                    : 'text-slate-700 hover:text-navy dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Table2 className="h-3 w-3" />
                Tableau
              </button>
            </div>
          </div>
        }
      >
        {viewMode === 'cards' ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredModels.map((m) => {
              const editValues = draftLimits[m.id] ?? m.limits;
              const isSelectedReviews = reviewsModel === m.id;
              const isSelectedPress = pressModel === m.id;
              const recent429 = m.usedToday.rateLimited > 0;

              return (
                <article
                  key={m.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    m.status === 'critical'
                      ? 'border-rose-300 bg-rose-50/40 dark:border-rose-800/70 dark:bg-rose-950/20'
                      : m.status === 'warning'
                        ? 'border-amber-300 bg-amber-50/35 dark:border-amber-800/70 dark:bg-amber-950/20'
                        : 'border-sand bg-ivory-surface/55 dark:border-midnight-border dark:bg-midnight-elevated/55'
                  }`}
                >
                  <div className="space-y-3.5">
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-bold text-navy dark:text-white">
                            {m.shortLabel}
                          </h3>
                          <Badge
                            variant={
                              m.tierRequirement === 'paid'
                                ? 'amber'
                                : m.isAlias
                                  ? 'champagne'
                                  : 'navy'
                            }
                          >
                            {m.role}
                          </Badge>
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {m.id}
                        </p>
                      </div>
                      <StatusBadge model={m} />
                    </div>

                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {m.hint}
                    </p>

                    {/* Active assignment pills */}
                    {(isSelectedReviews || isSelectedPress || m.isDefaultFallback) && (
                      <div className="flex flex-wrap gap-1.5">
                        {isSelectedReviews && (
                          <span className="rounded-md border border-navy/20 bg-navy/5 px-2 py-0.5 text-[10px] font-semibold text-navy dark:border-champagne/30 dark:bg-champagne/10 dark:text-champagne-light">
                            Actif · Avis Google
                          </span>
                        )}
                        {isSelectedPress && (
                          <span className="rounded-md border border-navy/20 bg-navy/5 px-2 py-0.5 text-[10px] font-semibold text-navy dark:border-champagne/30 dark:bg-champagne/10 dark:text-champagne-light">
                            Actif · Posts Presse
                          </span>
                        )}
                        {m.isDefaultFallback && (
                          <span className="rounded-md border border-champagne/40 bg-champagne-soft px-2 py-0.5 text-[10px] font-semibold text-champagne-dark dark:bg-champagne/15 dark:text-champagne-light">
                            Défaut Auto / Veille
                          </span>
                        )}
                      </div>
                    )}

                    {/* Quota gauges or inline calibration inputs */}
                    {editing ? (
                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-sand bg-white p-2.5 dark:border-midnight-border dark:bg-midnight-card">
                        <label className="space-y-1 text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">
                          <span>RPD / jour</span>
                          <input
                            type="number"
                            min={0}
                            value={editValues.rpd}
                            onChange={(e) => handleLimitChange(m.id, 'rpd', e.target.value)}
                            className="w-full rounded-lg border border-sand bg-ivory-surface px-2 py-1 text-xs font-semibold tabular-nums text-navy focus:border-navy focus:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-white"
                          />
                        </label>
                        <label className="space-y-1 text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">
                          <span>RPM / min</span>
                          <input
                            type="number"
                            min={0}
                            value={editValues.rpm}
                            onChange={(e) => handleLimitChange(m.id, 'rpm', e.target.value)}
                            className="w-full rounded-lg border border-sand bg-ivory-surface px-2 py-1 text-xs font-semibold tabular-nums text-navy focus:border-navy focus:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-white"
                          />
                        </label>
                        <label className="space-y-1 text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">
                          <span>TPM / min</span>
                          <input
                            type="number"
                            min={0}
                            step={10000}
                            value={editValues.tpm}
                            onChange={(e) => handleLimitChange(m.id, 'tpm', e.target.value)}
                            className="w-full rounded-lg border border-sand bg-ivory-surface px-2 py-1 text-xs font-semibold tabular-nums text-navy focus:border-navy focus:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-white"
                          />
                        </label>
                      </div>
                    ) : (
                      <div className="space-y-2.5 rounded-xl border border-sand-subtle bg-white p-3 dark:border-midnight-border dark:bg-midnight-card">
                        <QuotaMeter
                          label="Quota journalier (RPD)"
                          used={m.usedToday.requests}
                          limit={m.limits.rpd}
                          unit="req"
                          pct={m.rpdPct}
                          forceCritical={recent429}
                        />
                        <QuotaMeter
                          label="Cadence minute (RPM)"
                          used={m.liveWindow.rpm}
                          limit={m.limits.rpm}
                          unit="req/m"
                          pct={m.rpmPct}
                        />
                        <QuotaMeter
                          label="Tokens / minute (TPM)"
                          used={m.liveWindow.tpm}
                          limit={m.limits.tpm}
                          unit="tok/m"
                          pct={m.tpmPct}
                          compactNumbers
                        />
                      </div>
                    )}

                    {/* Error / 429 inline alert */}
                    {m.usedToday.lastError && (
                      <div className="flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="line-clamp-2">{m.usedToday.lastError}</span>
                      </div>
                    )}
                  </div>

                  {/* Card Footer specs */}
                  <div className="mt-3.5 border-t border-sand-subtle pt-3 text-[11px] text-slate-600 dark:border-midnight-border dark:text-slate-300">
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Contexte :</span>{' '}
                        <strong className="tabular-nums text-navy dark:text-slate-100">
                          {formatCompactTokens(m.inputTokenLimit)} in ·{' '}
                          {formatCompactTokens(m.outputTokenLimit)} out
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Mode :</span>{' '}
                        <strong className="text-navy dark:text-slate-100">
                          {m.thinkingEnabled ? 'Thinking LOW' : 'Standard'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Tokens jour :</span>{' '}
                        <strong className="tabular-nums text-navy dark:text-slate-100">
                          {formatCompactTokens(m.usedToday.totalTokens)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Latence moy. :</span>{' '}
                        <strong className="tabular-nums text-navy dark:text-slate-100">
                          {formatLatency(m.usedToday.avgLatencyMs)}
                        </strong>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                      <span>
                        {m.usedToday.lastUsedAt
                          ? `Dernier appel : ${formatRelativeDate(m.usedToday.lastUsedAt)}`
                          : 'Aucun appel aujourd’hui'}
                      </span>
                      <span className="tabular-nums">
                        {m.isCustomLimits ? 'Calibré' : 'Réf. Free Tier'}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={tableCaptionId}
            className="bp-quota-table-wrap rounded-xl border border-sand dark:border-midnight-border"
          >
            <table className="w-full min-w-[780px] border-separate border-spacing-0 text-left text-xs">
              <caption id={tableCaptionId} className="sr-only">
                Tableau comparatif des quotas et utilisations par modèle IA
              </caption>
              <thead className="sticky top-0 z-10 bg-ivory-surface text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:bg-midnight-elevated dark:text-slate-300">
                <tr>
                  <th className="border-b border-sand px-3.5 py-2.5 dark:border-midnight-border">
                    Modèle
                  </th>
                  <th className="border-b border-sand px-3 py-2.5 dark:border-midnight-border">
                    État
                  </th>
                  <th className="border-b border-sand px-3 py-2.5 text-right dark:border-midnight-border">
                    Jour (RPD)
                  </th>
                  <th className="border-b border-sand px-3 py-2.5 text-right dark:border-midnight-border">
                    Restant (RPD)
                  </th>
                  <th className="border-b border-sand px-3 py-2.5 text-right dark:border-midnight-border">
                    Minute (RPM)
                  </th>
                  <th className="border-b border-sand px-3 py-2.5 text-right dark:border-midnight-border">
                    TPM (60s)
                  </th>
                  <th className="border-b border-sand px-3 py-2.5 text-right dark:border-midnight-border">
                    Tokens jour
                  </th>
                  <th className="border-b border-sand px-3 py-2.5 text-right dark:border-midnight-border">
                    Contexte
                  </th>
                  <th className="border-b border-sand px-3 py-2.5 text-right dark:border-midnight-border">
                    Latence
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand-subtle bg-white dark:divide-midnight-border dark:bg-midnight-card">
                {filteredModels.map((m) => {
                  const remaining =
                    m.limits.rpd > 0 ? Math.max(0, m.limits.rpd - m.usedToday.requests) : null;
                  return (
                    <tr
                      key={m.id}
                      className="transition hover:bg-ivory-surface/70 dark:hover:bg-midnight-elevated/60"
                    >
                      <th
                        scope="row"
                        className="px-3.5 py-3 font-semibold text-navy dark:text-white"
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{m.shortLabel}</span>
                          {m.tierRequirement === 'paid' && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
                              Paid
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[10px] font-normal text-slate-500 dark:text-slate-400">
                          {m.id}
                        </div>
                      </th>
                      <td className="px-3 py-3">
                        <StatusBadge model={m} />
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right font-semibold text-navy dark:text-slate-100">
                        {formatNumber(m.usedToday.requests)}
                        {m.limits.rpd > 0 ? ` / ${formatNumber(m.limits.rpd)}` : ''}
                        {m.rpdPct !== null && (
                          <span className="ml-1 text-[10px] font-normal text-slate-500 dark:text-slate-400">
                            ({m.rpdPct}%)
                          </span>
                        )}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right font-semibold">
                        {remaining === null ? (
                          <span className="text-slate-500 dark:text-slate-400">∞</span>
                        ) : (
                          <span
                            className={
                              remaining === 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-300'
                            }
                          >
                            {formatNumber(remaining)}
                          </span>
                        )}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right text-slate-700 dark:text-slate-200">
                        {m.liveWindow.rpm}
                        {m.limits.rpm > 0 ? ` / ${m.limits.rpm}` : ''}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right text-slate-700 dark:text-slate-200">
                        {formatCompactTokens(m.liveWindow.tpm)}
                        {m.limits.tpm > 0 ? ` / ${formatCompactTokens(m.limits.tpm)}` : ''}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right text-slate-700 dark:text-slate-200">
                        {formatCompactTokens(m.usedToday.totalTokens)}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right text-slate-600 dark:text-slate-300">
                        {formatCompactTokens(m.inputTokenLimit)}
                      </td>
                      <td className="tabular-nums px-3 py-3 text-right text-slate-600 dark:text-slate-300">
                        {formatLatency(m.usedToday.avgLatencyMs)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* 3. 7-Day Activity Chart & Recent Calls Log */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card
            title="Historique sur 7 jours (cycle Pacific Time)"
            subtitle="Volume quotidien d'appels IA réussis et d'erreurs / 429"
            icon={<Activity className="h-4 w-4" />}
          >
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.history7d}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: tickColor, fontSize: 11 }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#111C2F' : '#FFFFFF',
                      borderColor: isDark ? '#344A6E' : '#DCD3C4',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: isDark ? '#F1F5F9' : '#0F172A',
                    }}
                    formatter={(value: number, name: string) => [
                      formatNumber(value),
                      name === 'requests' ? 'Appels réussis' : 'Erreurs / 429',
                    ]}
                    labelFormatter={(label, payload) => {
                      const pt = payload?.[0]?.payload as
                        | { datePt?: string; totalTokens?: number }
                        | undefined;
                      const tok = pt?.totalTokens
                        ? ` · ${formatCompactTokens(pt.totalTokens)} tokens`
                        : '';
                      return `${label}${pt?.datePt ? ` (${pt.datePt})` : ''}${tok}`;
                    }}
                  />
                  <Bar
                    dataKey="requests"
                    name="requests"
                    fill={barOkColor}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="errors"
                    name="errors"
                    fill={barErrColor}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: barOkColor }}
                  />
                  Appels réussis
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: barErrColor }}
                  />
                  Erreurs / 429
                </span>
              </div>
              <span>Rétention Redis : 14 jours</span>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card
            title="Derniers appels IA"
            subtitle="Journal temps réel du jour (max 15)"
            icon={<Clock className="h-4 w-4" />}
            action={
              data.totalsToday.requests + data.totalsToday.errors > 0 ? (
                confirmReset ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleConfirmResetToday()}
                      disabled={isResettingToday}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
                    >
                      {isResettingToday ? 'Reset…' : 'Confirmer'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded-lg border border-sand bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-200"
                    >
                      Annuler
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    title="Remettre à zéro les compteurs locaux d'aujourd'hui"
                    className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-rose-300 hover:text-rose-700 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-300 dark:hover:border-rose-700 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Vider le jour</span>
                  </button>
                )
              ) : null
            }
          >
            {data.recentEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-sand bg-ivory-surface/60 px-4 py-8 text-center text-xs text-slate-600 dark:border-midnight-border-strong dark:bg-midnight-elevated/40 dark:text-slate-300">
                Aucun appel IA enregistré aujourd&apos;hui. Dès que vous générerez une réponse
                d&apos;avis, un post presse ou une veille, chaque appel et sa consommation de
                tokens apparaîtront ici automatiquement.
              </div>
            ) : (
              <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {data.recentEvents.map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded-xl border border-sand-subtle bg-ivory-surface/60 px-3 py-2 text-xs dark:border-midnight-border dark:bg-midnight-elevated/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            ev.status === 'ok'
                              ? 'bg-emerald-500'
                              : ev.status === 'rate_limited'
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                          }`}
                        />
                        <span className="truncate font-semibold text-navy dark:text-white">
                          {getGeminiModelLabel(ev.model)}
                        </span>
                        <span className="rounded bg-ivory-deep px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-midnight-card dark:text-slate-300">
                          {FEATURE_LABELS[ev.feature]}
                        </span>
                      </div>
                      <span
                        title={formatShortTime(ev.timestamp)}
                        className="shrink-0 text-[10px] text-slate-500 dark:text-slate-400"
                      >
                        {formatRelativeDate(ev.timestamp)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                      <span>
                        {ev.totalTokens > 0
                          ? `${formatCompactTokens(ev.totalTokens)} tok (${formatCompactTokens(
                              ev.promptTokens
                            )} in / ${formatCompactTokens(ev.candidatesTokens)} out)`
                          : ev.status === 'rate_limited'
                            ? 'HTTP 429 — Quota dépassé'
                            : 'Erreur avant génération'}
                      </span>
                      <span>{formatLatency(ev.latencyMs)}</span>
                    </div>
                    {ev.error && (
                      <p className="mt-1 line-clamp-1 text-[10px] text-rose-700 dark:text-rose-300">
                        {ev.error}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {/* 4. Technical Reference: Gemini API Quotas */}
      <Card
        title="Spécifications & gestion des quotas Gemini API"
        subtitle="Limites d'exploitation Google AI Studio, télémétrie interne et routage recommandé"
        icon={<HelpCircle className="h-4 w-4" />}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-sand-subtle bg-ivory-surface/70 p-3.5 dark:border-midnight-border dark:bg-midnight-elevated/50">
            <h3 className="text-xs font-bold text-navy dark:text-white">
              Dimensions de limitation (Rate Limits)
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <li>
                <strong>RPD</strong> (Requests Per Day) : plafond journalier par modèle en
                Free Tier, réinitialisé à <strong>00:00 PT</strong> ({resetTimeCannes} Cannes
                / {resetTimeNaples} Naples).
              </li>
              <li>
                <strong>RPM</strong> (Requests Per Minute) : fenêtre glissante régulant les
                rafales d&apos;appels concurrents sur un même endpoint.
              </li>
              <li>
                <strong>TPM</strong> (Tokens Per Minute) : débit maximal de tokens
                d&apos;entrée par minute ; rarement limitant sur les charges courtes (avis,
                posts, synthèses).
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-sand-subtle bg-ivory-surface/70 p-3.5 dark:border-midnight-border dark:bg-midnight-elevated/50">
            <h3 className="text-xs font-bold text-navy dark:text-white">
              Méthode de comptabilisation
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              L&apos;API Gemini n&apos;expose pas de solde restant dans ses en-têtes ou
              réponses. Le Command Center agrège côté serveur chaque appel et les volumes
              exacts retournés via <code className="font-mono">usageMetadata</code> dans
              Upstash Redis, et journalise toute réponse <strong>HTTP 429</strong> (
              <code className="font-mono">RESOURCE_EXHAUSTED</code>). Utilisez{' '}
              <strong>Calibrer les plafonds</strong> pour aligner ces seuils sur votre
              console Google AI Studio.
            </p>
          </div>

          <div className="rounded-xl border border-sand-subtle bg-ivory-surface/70 p-3.5 dark:border-midnight-border dark:bg-midnight-elevated/50">
            <h3 className="text-xs font-bold text-navy dark:text-white">
              Stratégie d&apos;allocation par modèle
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <li>
                <strong>Rédaction sensible (≤ 3★) :</strong> <strong>Gemini Helium</strong>{' '}
                ou <strong>4 Hydrogen</strong> pour une précision et une nuance optimales sur
                les cas à fort enjeu.
              </li>
              <li>
                <strong>Réseaux sociaux &amp; Newsletter :</strong>{' '}
                <strong>Gemini 3.8 Flash</strong> pour le meilleur compromis conformité JSON
                / consommation de quota.
              </li>
              <li>
                <strong>Traitement en volume &amp; Veille :</strong>{' '}
                <strong>3.5 Flash-Lite</strong> ou <strong>Flash-Lite Latest</strong>, qui
                offrent les enveloppes RPD/RPM les plus élevées en Free Tier.
              </li>
            </ul>
          </div>
        </div>
      </Card>
    </div>
  );
}
