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
      className={`inline-flex items-center gap-0.5 text-[11px] font-medium ${
        positiveIsGood ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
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
  compact = false,
}: GscCardProps) {
  const [subTab, setSubTab] = useState<GscSubTab>('priority');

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
          <div className="inline-flex rounded-lg border border-sand bg-ivory p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onCompareModeChange('prev')}
              className={`rounded-md px-2 py-1 font-medium transition ${
                compareMode === 'prev'
                  ? 'bg-white text-navy shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-500 hover:text-navy dark:text-slate-400'
              }`}
            >
              28 j préc.
            </button>
            <button
              type="button"
              onClick={() => onCompareModeChange('yoy')}
              className={`rounded-md px-2 py-1 font-medium transition ${
                compareMode === 'yoy'
                  ? 'bg-white text-navy shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-500 hover:text-navy dark:text-slate-400'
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
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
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
            <div className="rounded-xl border border-sand/70 bg-ivory/50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Clics</p>
              <p className="mt-1 tabular-nums text-lg font-semibold text-navy dark:text-white">
                {formatNumber(data.kpis.clicks)}
              </p>
              <DeltaPill value={data.kpis.clicksDeltaPct} />
            </div>
            <div className="rounded-xl border border-sand/70 bg-ivory/50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Impressions</p>
              <p className="mt-1 tabular-nums text-lg font-semibold text-navy dark:text-white">
                {formatNumber(data.kpis.impressions)}
              </p>
              <DeltaPill value={data.kpis.impressionsDeltaPct} />
            </div>
            <div className="rounded-xl border border-sand/70 bg-ivory/50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">CTR moyen</p>
              <p className="mt-1 tabular-nums text-lg font-semibold text-navy dark:text-white">
                {data.kpis.ctr.toFixed(2)}%
              </p>
              <DeltaPill value={data.kpis.ctrDeltaPct} />
            </div>
            <div className="rounded-xl border border-sand/70 bg-ivory/50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Position moy.</p>
              <p className="mt-1 tabular-nums text-lg font-semibold text-navy dark:text-white">
                {data.kpis.position.toFixed(1)}
              </p>
              <DeltaPill value={data.kpis.positionDelta} invert suffix="" />
            </div>
          </div>

          {/* Chart */}
          <div className={compact ? 'h-48 w-full' : 'h-56 w-full'}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.timeSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="bpClicks" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1B365D" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#1B365D" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E2D8" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  tickFormatter={(v: string) => v.slice(5)}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #E7E2D8',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="clicks"
                  name="Clics"
                  stroke="#1B365D"
                  strokeWidth={2}
                  fill="url(#bpClicks)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Sub-tabs: Priority queries / Quick Wins / Declining Pages */}
          {!compact && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 border-b border-sand pb-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSubTab('priority')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    subTab === 'priority'
                      ? 'bg-navy text-white dark:bg-champagne dark:text-slate-950'
                      : 'text-slate-500 hover:bg-ivory hover:text-navy dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  Requêtes cibles ({data.queries.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('quickwins')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    subTab === 'quickwins'
                      ? 'bg-navy text-white dark:bg-champagne dark:text-slate-950'
                      : 'text-slate-500 hover:bg-ivory hover:text-navy dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  <Zap className="h-3 w-3" />
                  Quick Wins pos. 4–15 ({data.quickWins.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('declining')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    subTab === 'declining'
                      ? 'bg-navy text-white dark:bg-champagne dark:text-slate-950'
                      : 'text-slate-500 hover:bg-ivory hover:text-navy dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  <ArrowDownRight className="h-3 w-3" />
                  Pages en baisse ({data.decliningPages.length})
                </button>
              </div>

              {subTab === 'priority' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-sand text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                        <th className="py-2 pr-3 font-medium">Requête prioritaire</th>
                        <th className="py-2 px-2 text-right font-medium">Clics</th>
                        <th className="py-2 px-2 text-right font-medium">Impr.</th>
                        <th className="py-2 px-2 text-right font-medium">CTR</th>
                        <th className="py-2 pl-2 text-right font-medium">Pos.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sand/60 dark:divide-slate-800">
                      {data.queries.map((q) => (
                        <tr key={q.query} className="hover:bg-ivory/50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">
                            {q.query}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-navy dark:text-sky-200">
                            {formatNumber(q.clicks)}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-slate-500 dark:text-slate-400">
                            {formatNumber(q.impressions)}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                            {q.ctr.toFixed(2)}%
                          </td>
                          <td className="py-2.5 pl-2 text-right">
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
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Requêtes en page 1–2 (positions 4 à 15) avec fort volume d&apos;impressions et CTR &lt; 6 % — idéales pour optimiser titres/H1/contenus.
                  </p>
                  {data.quickWins.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-sand py-6 text-center text-xs text-slate-400 dark:border-slate-700">
                      Aucun Quick Win détecté sur cette période.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-sand text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                            <th className="py-2 pr-3 font-medium">Opportunité</th>
                            <th className="py-2 px-2 text-right font-medium">Impr.</th>
                            <th className="py-2 px-2 text-right font-medium">Clics</th>
                            <th className="py-2 px-2 text-right font-medium">CTR</th>
                            <th className="py-2 pl-2 text-right font-medium">Pos.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sand/60 dark:divide-slate-800">
                          {data.quickWins.map((q) => (
                            <tr key={q.query} className="hover:bg-ivory/50 dark:hover:bg-slate-800/40">
                              <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">
                                {q.query}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums font-medium text-navy dark:text-sky-200">
                                {formatNumber(q.impressions)}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-500 dark:text-slate-400">
                                {formatNumber(q.clicks)}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-amber-700 dark:text-amber-300">
                                {q.ctr.toFixed(2)}%
                              </td>
                              <td className="py-2.5 pl-2 text-right">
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
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pages en recul de clics par rapport à la période de comparaison ({data.comparePeriodLabel}).
                  </p>
                  {data.decliningPages.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-sand py-6 text-center text-xs text-slate-400 dark:border-slate-700">
                      Aucune page en baisse significative sur cette période.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-sand text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                            <th className="py-2 pr-3 font-medium">Page</th>
                            <th className="py-2 px-2 text-right font-medium">Clics</th>
                            <th className="py-2 px-2 text-right font-medium">Préc.</th>
                            <th className="py-2 pl-2 text-right font-medium">Variation</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sand/60 dark:divide-slate-800">
                          {data.decliningPages.map((p) => (
                            <tr key={p.page} className="hover:bg-ivory/50 dark:hover:bg-slate-800/40">
                              <td className="py-2.5 pr-3 font-mono text-[11px] font-medium text-navy dark:text-sky-200">
                                {p.path}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-700 dark:text-slate-200">
                                {formatNumber(p.clicks)}
                              </td>
                              <td className="py-2.5 px-2 text-right tabular-nums text-slate-400">
                                {formatNumber(p.previousClicks)}
                              </td>
                              <td className="py-2.5 pl-2 text-right">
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
