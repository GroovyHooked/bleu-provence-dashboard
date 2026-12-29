import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp, TrendingDown, Search } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { formatNumber } from '../../lib/format';
import type { GscResponse } from '../../lib/types';

interface GscCardProps {
  data?: GscResponse;
  isLoading: boolean;
  compact?: boolean;
}

function DeltaPill({ value, invert = false, suffix = '%' }: { value: number; invert?: boolean; suffix?: string }) {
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

export function GscCard({ data, isLoading, compact = false }: GscCardProps) {
  return (
    <Card
      title="Google Search Console"
      subtitle={data?.periodLabel ?? 'Visibilité organique (28 jours)'}
      icon={<Search className="h-4 w-4" />}
      action={
        data && !data.configured ? (
          <Badge variant="amber">Mode aperçu</Badge>
        ) : data?.configured ? (
          <Badge variant="emerald">Connecté</Badge>
        ) : null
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
          <div className={compact ? 'h-48 w-full' : 'h-60 w-full'}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.timeSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="bpClicks" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1B365D" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#1B365D" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="bpImpr" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#B89B5E" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#B89B5E" stopOpacity={0} />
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
                {!compact && (
                  <Area
                    type="monotone"
                    dataKey="impressions"
                    name="Impressions"
                    stroke="#B89B5E"
                    strokeWidth={1.5}
                    fill="url(#bpImpr)"
                    hide
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Priority queries */}
          {!compact && (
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
                          variant={q.position <= 3 ? 'emerald' : q.position <= 7 ? 'amber' : 'neutral'}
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
        </div>
      )}
    </Card>
  );
}
