import { useId, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  Flame,
  Globe,
  Monitor,
  Search,
  Smartphone,
  Sparkles,
  Tablet,
  Target,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { formatNumber, formatRelativeDate } from '../../lib/format';
import type {
  GscCompareMode,
  GscDailyPoint,
  GscPageRow,
  GscPeriodDays,
  GscQueryRow,
  GscResponse,
} from '../../lib/types';

interface GscCardProps {
  data?: GscResponse;
  isLoading: boolean;
  compareMode: GscCompareMode;
  onCompareModeChange: (mode: GscCompareMode) => void;
  periodDays?: GscPeriodDays;
  onPeriodDaysChange?: (days: GscPeriodDays) => void;
  theme?: 'light' | 'dark';
  compact?: boolean;
}

type GscSubTab =
  | 'rising'
  | 'declining'
  | 'topPages'
  | 'priority'
  | 'topQueries'
  | 'risingQueries'
  | 'quickwins';

type ChartMetric = 'clicks' | 'impressions' | 'ctr' | 'position';
type BrandFilter = 'all' | 'nonbrand' | 'brand';

const PERIOD_OPTIONS: Array<{ value: GscPeriodDays; label: string }> = [
  { value: 7, label: '7 j' },
  { value: 28, label: '28 j' },
  { value: 90, label: '90 j' },
];

const CHART_METRICS: Array<{
  id: ChartMetric;
  label: string;
  compactVisible?: boolean;
}> = [
  { id: 'clicks', label: 'Clics', compactVisible: true },
  { id: 'impressions', label: 'Impressions', compactVisible: true },
  { id: 'ctr', label: 'CTR' },
  { id: 'position', label: 'Position' },
];

function DeltaPill({
  value,
  invert = false,
  suffix = '%',
  title,
}: {
  value: number;
  invert?: boolean;
  suffix?: string;
  title?: string;
}) {
  // When invert is true (e.g. SEO position where lower is better),
  // flip the sign so an improvement shows as +X (upward, green)
  // and a drop shows as -X (downward, red).
  const rawDisplay = invert ? -value : value;
  const displayValue = Object.is(rawDisplay, -0) ? 0 : rawDisplay;
  const isGood = displayValue >= 0;
  const Icon = displayValue >= 0 ? TrendingUp : TrendingDown;
  return (
    <span
      title={title}
      className={`mt-1.5 inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
        isGood
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
          : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300'
      }`}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {displayValue > 0 ? `+${displayValue}` : displayValue}
      {suffix}
    </span>
  );
}

function InlinePositionDelta({ delta }: { delta?: number }) {
  if (delta === undefined || delta === 0) return null;
  // Lower position number = better rank (negative delta = improvement)
  const improved = delta < 0;
  const absDelta = Math.abs(delta).toFixed(1);
  return (
    <span
      title={
        improved
          ? `Gain de ${absDelta} position${Math.abs(delta) >= 2 ? 's' : ''}`
          : `Recul de ${absDelta} position${Math.abs(delta) >= 2 ? 's' : ''}`
      }
      className={`ml-1 inline-flex items-center text-[10px] font-semibold tabular-nums ${
        improved
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-rose-700 dark:text-rose-400'
      }`}
    >
      {improved ? `▲${absDelta}` : `▼${absDelta}`}
    </span>
  );
}

function PositionBadge({ position, delta }: { position?: number; delta?: number }) {
  const pos = position ?? 0;
  return (
    <span className="inline-flex items-center justify-end whitespace-nowrap">
      <Badge
        variant={
          pos > 0 && pos <= 3
            ? 'emerald'
            : pos > 0 && pos <= 7
              ? 'amber'
              : 'neutral'
        }
      >
        {pos > 0 ? pos.toFixed(1) : '—'}
      </Badge>
      <InlinePositionDelta delta={delta} />
    </span>
  );
}

function ClicksVariationBadge({
  delta,
  deltaPct,
  isNew,
}: {
  delta?: number;
  deltaPct?: number;
  isNew?: boolean;
}) {
  if (isNew) {
    return (
      <Badge variant="emerald">
        +{formatNumber(delta ?? 0)} · Nouveau
      </Badge>
    );
  }
  if (delta === undefined) {
    return <span className="text-slate-400">—</span>;
  }
  if (delta === 0) {
    return <Badge variant="neutral">0 (0%)</Badge>;
  }
  const positive = delta > 0;
  const pctStr =
    deltaPct !== undefined ? ` (${positive ? '+' : ''}${deltaPct}%)` : '';
  return (
    <Badge variant={positive ? 'emerald' : 'rose'}>
      {positive ? `+${formatNumber(delta)}` : formatNumber(delta)}
      {pctStr}
    </Badge>
  );
}

function DeviceIcon({ device }: { device: string }) {
  const upper = device.toUpperCase();
  if (upper === 'MOBILE') return <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />;
  if (upper === 'TABLET') return <Tablet className="h-3.5 w-3.5" aria-hidden="true" />;
  return <Monitor className="h-3.5 w-3.5" aria-hidden="true" />;
}

function formatChartMetricValue(metric: ChartMetric, value: number): string {
  if (metric === 'ctr') return `${value.toFixed(2)}%`;
  if (metric === 'position') return value > 0 ? `Pos. ${value.toFixed(1)}` : '—';
  if (metric === 'impressions') return `${formatNumber(Math.round(value))} impr.`;
  return `${formatNumber(Math.round(value))} clics`;
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function GscCard({
  data,
  isLoading,
  compareMode,
  onCompareModeChange,
  periodDays = 28,
  onPeriodDaysChange,
  theme = 'light',
  compact = false,
}: GscCardProps) {
  const gradientId = useId().replace(/:/g, '');
  const searchInputId = useId();
  const [subTab, setSubTab] = useState<GscSubTab>('rising');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('clicks');
  const [searchQuery, setSearchQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState<BrandFilter>('all');

  const isDark = theme === 'dark';
  const strokeColor = isDark ? '#DEC58C' : '#162E52';
  const compareStrokeColor = isDark ? '#94A3B8' : '#B5945B';
  const gridColor = isDark ? '#253652' : '#E2DACB';
  const tickColor = isDark ? '#CBD5E1' : '#475569';

  const activePeriodDays = data?.periodDays ?? periodDays;
  const compareSeriesLabel =
    compareMode === 'yoy'
      ? 'Même période N-1'
      : `${activePeriodDays} j précédents`;

  const currentMetricKey: 'clicks' | 'impressions' | 'ctr' | 'position' = chartMetric;
  const compareMetricKey:
    | 'compareClicks'
    | 'compareImpressions'
    | 'compareCtr'
    | 'comparePosition' =
    chartMetric === 'clicks'
      ? 'compareClicks'
      : chartMetric === 'impressions'
        ? 'compareImpressions'
        : chartMetric === 'ctr'
          ? 'compareCtr'
          : 'comparePosition';

  const hasCompareSeries = Boolean(
    data?.timeSeries.some((pt) => typeof pt[compareMetricKey] === 'number')
  );

  const risingPages = data?.risingPages ?? [];
  const decliningPages = data?.decliningPages ?? [];
  const topPages = data?.topPages ?? [];
  const priorityQueries = data?.queries ?? [];
  const topQueries = data?.topQueries ?? [];
  const risingQueries = data?.risingQueries ?? [];
  const quickWins = data?.quickWins ?? [];
  const devices = data?.devices ?? [];
  const countries = data?.countries ?? [];
  const sitemaps = data?.sitemaps ?? [];
  const brandSplit = data?.brandSplit;

  // Chart summary stats
  const chartStats = useMemo(() => {
    const series = data?.timeSeries ?? [];
    if (series.length === 0) return null;
    const totalClicks = series.reduce((sum, pt) => sum + pt.clicks, 0);
    const totalImpr = series.reduce((sum, pt) => sum + pt.impressions, 0);
    let peakDay = series[0];
    let beatingDays = 0;
    let comparedDays = 0;
    for (const pt of series) {
      if (pt.clicks > peakDay.clicks) peakDay = pt;
      if (typeof pt.compareClicks === 'number') {
        comparedDays += 1;
        if (pt.clicks >= pt.compareClicks) beatingDays += 1;
      }
    }
    return {
      avgDailyClicks: Math.round(totalClicks / series.length),
      avgDailyImpressions: Math.round(totalImpr / series.length),
      peakDay,
      beatingDays,
      comparedDays,
    };
  }, [data?.timeSeries]);

  const normalizedQuery = normalizeSearch(searchQuery.trim());

  const filterPages = (rows: GscPageRow[]) => {
    if (!normalizedQuery) return rows;
    return rows.filter((p) => normalizeSearch(p.path).includes(normalizedQuery));
  };

  const filterQueries = (rows: GscQueryRow[], applyBrandFilter = false) => {
    return rows.filter((q) => {
      if (applyBrandFilter) {
        if (brandFilter === 'brand' && !q.isBrand) return false;
        if (brandFilter === 'nonbrand' && q.isBrand) return false;
      }
      if (normalizedQuery && !normalizeSearch(q.query).includes(normalizedQuery)) {
        return false;
      }
      return true;
    });
  };

  const filteredRisingPages = filterPages(risingPages);
  const filteredDecliningPages = filterPages(decliningPages);
  const filteredTopPages = filterPages(topPages);
  const filteredPriorityQueries = filterQueries(priorityQueries);
  const filteredTopQueries = filterQueries(topQueries, true);
  const filteredRisingQueries = filterQueries(risingQueries, true);
  const filteredQuickWins = filterQueries(quickWins);

  const risingTotalGain = risingPages.reduce((sum, p) => sum + Math.max(0, p.clicksDelta), 0);
  const decliningTotalLoss = decliningPages.reduce((sum, p) => sum + p.clicksDelta, 0);

  const gscConsoleUrl = data?.siteUrl
    ? `https://search.google.com/search-console?resource_id=${encodeURIComponent(data.siteUrl)}`
    : 'https://search.google.com/search-console';

  const mobileDevice = devices.find((d) => d.device.toUpperCase() === 'MOBILE');

  const subTabs: Array<{
    id: GscSubTab;
    label: string;
    count: number;
    icon: typeof ArrowUpRight;
    accent?: 'emerald' | 'rose';
  }> = [
    {
      id: 'rising',
      label: 'Pages en hausse',
      count: risingPages.length,
      icon: ArrowUpRight,
      accent: 'emerald',
    },
    {
      id: 'declining',
      label: 'Pages en baisse',
      count: decliningPages.length,
      icon: ArrowDownRight,
      accent: 'rose',
    },
    {
      id: 'topPages',
      label: 'Top Pages',
      count: topPages.length,
      icon: FileText,
    },
    {
      id: 'priority',
      label: 'Requêtes cibles',
      count: priorityQueries.length,
      icon: Target,
    },
    {
      id: 'topQueries',
      label: 'Top Requêtes',
      count: topQueries.length,
      icon: Flame,
    },
    {
      id: 'risingQueries',
      label: 'Requêtes en hausse',
      count: risingQueries.length,
      icon: Sparkles,
      accent: 'emerald',
    },
    {
      id: 'quickwins',
      label: 'Quick Wins 4–15',
      count: quickWins.length,
      icon: Zap,
    },
  ];

  const showBrandFilter = subTab === 'topQueries' || subTab === 'risingQueries';

  return (
    <Card
      title="Google Search Console"
      subtitle={
        data
          ? `${data.periodLabel} · ${data.comparePeriodLabel}`
          : `Visibilité organique (${periodDays} jours)`
      }
      icon={<Search className="h-4 w-4" aria-hidden="true" />}
      action={
        <div className="flex flex-wrap items-center gap-2">
          {onPeriodDaysChange && (
            <div
              className="inline-flex rounded-lg border border-sand bg-ivory p-0.5 text-[11px] dark:border-midnight-border-strong dark:bg-midnight-elevated"
              role="group"
              aria-label="Période d'analyse Search Console"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onPeriodDaysChange(opt.value)}
                  className={`rounded-md px-2 py-1 font-semibold transition ${
                    periodDays === opt.value
                      ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                      : 'text-slate-700 hover:text-navy dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <div
            className="inline-flex rounded-lg border border-sand bg-ivory p-0.5 text-[11px] dark:border-midnight-border-strong dark:bg-midnight-elevated"
            role="group"
            aria-label="Période de comparaison Search Console"
          >
            <button
              type="button"
              onClick={() => onCompareModeChange('prev')}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                compareMode === 'prev'
                  ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                  : 'text-slate-700 hover:text-navy dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Pér. préc.
            </button>
            <button
              type="button"
              onClick={() => onCompareModeChange('yoy')}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                compareMode === 'yoy'
                  ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                  : 'text-slate-700 hover:text-navy dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              N vs N-1
            </button>
          </div>

          {data && !data.configured ? (
            <Badge variant="amber">Mode aperçu</Badge>
          ) : data?.configured ? (
            <Badge variant="emerald">Connecté</Badge>
          ) : null}

          <a
            href={gscConsoleUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Ouvrir Google Search Console"
            title="Ouvrir dans Google Search Console"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-sand bg-ivory-surface text-slate-600 transition hover:border-sand-strong hover:text-navy dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-300 dark:hover:text-champagne-light"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      }
    >
      {isLoading || !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
          {compact ? (
            <Skeleton className="h-52 w-full" />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <Skeleton className="h-80 w-full lg:col-span-7" />
                <Skeleton className="h-80 w-full lg:col-span-5" />
              </div>
              <Skeleton className="h-64 w-full" />
            </>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {!data.configured && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200">
              {data.error ? (
                <>
                  <strong>Erreur Search Console</strong> (propriété{' '}
                  <code className="font-mono">{data.siteUrl}</code>) : {data.error}
                </>
              ) : (
                <>
                  Mode aperçu — Ajouter{' '}
                  <code className="font-mono font-semibold">GSC_OAUTH_REFRESH_TOKEN</code> ou{' '}
                  <code className="font-mono font-semibold">GSC_SERVICE_ACCOUNT_JSON</code> dans
                  Vercel pour activer les données réelles.
                </>
              )}
            </div>
          )}

          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-sand bg-ivory-surface p-3.5 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Clics
              </p>
              <p className="mt-1 tabular-nums text-2xl font-bold tracking-tight text-navy dark:text-white">
                {formatNumber(data.kpis.clicks)}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <DeltaPill value={data.kpis.clicksDeltaPct} />
                {typeof data.kpis.previousClicks === 'number' && (
                  <span className="mt-1.5 text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    vs {formatNumber(data.kpis.previousClicks)}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-sand bg-ivory-surface p-3.5 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Impressions
              </p>
              <p className="mt-1 tabular-nums text-2xl font-bold tracking-tight text-navy dark:text-white">
                {formatNumber(data.kpis.impressions)}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <DeltaPill value={data.kpis.impressionsDeltaPct} />
                {typeof data.kpis.previousImpressions === 'number' && (
                  <span className="mt-1.5 text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    vs {formatNumber(data.kpis.previousImpressions)}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-sand bg-ivory-surface p-3.5 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                CTR moyen
              </p>
              <p className="mt-1 tabular-nums text-2xl font-bold tracking-tight text-navy dark:text-white">
                {data.kpis.ctr.toFixed(2)}%
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <DeltaPill value={data.kpis.ctrDeltaPct} />
                {typeof data.kpis.previousCtr === 'number' && (
                  <span className="mt-1.5 text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    vs {data.kpis.previousCtr.toFixed(2)}%
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-sand bg-ivory-surface p-3.5 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Position moy.
              </p>
              <p className="mt-1 tabular-nums text-2xl font-bold tracking-tight text-navy dark:text-white">
                {data.kpis.position.toFixed(1)}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <DeltaPill
                  value={data.kpis.positionDelta}
                  invert
                  suffix=" pos."
                  title={`Position moyenne : ${(
                    data.kpis.previousPosition ??
                    data.kpis.position - data.kpis.positionDelta
                  ).toFixed(1)} → ${data.kpis.position.toFixed(1)} (${
                    data.kpis.positionDelta <= 0 ? 'amélioration' : 'recul'
                  })`}
                />
                {typeof data.kpis.previousPosition === 'number' && (
                  <span className="mt-1.5 text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    vs {data.kpis.previousPosition.toFixed(1)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Row 2: Chart + Insights Panel (side-by-side on desktop in full mode) */}
          <div
            className={
              compact
                ? 'space-y-3'
                : 'grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch'
            }
          >
            {/* Chart */}
            <div
              className={`rounded-xl border border-sand-subtle bg-ivory-surface/50 p-3.5 dark:border-midnight-border dark:bg-midnight-elevated/40 ${
                compact ? '' : 'flex flex-col lg:col-span-7'
              }`}
            >
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div
                  className="inline-flex rounded-lg border border-sand bg-white/80 p-0.5 text-[11px] dark:border-midnight-border-strong dark:bg-midnight-card/80"
                  role="group"
                  aria-label="Métrique affichée sur le graphique"
                >
                  {CHART_METRICS.filter((m) => !compact || m.compactVisible).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setChartMetric(m.id)}
                      className={`rounded-md px-2 py-0.5 font-semibold transition ${
                        chartMetric === m.id
                          ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                          : 'text-slate-600 hover:text-navy dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-0.5 w-4 rounded-full"
                      style={{ backgroundColor: strokeColor }}
                    />
                    Actuelle
                  </span>
                  {hasCompareSeries && (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="inline-block h-0 w-4 border-t-2 border-dashed"
                        style={{ borderColor: compareStrokeColor }}
                      />
                      {compareSeriesLabel}
                    </span>
                  )}
                </div>
              </div>

              <div
                className={
                  compact
                    ? 'h-48 w-full'
                    : 'relative h-56 w-full lg:h-auto lg:min-h-[260px] lg:flex-1'
                }
              >
                <div
                  className={
                    compact ? 'h-full w-full' : 'h-full w-full lg:absolute lg:inset-0'
                  }
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={data.timeSeries}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id={`bpGsc_${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                          <stop
                            offset="5%"
                            stopColor={strokeColor}
                            stopOpacity={isDark ? 0.34 : 0.26}
                          />
                          <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={gridColor}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11, fill: tickColor }}
                        tickFormatter={(v: string) => v.slice(5)}
                        axisLine={false}
                        tickLine={false}
                        minTickGap={16}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: tickColor }}
                        axisLine={false}
                        tickLine={false}
                        reversed={chartMetric === 'position'}
                        tickFormatter={(v: number) => {
                          if (chartMetric === 'ctr') return `${v}%`;
                          if (chartMetric === 'position') return `${v}`;
                          if (v >= 1000) return `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`;
                          return `${v}`;
                        }}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0]?.payload as GscDailyPoint;
                          const curVal = Number(pt[currentMetricKey] ?? 0);
                          const cmpRaw = pt[compareMetricKey];
                          return (
                            <div
                              className="rounded-xl border px-3 py-2 text-xs shadow-lg"
                              style={{
                                borderColor: isDark ? '#344A6E' : '#C8BCA8',
                                backgroundColor: isDark ? '#111C2F' : '#FFFFFF',
                                color: isDark ? '#F8FAFC' : '#162E52',
                              }}
                            >
                              <div className="flex items-center justify-between gap-4">
                                <span className="inline-flex items-center gap-1.5 font-medium">
                                  <span
                                    className="inline-block h-2 w-2 rounded-full"
                                    style={{ backgroundColor: strokeColor }}
                                  />
                                  {pt.date}
                                </span>
                                <span className="tabular-nums font-bold">
                                  {formatChartMetricValue(chartMetric, curVal)}
                                </span>
                              </div>
                              {typeof cmpRaw === 'number' && (
                                <div className="mt-1 flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300">
                                  <span className="inline-flex items-center gap-1.5 font-medium">
                                    <span
                                      className="inline-block h-2 w-2 rounded-full"
                                      style={{ backgroundColor: compareStrokeColor }}
                                    />
                                    {pt.compareDate ?? compareSeriesLabel}
                                  </span>
                                  <span className="tabular-nums font-semibold">
                                    {formatChartMetricValue(chartMetric, cmpRaw)}
                                  </span>
                                </div>
                              )}
                              {chartMetric === 'clicks' && (
                                <div className="mt-1.5 flex items-center justify-between gap-4 border-t border-sand-subtle pt-1 text-[10px] text-slate-500 dark:border-midnight-border dark:text-slate-400">
                                  <span>{formatNumber(pt.impressions)} impr.</span>
                                  <span>
                                    CTR {pt.ctr.toFixed(2)}% · Pos. {pt.position.toFixed(1)}
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        }}
                      />
                      {hasCompareSeries && (
                        <Area
                          type="monotone"
                          dataKey={compareMetricKey}
                          name={compareSeriesLabel}
                          stroke={compareStrokeColor}
                          strokeWidth={2}
                          strokeDasharray="4 4"
                          fill="none"
                          dot={false}
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey={currentMetricKey}
                        name="Période actuelle"
                        stroke={strokeColor}
                        strokeWidth={2.5}
                        fill={`url(#bpGsc_${gradientId})`}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Chart micro-stats footer */}
              {!compact && chartStats && (
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-sand-subtle pt-2.5 text-[11px] dark:border-midnight-border">
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Moy. / jour
                    </p>
                    <p className="mt-0.5 tabular-nums font-semibold text-navy dark:text-white">
                      {formatNumber(chartStats.avgDailyClicks)} clics
                      <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                        · {formatNumber(chartStats.avgDailyImpressions)} impr.
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Pic sur la période
                    </p>
                    <p className="mt-0.5 tabular-nums font-semibold text-navy dark:text-white">
                      {formatNumber(chartStats.peakDay.clicks)} clics
                      <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                        ({chartStats.peakDay.date.slice(5)})
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Jours en progression
                    </p>
                    <p className="mt-0.5 tabular-nums font-semibold text-navy dark:text-white">
                      {chartStats.comparedDays > 0
                        ? `${chartStats.beatingDays} / ${chartStats.comparedDays} j`
                        : '—'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Compact highlights strip (Vue Matinale) */}
            {compact && (risingPages.length > 0 || decliningPages.length > 0) && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 text-xs dark:border-emerald-800/50 dark:bg-emerald-950/30">
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      Top page en hausse
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-navy dark:text-slate-100">
                      {risingPages[0]?.path ?? '—'}
                    </p>
                  </div>
                  {risingPages[0] && (
                    <Badge variant="emerald">
                      +{formatNumber(risingPages[0].clicksDelta)}
                      {risingPages[0].isNew ? ' · Nouv.' : ` (+${risingPages[0].clicksDeltaPct}%)`}
                    </Badge>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-sand bg-ivory-surface px-3 py-2 text-xs dark:border-midnight-border dark:bg-midnight-elevated">
                  {decliningPages[0] ? (
                    <>
                      <div className="min-w-0">
                        <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                          <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
                          Page à surveiller
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-navy dark:text-slate-100">
                          {decliningPages[0].path}
                        </p>
                      </div>
                      <Badge variant="rose">
                        {formatNumber(decliningPages[0].clicksDelta)} ({decliningPages[0].clicksDeltaPct}%)
                      </Badge>
                    </>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          Audience Mobile & Découverte
                        </p>
                        <p className="mt-0.5 text-[11px] font-semibold text-navy dark:text-slate-100">
                          {mobileDevice ? `Mobile ${mobileDevice.sharePct}%` : 'Aucune baisse'}
                          {brandSplit ? ` · Hors-marque ${brandSplit.nonBrandSharePct}%` : ''}
                        </p>
                      </div>
                      <Badge variant="emerald">Sain</Badge>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Full-mode Right Column: Executive Insights Breakdown */}
            {!compact && (
              <div className="flex flex-col justify-between gap-3.5 rounded-xl border border-sand-subtle bg-ivory-surface/50 p-3.5 dark:border-midnight-border dark:bg-midnight-elevated/40 lg:col-span-5">
                {/* 1. Brand vs Non-Brand */}
                {brandSplit && (brandSplit.brandClicks > 0 || brandSplit.nonBrandClicks > 0) && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-navy/85 dark:text-slate-200">
                        Marque vs Découverte (Hors-marque)
                      </p>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        Clics requêtes
                      </span>
                    </div>
                    <div
                      className="flex h-2.5 w-full overflow-hidden rounded-full bg-sand/70 dark:bg-midnight-card"
                      role="img"
                      aria-label={`Marque ${brandSplit.brandSharePct}%, Hors-marque ${brandSplit.nonBrandSharePct}%`}
                    >
                      <div
                        className="bg-navy transition-all dark:bg-champagne"
                        style={{ width: `${brandSplit.brandSharePct}%` }}
                      />
                      <div
                        className="bg-emerald-500 transition-all dark:bg-emerald-400"
                        style={{ width: `${brandSplit.nonBrandSharePct}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg border border-sand-subtle bg-white/80 px-2.5 py-1.5 dark:border-midnight-border dark:bg-midnight-card/70">
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                            <span className="h-2 w-2 rounded-full bg-navy dark:bg-champagne" />
                            Marque
                          </span>
                          <span className="tabular-nums font-bold text-navy dark:text-white">
                            {brandSplit.brandSharePct}%
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                          <span>{formatNumber(brandSplit.brandClicks)} clics</span>
                          {brandSplit.brandClicksDeltaPct !== undefined && (
                            <span
                              className={
                                brandSplit.brandClicksDeltaPct >= 0
                                  ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                  : 'font-semibold text-rose-700 dark:text-rose-400'
                              }
                            >
                              {brandSplit.brandClicksDeltaPct > 0 ? '+' : ''}
                              {brandSplit.brandClicksDeltaPct}%
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="rounded-lg border border-sand-subtle bg-white/80 px-2.5 py-1.5 dark:border-midnight-border dark:bg-midnight-card/70">
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                            <span className="h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                            Hors-marque
                          </span>
                          <span className="tabular-nums font-bold text-navy dark:text-white">
                            {brandSplit.nonBrandSharePct}%
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                          <span>{formatNumber(brandSplit.nonBrandClicks)} clics</span>
                          {brandSplit.nonBrandClicksDeltaPct !== undefined && (
                            <span
                              className={
                                brandSplit.nonBrandClicksDeltaPct >= 0
                                  ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                  : 'font-semibold text-rose-700 dark:text-rose-400'
                              }
                            >
                              {brandSplit.nonBrandClicksDeltaPct > 0 ? '+' : ''}
                              {brandSplit.nonBrandClicksDeltaPct}%
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Devices */}
                {devices.length > 0 && (
                  <div className="space-y-2 border-t border-sand-subtle pt-3 dark:border-midnight-border">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-navy/85 dark:text-slate-200">
                      Répartition par appareil
                    </p>
                    <div className="space-y-2">
                      {devices.map((dev) => (
                        <div key={dev.device} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                              <span className="text-navy/75 dark:text-champagne-light">
                                <DeviceIcon device={dev.device} />
                              </span>
                              {dev.label}
                            </span>
                            <div className="flex items-center gap-2 tabular-nums text-[11px]">
                              <span className="font-semibold text-navy dark:text-white">
                                {formatNumber(dev.clicks)}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                ({dev.sharePct}%)
                              </span>
                              <span className="hidden text-[10px] text-slate-500 sm:inline dark:text-slate-400">
                                CTR {dev.ctr.toFixed(1)}% · #{dev.position.toFixed(1)}
                              </span>
                              {dev.clicksDeltaPct !== undefined && (
                                <span
                                  className={`text-[10px] font-semibold ${
                                    dev.clicksDeltaPct >= 0
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-rose-700 dark:text-rose-400'
                                  }`}
                                >
                                  {dev.clicksDeltaPct > 0 ? '+' : ''}
                                  {dev.clicksDeltaPct}%
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-sand/70 dark:bg-midnight-card">
                            <div
                              className="h-full rounded-full bg-navy/80 transition-all dark:bg-champagne/85"
                              style={{ width: `${Math.min(100, Math.max(2, dev.sharePct))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. Countries + Sitemaps */}
                <div className="space-y-2.5 border-t border-sand-subtle pt-3 dark:border-midnight-border">
                  {countries.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-navy/85 dark:text-slate-200">
                        <Globe className="h-3.5 w-3.5 text-navy/70 dark:text-champagne-light" aria-hidden="true" />
                        Top pays
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {countries.slice(0, 4).map((c) => (
                          <div
                            key={c.code}
                            className="flex items-center justify-between gap-2 rounded-lg border border-sand-subtle bg-white/80 px-2.5 py-1 text-[11px] dark:border-midnight-border dark:bg-midnight-card/70"
                          >
                            <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                              {c.label}
                            </span>
                            <span className="shrink-0 tabular-nums font-semibold text-navy dark:text-champagne-light">
                              {c.sharePct}%
                              <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                                ({formatNumber(c.clicks)})
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {sitemaps.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sand-subtle bg-white/80 px-2.5 py-1.5 text-[11px] dark:border-midnight-border dark:bg-midnight-card/70">
                      {(() => {
                        const totalErrors = sitemaps.reduce((s, sm) => s + sm.errors, 0);
                        const totalWarnings = sitemaps.reduce((s, sm) => s + sm.warnings, 0);
                        const totalSubmitted = sitemaps.reduce((s, sm) => s + sm.submitted, 0);
                        const totalIndexed = sitemaps.reduce((s, sm) => s + sm.indexed, 0);
                        const latestDownload = sitemaps.find((sm) => sm.lastDownloaded)?.lastDownloaded;
                        const healthy = totalErrors === 0 && totalWarnings === 0;
                        return (
                          <>
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                              {healthy ? (
                                <CheckCircle2
                                  className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                                  aria-hidden="true"
                                />
                              ) : (
                                <AlertTriangle
                                  className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                                  aria-hidden="true"
                                />
                              )}
                              Sitemap GSC
                              {totalSubmitted > 0 && (
                                <span className="font-normal tabular-nums text-slate-500 dark:text-slate-400">
                                  · {formatNumber(totalSubmitted)} soumises
                                  {totalIndexed > 0 ? ` (${formatNumber(totalIndexed)} indexées)` : ''}
                                </span>
                              )}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">
                              {totalErrors > 0 || totalWarnings > 0
                                ? `${totalErrors} err. · ${totalWarnings} avert.`
                                : latestDownload
                                  ? `Lu ${formatRelativeDate(latestDownload)}`
                                  : 'OK'}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Row 3: Full-width Pages & Queries Explorer */}
          {!compact && (
            <div className="space-y-3 border-t border-sand-subtle pt-4 dark:border-midnight-border">
              {/* Sub-tabs bar + quick search filter */}
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="tablist"
                  aria-label="Explorateur Google Search Console"
                >
                  {subTabs.map((tab) => {
                    const Icon = tab.icon;
                    const active = subTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setSubTab(tab.id);
                          setSearchQuery('');
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                            : 'border border-sand-subtle bg-ivory-surface/70 text-slate-700 hover:border-sand-strong hover:bg-ivory hover:text-navy dark:border-midnight-border dark:bg-midnight-elevated/60 dark:text-slate-300 dark:hover:bg-midnight-elevated dark:hover:text-white'
                        }`}
                      >
                        <Icon
                          className={`h-3.5 w-3.5 ${
                            active
                              ? ''
                              : tab.accent === 'emerald'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : tab.accent === 'rose'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-navy/70 dark:text-champagne-light'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{tab.label}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none tabular-nums ${
                            active
                              ? 'bg-white/20 text-white dark:bg-midnight-canvas/20 dark:text-midnight-canvas'
                              : 'bg-sand/70 text-slate-700 dark:bg-midnight-card dark:text-slate-300'
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Search & optional Brand filter */}
                <div className="flex flex-wrap items-center gap-2">
                  {showBrandFilter && (
                    <div
                      className="inline-flex rounded-lg border border-sand bg-ivory p-0.5 text-[11px] dark:border-midnight-border-strong dark:bg-midnight-elevated"
                      role="group"
                      aria-label="Filtrer par type de requête"
                    >
                      {(
                        [
                          { id: 'all', label: 'Toutes' },
                          { id: 'nonbrand', label: 'Hors-marque' },
                          { id: 'brand', label: 'Marque' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBrandFilter(opt.id)}
                          className={`rounded-md px-2 py-1 font-semibold transition ${
                            brandFilter === opt.id
                              ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                              : 'text-slate-700 hover:text-navy dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="relative w-full sm:w-52">
                    <label htmlFor={searchInputId} className="sr-only">
                      Filtrer les pages ou requêtes
                    </label>
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id={searchInputId}
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        subTab === 'rising' || subTab === 'declining' || subTab === 'topPages'
                          ? 'Filtrer une URL...'
                          : 'Filtrer une requête...'
                      }
                      className="w-full rounded-lg border border-sand bg-ivory-surface py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:focus:border-champagne"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Effacer le filtre"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* TAB: Pages en hausse */}
              {subTab === 'rising' && (
                <div className="space-y-2.5" role="tabpanel">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    <p>
                      Pages en progression de clics organiques ({data.comparePeriodLabel}).
                    </p>
                    {risingTotalGain > 0 && (
                      <Badge variant="emerald">
                        +{formatNumber(risingTotalGain)} clics gagnés sur le top {risingPages.length}
                      </Badge>
                    )}
                  </div>
                  {filteredRisingPages.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-sand-strong py-6 text-center text-xs font-medium text-slate-600 dark:border-midnight-border-strong dark:text-slate-400">
                      Aucune page en hausse significative sur cette période.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-sand-subtle dark:border-midnight-border">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-sand bg-ivory-surface text-[11px] uppercase tracking-wider text-navy/80 dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-200">
                            <th className="py-2.5 pl-3 pr-3 font-semibold">Page</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Clics</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Préc.</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Variation</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Impr.</th>
                            <th className="py-2.5 px-2 text-right font-semibold">CTR</th>
                            <th className="py-2.5 pl-2 pr-3 text-right font-semibold">Pos.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border">
                          {filteredRisingPages.map((p) => (
                            <tr
                              key={p.page}
                              className="transition hover:bg-ivory-surface/80 dark:hover:bg-midnight-elevated/60"
                            >
                              <td className="py-2.5 pl-3 pr-3">
                                <a
                                  href={p.page}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="group inline-flex max-w-[320px] items-center gap-1.5 font-mono text-[11px] font-semibold text-navy hover:underline dark:text-sky-200"
                                >
                                  <span className="truncate">{p.path}</span>
                                  <ExternalLink
                                    className="h-3 w-3 shrink-0 opacity-0 transition group-hover:opacity-75"
                                    aria-hidden="true"
                                  />
                                </a>
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-navy dark:text-white">
                                {formatNumber(p.clicks)}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {formatNumber(p.previousClicks)}
                              </td>
                              <td className="py-2.5 px-2 text-right">
                                <ClicksVariationBadge
                                  delta={p.clicksDelta}
                                  deltaPct={p.clicksDeltaPct}
                                  isNew={p.isNew}
                                />
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {formatNumber(p.impressions)}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-700 dark:text-slate-200">
                                {p.ctr !== undefined ? `${p.ctr.toFixed(2)}%` : '—'}
                              </td>
                              <td className="py-2.5 pl-2 pr-3 text-right">
                                <PositionBadge position={p.position} delta={p.positionDelta} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: Pages en baisse */}
              {subTab === 'declining' && (
                <div className="space-y-2.5" role="tabpanel">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    <p>
                      Pages en recul de clics par rapport à la période de comparaison (
                      {data.comparePeriodLabel}).
                    </p>
                    {decliningTotalLoss < 0 && (
                      <Badge variant="rose">
                        {formatNumber(decliningTotalLoss)} clics perdus sur le top{' '}
                        {decliningPages.length}
                      </Badge>
                    )}
                  </div>
                  {filteredDecliningPages.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-sand-strong py-6 text-center text-xs font-medium text-slate-600 dark:border-midnight-border-strong dark:text-slate-400">
                      Aucune page en baisse significative sur cette période.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-sand-subtle dark:border-midnight-border">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-sand bg-ivory-surface text-[11px] uppercase tracking-wider text-navy/80 dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-200">
                            <th className="py-2.5 pl-3 pr-3 font-semibold">Page</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Clics</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Préc.</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Variation</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Impr.</th>
                            <th className="py-2.5 px-2 text-right font-semibold">CTR</th>
                            <th className="py-2.5 pl-2 pr-3 text-right font-semibold">Pos.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border">
                          {filteredDecliningPages.map((p) => (
                            <tr
                              key={p.page}
                              className="transition hover:bg-ivory-surface/80 dark:hover:bg-midnight-elevated/60"
                            >
                              <td className="py-2.5 pl-3 pr-3">
                                <a
                                  href={p.page}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="group inline-flex max-w-[320px] items-center gap-1.5 font-mono text-[11px] font-semibold text-navy hover:underline dark:text-sky-200"
                                >
                                  <span className="truncate">{p.path}</span>
                                  <ExternalLink
                                    className="h-3 w-3 shrink-0 opacity-0 transition group-hover:opacity-75"
                                    aria-hidden="true"
                                  />
                                </a>
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-navy dark:text-white">
                                {formatNumber(p.clicks)}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {formatNumber(p.previousClicks)}
                              </td>
                              <td className="py-2.5 px-2 text-right">
                                <ClicksVariationBadge
                                  delta={p.clicksDelta}
                                  deltaPct={p.clicksDeltaPct}
                                />
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {formatNumber(p.impressions)}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-700 dark:text-slate-200">
                                {p.ctr !== undefined ? `${p.ctr.toFixed(2)}%` : '—'}
                              </td>
                              <td className="py-2.5 pl-2 pr-3 text-right">
                                <PositionBadge position={p.position} delta={p.positionDelta} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: Top Pages */}
              {subTab === 'topPages' && (
                <div className="space-y-2.5" role="tabpanel">
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Pages les plus performantes en trafic organique sur la période ({data.periodLabel}).
                  </p>
                  {filteredTopPages.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-sand-strong py-6 text-center text-xs font-medium text-slate-600 dark:border-midnight-border-strong dark:text-slate-400">
                      Aucune page trouvée.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-sand-subtle dark:border-midnight-border">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-sand bg-ivory-surface text-[11px] uppercase tracking-wider text-navy/80 dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-200">
                            <th className="py-2.5 pl-3 pr-3 font-semibold">Page</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Part clics</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Clics</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Variation</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Impr.</th>
                            <th className="py-2.5 px-2 text-right font-semibold">CTR</th>
                            <th className="py-2.5 pl-2 pr-3 text-right font-semibold">Pos.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border">
                          {filteredTopPages.map((p) => (
                            <tr
                              key={p.page}
                              className="transition hover:bg-ivory-surface/80 dark:hover:bg-midnight-elevated/60"
                            >
                              <td className="py-2.5 pl-3 pr-3">
                                <a
                                  href={p.page}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="group inline-flex max-w-[320px] items-center gap-1.5 font-mono text-[11px] font-semibold text-navy hover:underline dark:text-sky-200"
                                >
                                  <span className="truncate">{p.path}</span>
                                  <ExternalLink
                                    className="h-3 w-3 shrink-0 opacity-0 transition group-hover:opacity-75"
                                    aria-hidden="true"
                                  />
                                </a>
                              </td>
                              <td className="py-2.5 px-2 text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-sand/70 sm:block dark:bg-midnight-card">
                                    <div
                                      className="h-full rounded-full bg-navy/75 dark:bg-champagne"
                                      style={{
                                        width: `${Math.min(100, Math.max(4, p.sharePct ?? 0))}%`,
                                      }}
                                    />
                                  </div>
                                  <span className="tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                                    {p.sharePct !== undefined ? `${p.sharePct}%` : '—'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-navy dark:text-white">
                                {formatNumber(p.clicks)}
                              </td>
                              <td className="py-2.5 px-2 text-right">
                                <ClicksVariationBadge
                                  delta={p.clicksDelta}
                                  deltaPct={p.clicksDeltaPct}
                                  isNew={p.isNew}
                                />
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {formatNumber(p.impressions)}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-700 dark:text-slate-200">
                                {p.ctr !== undefined ? `${p.ctr.toFixed(2)}%` : '—'}
                              </td>
                              <td className="py-2.5 pl-2 pr-3 text-right">
                                <PositionBadge position={p.position} delta={p.positionDelta} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: Requêtes cibles / Top Requêtes / Requêtes en hausse */}
              {(subTab === 'priority' ||
                subTab === 'topQueries' ||
                subTab === 'risingQueries') && (() => {
                const rows =
                  subTab === 'priority'
                    ? filteredPriorityQueries
                    : subTab === 'topQueries'
                      ? filteredTopQueries
                      : filteredRisingQueries;
                const description =
                  subTab === 'priority'
                    ? 'Suivi des 5 mots-clés stratégiques locaux (Naples, restaurant français, cave à vins, privatisation).'
                    : subTab === 'topQueries'
                      ? 'Requêtes générant le plus de clics organiques vers le site sur la période.'
                      : `Requêtes en plus forte progression de clics (${data.comparePeriodLabel}) — idéal pour détecter les tendances saisonnières.`;
                return (
                  <div className="space-y-2.5" role="tabpanel">
                    <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      {description}
                    </p>
                    {rows.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-sand-strong py-6 text-center text-xs font-medium text-slate-600 dark:border-midnight-border-strong dark:text-slate-400">
                        Aucune requête correspondante sur cette période.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-sand-subtle dark:border-midnight-border">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-sand bg-ivory-surface text-[11px] uppercase tracking-wider text-navy/80 dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-200">
                              <th className="py-2.5 pl-3 pr-3 font-semibold">Requête</th>
                              <th className="py-2.5 px-2 text-right font-semibold">Clics</th>
                              <th className="py-2.5 px-2 text-right font-semibold">Préc.</th>
                              <th className="py-2.5 px-2 text-right font-semibold">Variation</th>
                              <th className="py-2.5 px-2 text-right font-semibold">Impr.</th>
                              <th className="py-2.5 px-2 text-right font-semibold">CTR</th>
                              <th className="py-2.5 pl-2 pr-3 text-right font-semibold">Pos.</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border">
                            {rows.map((q) => (
                              <tr
                                key={q.query}
                                className="transition hover:bg-ivory-surface/80 dark:hover:bg-midnight-elevated/60"
                              >
                                <td className="py-2.5 pl-3 pr-3 font-medium text-slate-900 dark:text-slate-100">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span>{q.query}</span>
                                    {q.isPriority && subTab !== 'priority' && (
                                      <Badge variant="champagne">Cible</Badge>
                                    )}
                                    {q.isBrand && <Badge variant="navy">Marque</Badge>}
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-navy dark:text-sky-200">
                                  {formatNumber(q.clicks)}
                                </td>
                                <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                  {q.previousClicks !== undefined
                                    ? formatNumber(q.previousClicks)
                                    : '—'}
                                </td>
                                <td className="py-2.5 px-2 text-right">
                                  <ClicksVariationBadge
                                    delta={q.clicksDelta}
                                    deltaPct={q.clicksDeltaPct}
                                    isNew={q.isNew}
                                  />
                                </td>
                                <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                  {formatNumber(q.impressions)}
                                </td>
                                <td className="py-2.5 px-2 text-right tabular-nums text-slate-700 dark:text-slate-200">
                                  {q.ctr.toFixed(2)}%
                                </td>
                                <td className="py-2.5 pl-2 pr-3 text-right">
                                  <PositionBadge
                                    position={q.position}
                                    delta={q.positionDelta}
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* TAB: Quick Wins */}
              {subTab === 'quickwins' && (
                <div className="space-y-2.5" role="tabpanel">
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Requêtes en page 1–2 (positions 4 à 15) avec fort volume d&apos;impressions et
                    CTR &lt; 6 % — idéales pour optimiser titres/H1/contenus. Le potentiel estime le
                    gain de clics à un CTR cible de 8 % (top 3).
                  </p>
                  {filteredQuickWins.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-sand-strong py-6 text-center text-xs font-medium text-slate-600 dark:border-midnight-border-strong dark:text-slate-400">
                      Aucun Quick Win détecté sur cette période.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-sand-subtle dark:border-midnight-border">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-sand bg-ivory-surface text-[11px] uppercase tracking-wider text-navy/80 dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-200">
                            <th className="py-2.5 pl-3 pr-3 font-semibold">Opportunité</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Impr.</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Clics</th>
                            <th className="py-2.5 px-2 text-right font-semibold">CTR</th>
                            <th className="py-2.5 px-2 text-right font-semibold">Pos.</th>
                            <th className="py-2.5 pl-2 pr-3 text-right font-semibold">
                              Potentiel top 3
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border">
                          {filteredQuickWins.map((q) => {
                            const upsideClicks = Math.max(
                              0,
                              Math.round(q.impressions * 0.08 - q.clicks)
                            );
                            return (
                              <tr
                                key={q.query}
                                className="transition hover:bg-ivory-surface/80 dark:hover:bg-midnight-elevated/60"
                              >
                                <td className="py-2.5 pl-3 pr-3 font-medium text-slate-900 dark:text-slate-100">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span>{q.query}</span>
                                    {q.isPriority && <Badge variant="champagne">Cible</Badge>}
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-navy dark:text-sky-200">
                                  {formatNumber(q.impressions)}
                                </td>
                                <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                  {formatNumber(q.clicks)}
                                </td>
                                <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-amber-800 dark:text-amber-300">
                                  {q.ctr.toFixed(2)}%
                                </td>
                                <td className="py-2.5 px-2 text-right">
                                  <span className="inline-flex items-center justify-end whitespace-nowrap">
                                    <Badge variant="champagne">{q.position.toFixed(1)}</Badge>
                                    <InlinePositionDelta delta={q.positionDelta} />
                                  </span>
                                </td>
                                <td className="py-2.5 pl-2 pr-3 text-right">
                                  <Badge variant="emerald">
                                    +{formatNumber(upsideClicks)} clics
                                  </Badge>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
