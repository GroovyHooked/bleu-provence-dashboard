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
      <span className="text-[11px] text-slate-400" title={m.error}>
        Indispo.
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      <Badge variant={scoreVariant(m.performance)}>
        {m.performance !== null ? m.performance : '—'}
      </Badge>
      <span className="tabular-nums text-slate-500 dark:text-slate-400">
        LCP {formatMs(m.lcpMs)}
      </span>
      <span className="tabular-nums text-slate-500 dark:text-slate-400">
        INP {formatMs(m.inpMs)}
      </span>
      <span className="tabular-nums text-slate-500 dark:text-slate-400">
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
        <div className="rounded-xl border border-dashed border-sand py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Aucune mesure PageSpeed dans ce scan. Cliquez sur « Lancer un scan maintenant » dans la carte SEO technique pour interroger PageSpeed Insights.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-sand text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                <th className="py-2 pr-3 font-medium">Page</th>
                <th className="py-2 px-2 font-medium">Mobile</th>
                <th className="py-2 pl-2 font-medium">Desktop</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand/60 dark:divide-slate-800">
              {data.webVitals.map((row) => (
                <tr key={row.path}>
                  <td className="py-3 pr-3 font-mono text-[11px] font-semibold text-navy dark:text-sky-200">
                    {row.path}
                  </td>
                  <td className="py-3 px-2">
                    <MetricCell m={row.mobile} />
                  </td>
                  <td className="py-3 pl-2">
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
