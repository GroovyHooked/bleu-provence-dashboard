import { Gauge } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import type { SeoTechReport, WebVitalMetricSet } from '../../lib/types';

interface WebVitalsCardProps {
  data?: SeoTechReport;
  isLoading: boolean;
}

function scoreVariant(score: number | null): 'emerald' | 'amber' | 'rose' | 'neutral' {
  if (score === null) return 'neutral';
  if (score >= 90) return 'emerald';
  if (score >= 50) return 'amber';
  return 'rose';
}

function formatMs(ms: number | null): string {
  if (ms === null) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${ms}ms`;
}

function MetricCell({ m }: { m: WebVitalMetricSet }) {
  if (m.error) {
    return (
      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400" title={m.error}>
        Indispo.
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      <Badge variant={scoreVariant(m.performance)}>
        {m.performance !== null ? m.performance : '—'}
      </Badge>
      <span className="tabular-nums font-medium text-slate-700 dark:text-slate-200">
        LCP {formatMs(m.lcpMs)}
      </span>
      <span className="tabular-nums font-medium text-slate-700 dark:text-slate-200">
        INP {formatMs(m.inpMs)}
      </span>
      <span className="tabular-nums font-medium text-slate-700 dark:text-slate-200">
        CLS {m.cls !== null ? m.cls : '—'}
      </span>
    </div>
  );
}

export function WebVitalsCard({ data, isLoading }: WebVitalsCardProps) {
  return (
    <Card
      title="Core Web Vitals (PageSpeed Insights)"
      subtitle="Mobile & Desktop sur /, /menu et /wine"
      icon={<Gauge className="h-4 w-4" />}
      action={
        data?.webVitalsConfigured ? (
          <Badge variant="emerald">Clé API active</Badge>
        ) : (
          <Badge variant="neutral">Quota public</Badge>
        )
      }
    >
      {isLoading || !data ? (
        <Skeleton className="h-32 w-full" />
      ) : data.webVitals.length === 0 ? (
        <div className="rounded-xl border border-dashed border-sand-strong py-6 text-center text-xs font-medium text-slate-600 dark:border-midnight-border-strong dark:text-slate-300">
          Aucune mesure PageSpeed dans ce scan. Cliquez sur « Lancer un scan maintenant » dans la carte SEO technique pour interroger PageSpeed Insights.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-sand-subtle dark:border-midnight-border">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-sand bg-ivory-surface text-[11px] uppercase tracking-wider text-navy/80 dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-200">
                <th className="py-2.5 pl-3 pr-3 font-semibold">Page</th>
                <th className="py-2.5 px-2 font-semibold">Mobile</th>
                <th className="py-2.5 pl-2 pr-3 font-semibold">Desktop</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border">
              {data.webVitals.map((row) => (
                <tr key={row.path} className="transition hover:bg-ivory-surface/80 dark:hover:bg-midnight-elevated/60">
                  <td className="py-3 pl-3 pr-3 font-mono text-[11px] font-semibold text-navy dark:text-sky-200">
                    {row.path}
                  </td>
                  <td className="py-3 px-2">
                    <MetricCell m={row.mobile} />
                  </td>
                  <td className="py-3 pl-2 pr-3">
                    <MetricCell m={row.desktop} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
