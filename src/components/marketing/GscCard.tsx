import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp, TrendingDown, Search, Zap, ArrowDownRight } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { formatNumber } from '../../lib/format';
import type { GscCompareMode, GscResponse } from '../../lib/types';

interface GscCardProps {
  data?: GscResponse;
  isLoading: boolean;
  compareMode: GscCompareMode;
  onCompareModeChange: (mode: GscCompareMode) => void;
  theme?: 'light' | 'dark';
  compact?: boolean;
}

type GscSubTab = 'priority' | 'quickwins' | 'declining';

function DeltaPill({
  value,
  invert = false,
  suffix = '%',
}: {
  value: number;
  invert?: boolean;
  suffix?: string;
}) {
  const positiveIsGood = invert ? value <= 0 : value >= 0;
  const Icon = value >= 0 ? TrendingUp : TrendingDown;
  return (
    <span
      className={`mt-1.5 inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
        positiveIsGood
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
          : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300'
      }`}
    >
      <Icon className="h-3 w-3" />
      {value > 0 ? `+${value}` : value}
      {suffix}
    </span>
  );
}

export function GscCard({
  data,
  isLoading,
  compareMode,
  onCompareModeChange,
  theme = 'light',
  compact = false,
}: GscCardProps) {
  const [subTab, setSubTab] = useState<GscSubTab>('priority');
  const isDark = theme === 'dark';
  const strokeColor = isDark ? '#DEC58C' : '#162E52';
  const gridColor = isDark ? '#253652' : '#E2DACB';
  const tickColor = isDark ? '#CBD5E1' : '#475569';

  return (
    <Card
      title="Google Search Console"
      subtitle={
        data
          ? `${data.periodLabel} · ${data.comparePeriodLabel}`
          : 'Visibilité organique (28 jours)'
      }
      icon={<Search className="h-4 w-4" />}
      action={
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-sand bg-ivory p-0.5 text-[11px] dark:border-midnight-border-strong dark:bg-midnight-elevated">
            <button
              type="button"
              onClick={() => onCompareModeChange('prev')}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                compareMode === 'prev'
                  ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                  : 'text-slate-700 hover:text-navy dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              28 j préc.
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
        </div>
      }
    >
      {isLoading || !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
          <Skeleton className="h-52 w-full" />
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
              <DeltaPill value={data.kpis.clicksDeltaPct} />
            </div>
            <div className="rounded-xl border border-sand bg-ivory-surface p-3.5 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Impressions
              </p>
              <p className="mt-1 tabular-nums text-2xl font-bold tracking-tight text-navy dark:text-white">
                {formatNumber(data.kpis.impressions)}
              </p>
              <DeltaPill value={data.kpis.impressionsDeltaPct} />
            </div>
            <div className="rounded-xl border border-sand bg-ivory-surface p-3.5 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                CTR moyen
              </p>
              <p className="mt-1 tabular-nums text-2xl font-bold tracking-tight text-navy dark:text-white">
                {data.kpis.ctr.toFixed(2)}%
              </p>
              <DeltaPill value={data.kpis.ctrDeltaPct} />
            </div>
            <div className="rounded-xl border border-sand bg-ivory-surface p-3.5 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Position moy.
              </p>
              <p className="mt-1 tabular-nums text-2xl font-bold tracking-tight text-navy dark:text-white">
                {data.kpis.position.toFixed(1)}
              </p>
              <DeltaPill value={data.kpis.positionDelta} invert suffix="" />
            </div>
          </div>

          {/* Chart */}
          <div className={`rounded-xl border border-sand-subtle bg-ivory-surface/50 p-3 dark:border-midnight-border dark:bg-midnight-elevated/40 ${compact ? 'h-52 w-full' : 'h-60 w-full'}`}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.timeSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="bpClicks" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={strokeColor} stopOpacity={isDark ? 0.34 : 0.26} />
                    <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: tickColor }}
                  tickFormatter={(v: string) => v.slice(5)}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: isDark ? '1px solid #344A6E' : '1px solid #C8BCA8',
                    backgroundColor: isDark ? '#111C2F' : '#FFFFFF',
                    color: isDark ? '#F8FAFC' : '#162E52',
                    boxShadow: '0 8px 20px rgba(14, 31, 56, 0.14)',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="clicks"
                  name="Clics"
                  stroke={strokeColor}
                  strokeWidth={2.5}
                  fill="url(#bpClicks)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Sub-tabs: Priority queries / Quick Wins / Declining Pages */}
          {!compact && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 border-b border-sand pb-2.5 dark:border-midnight-border">
                <button
                  type="button"
                  onClick={() => setSubTab('priority')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    subTab === 'priority'
                      ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                      : 'text-slate-700 hover:bg-ivory hover:text-navy dark:text-slate-300 dark:hover:bg-midnight-elevated'
                  }`}
                >
                  Requêtes cibles ({data.queries.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('quickwins')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    subTab === 'quickwins'
                      ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                      : 'text-slate-700 hover:bg-ivory hover:text-navy dark:text-slate-300 dark:hover:bg-midnight-elevated'
                  }`}
                >
                  <Zap className="h-3 w-3" />
                  Quick Wins pos. 4–15 ({data.quickWins.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('declining')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    subTab === 'declining'
                      ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                      : 'text-slate-700 hover:bg-ivory hover:text-navy dark:text-slate-300 dark:hover:bg-midnight-elevated'
                  }`}
                >
                  <ArrowDownRight className="h-3 w-3" />
                  Pages en baisse ({data.decliningPages.length})
                </button>
              </div>

              {subTab === 'priority' && (
                <div className="overflow-x-auto rounded-xl border border-sand-subtle dark:border-midnight-border">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-sand bg-ivory-surface text-[11px] uppercase tracking-wider text-navy/80 dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-200">
                        <th className="py-2.5 pl-3 pr-3 font-semibold">Requête prioritaire</th>
                        <th className="py-2.5 px-2 text-right font-semibold">Clics</th>
                        <th className="py-2.5 px-2 text-right font-semibold">Impr.</th>
                        <th className="py-2.5 px-2 text-right font-semibold">CTR</th>
                        <th className="py-2.5 pl-2 pr-3 text-right font-semibold">Pos.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border">
                      {data.queries.map((q) => (
                        <tr key={q.query} className="transition hover:bg-ivory-surface/80 dark:hover:bg-midnight-elevated/60">
                          <td className="py-2.5 pl-3 pr-3 font-medium text-slate-900 dark:text-slate-100">
                            {q.query}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-navy dark:text-sky-200">
                            {formatNumber(q.clicks)}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                            {formatNumber(q.impressions)}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-slate-700 dark:text-slate-200">
                            {q.ctr.toFixed(2)}%
                          </td>
                          <td className="py-2.5 pl-2 pr-3 text-right">
                            <Badge
                              variant={
                                q.position > 0 && q.position <= 3
                                  ? 'emerald'
                                  : q.position <= 7
                                    ? 'amber'
                                    : 'neutral'
                              }
                            >
                              {q.position > 0 ? q.position.toFixed(1) : '—'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {subTab === 'quickwins' && (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Requêtes en page 1–2 (positions 4 à 15) avec fort volume d&apos;impressions et CTR &lt; 6 % — idéales pour optimiser titres/H1/contenus.
                  </p>
                  {data.quickWins.length === 0 ? (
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
                            <th className="py-2.5 pl-2 pr-3 text-right font-semibold">Pos.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border">
                          {data.quickWins.map((q) => (
                            <tr key={q.query} className="transition hover:bg-ivory-surface/80 dark:hover:bg-midnight-elevated/60">
                              <td className="py-2.5 pl-3 pr-3 font-medium text-slate-900 dark:text-slate-100">
                                {q.query}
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
                              <td className="py-2.5 pl-2 pr-3 text-right">
                                <Badge variant="champagne">{q.position.toFixed(1)}</Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {subTab === 'declining' && (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Pages en recul de clics par rapport à la période de comparaison ({data.comparePeriodLabel}).
                  </p>
                  {data.decliningPages.length === 0 ? (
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
                            <th className="py-2.5 pl-2 pr-3 text-right font-semibold">Variation</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border">
                          {data.decliningPages.map((p) => (
                            <tr key={p.page} className="transition hover:bg-ivory-surface/80 dark:hover:bg-midnight-elevated/60">
                              <td className="py-2.5 pl-3 pr-3 font-mono text-[11px] font-semibold text-navy dark:text-sky-200">
                                {p.path}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100">
                                {formatNumber(p.clicks)}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {formatNumber(p.previousClicks)}
                              </td>
                              <td className="py-2.5 pl-2 pr-3 text-right">
                                <Badge variant="rose">
                                  {p.clicksDelta} ({p.clicksDeltaPct}%)
                                </Badge>
                              </td>
                            </tr>
                          ))}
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
